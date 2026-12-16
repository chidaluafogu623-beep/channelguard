import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const response = (status:number, body:Record<string,unknown>) =>
  new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
const hex = (bytes:ArrayBuffer) => Array.from(new Uint8Array(bytes)).map(b=>b.toString(16).padStart(2,"0")).join("");
async function hmac(key:string,message:string){
  const cryptoKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"HMAC",hash:"SHA-512"},false,["sign"]);
  return hex(await crypto.subtle.sign("HMAC",cryptoKey,new TextEncoder().encode(message)));
}
function safeEqual(a:string,b:string){
  if(a.length!==b.length)return false;
  let out=0;for(let i=0;i<a.length;i++)out|=a.charCodeAt(i)^b.charCodeAt(i);
  return out===0;
}
async function validSignature(req:Request,raw:string){
  const apiSecret=Deno.env.get("PAYSTACK_SECRET_KEY");
  const supplied=req.headers.get("x-paystack-signature");
  if(Deno.env.get("PAYSTACK_MODE")!=="live"||!supplied||!apiSecret?.startsWith("sk_live_"))return false;
  const expected=await hmac(apiSecret,raw);
  return safeEqual(supplied,expected);
}

Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return response(405,{error:"method_not_allowed"});
  const raw=await req.text();
  if(!await validSignature(req,raw))return response(401,{error:"invalid_webhook_signature"});
  let event:Record<string,any>;
  try{event=JSON.parse(raw);}catch{return response(400,{error:"invalid_json"});}
  const url=Deno.env.get("SUPABASE_URL");
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!service)return response(503,{error:"billing_backend_not_configured"});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const type=String(event.event||"unknown");
  const data=event.data||{};
  const reference=typeof data.reference==="string"?data.reference:null;
  const refundTransactionReference=typeof data.transaction_reference==="string"?data.transaction_reference:
    typeof data.transaction?.reference==="string"?data.transaction.reference:null;
  const eventKey=`${type}:${data.refund_reference??data.id??data.subscription_code??data.transaction_reference??data.reference??crypto.randomUUID()}`;

  const {error:logError}=await admin.from("paystack_webhook_events").insert({
    provider_event_id:eventKey,event_type:type,transaction_reference:reference,payload:event
  });
  if(logError?.code==="23505"){
    const {data:prior}=await admin.from("paystack_webhook_events").select("processed_at").eq("provider_event_id",eventKey).maybeSingle();
    if(prior?.processed_at)return response(200,{received:true,duplicate:true});
  }else if(logError){return response(500,{error:"webhook_audit_write_failed"});}

  try{
    if(type==="charge.success" && reference){
      const {data:tx,error}=await admin.from("billing_transactions").select("*").eq("reference",reference).maybeSingle();
      if(tx && !error){
        const expected=Number(tx.amount_minor);
        const paid=Number(data.amount);
        if(data.status!=="success"||paid!==expected||data.currency!==tx.currency){
          await admin.from("billing_transactions").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",tx.id);
          throw new Error("payment_amount_currency_or_status_mismatch");
        }
        const customerCode=typeof data.customer?.customer_code==="string"?data.customer.customer_code:null;
        await admin.from("billing_transactions").update({
          status:"paid",provider_transaction_id:String(data.id),provider_customer_code:customerCode,
          paid_at:data.paid_at||new Date().toISOString(),updated_at:new Date().toISOString()
        }).eq("id",tx.id);

        if(tx.purpose==="campaign_budget" && tx.campaign_id){
          const {data:campaign}=await admin.from("seller_campaigns").select("id,seller_id,status,payment_status,approval_status,budget_amount,budget_amount_usd,currency,duration_days").eq("id",tx.campaign_id).maybeSingle();
          const expectedChargeCurrency=campaign?.currency==="NGN"?"NGN":"USD";
          const expectedChargeAmount=campaign?.currency==="NGN"?Number(campaign?.budget_amount):Number(campaign?.budget_amount_usd);
          if(campaign && campaign.seller_id===tx.user_id && tx.currency===expectedChargeCurrency && campaign.budget_amount_usd && campaign.approval_status==="approved" && campaign.status==="draft" && campaign.payment_status==="unpaid" && Math.round(expectedChargeAmount*100)===expected){
            const now=new Date();
            const end=new Date(now.getTime()+Number(campaign.duration_days)*86400000);
            await admin.from("campaign_payments").update({
              status:"paid",provider_payment_id:String(data.id),transaction_reference:reference,verified_at:now.toISOString()
            }).eq("transaction_reference",reference).eq("seller_id",tx.user_id);
            const {error:activationError}=await admin.from("seller_campaigns").update({
              status:"active",payment_status:"paid",starts_at:now.toISOString(),ends_at:end.toISOString(),updated_at:now.toISOString()
            }).eq("id",campaign.id).eq("seller_id",tx.user_id).eq("status","draft").eq("payment_status","unpaid");
            if(activationError)throw new Error("campaign_activation_after_payment_failed");
            await fetch(`${url}/functions/v1/vantora-campaign-delivery`,{
              method:"POST",headers:{Authorization:`Bearer ${service}`,apikey:service,"Content-Type":"application/json"},
              body:JSON.stringify({trigger:"paystack_payment_verified"})
            });
          }else{
            throw new Error("paid_campaign_not_eligible_for_activation");
          }
        }else if(tx.purpose==="plus_subscription"){
          const period=tx.billing_period==="annual"?365:30;
          const now=new Date();
          await admin.from("billing_subscriptions").update({
            status:"active",provider_customer_code:customerCode,last_payment_reference:reference,
            current_period_start:now.toISOString(),current_period_end:new Date(now.getTime()+period*86400000).toISOString(),
            updated_at:now.toISOString()
          }).eq("user_id",tx.user_id).eq("billing_period",tx.billing_period).in("status",["pending","active","past_due"]);
          await admin.from("seller_subscriptions").update({
            status:"active",provider_customer_id:customerCode,current_period_start:now.toISOString(),
            current_period_end:new Date(now.getTime()+period*86400000).toISOString(),updated_at:now.toISOString()
          }).eq("seller_id",tx.user_id).eq("plan_code","plus").eq("provider","paystack").in("status",["incomplete","active","past_due"]);
        }
      }else{
        // Recurring subscription charges may not have a VANTORA checkout reference.
        const customerCode=typeof data.customer?.customer_code==="string"?data.customer.customer_code:null;
        if(customerCode){
          const {data:renewingSub}=await admin.from("billing_subscriptions").select("id,user_id,billing_period,current_period_end,provider_subscription_code")
            .eq("provider_customer_code",customerCode).in("status",["active","past_due","non_renewing"])
            .order("created_at",{ascending:false}).limit(1).maybeSingle();
          if(renewingSub){
            const periodDays=renewingSub.billing_period==="annual"?365:30;
            const now=new Date();
            const previousEnd=renewingSub.current_period_end?new Date(renewingSub.current_period_end):now;
            const nextStart=previousEnd>now?previousEnd:now;
            const nextEnd=new Date(nextStart.getTime()+periodDays*86400000);
            await admin.from("billing_subscriptions").update({
              status:"active",last_payment_reference:reference,current_period_start:nextStart.toISOString(),
              current_period_end:nextEnd.toISOString(),updated_at:now.toISOString()
            }).eq("id",renewingSub.id);
            await admin.from("seller_subscriptions").update({
              status:"active",current_period_start:nextStart.toISOString(),
              current_period_end:nextEnd.toISOString(),updated_at:now.toISOString()
            }).eq("seller_id",renewingSub.user_id).eq("provider_subscription_id",renewingSub.provider_subscription_code);
          }
        }
      }
    }

    if(type==="subscription.create"){
      const customerCode=data.customer?.customer_code;
      const email=String(data.customer?.email||"").toLowerCase();
      const planCode=String(data.plan?.plan_code||data.plan?.plan||"");
      if(email && customerCode && planCode){
        const {data:transactions}=await admin.from("billing_transactions").select("user_id,billing_period,amount_minor,currency,status,reference,created_at")
          .eq("purpose","plus_subscription").eq("metadata->>email",email).order("created_at",{ascending:false}).limit(5);
        const tx=transactions?.find((item:any)=>item.billing_period && (item.status==="paid"||item.status==="pending"));
        if(tx){
          const periodDays=tx.billing_period==="annual"?365:30;
          const start=new Date();
          const nextDate=data.next_payment_date?new Date(data.next_payment_date):new Date(start.getTime()+periodDays*86400000);
          const billingSubValues={
            user_id:tx.user_id,provider:"paystack",provider_customer_code:customerCode,
            provider_subscription_code:data.subscription_code,provider_email_token:data.email_token||null,
            provider_plan_code:planCode,billing_period:tx.billing_period,amount_minor:tx.amount_minor,currency:"NGN",
            status:tx.status==="paid"?"active":"pending",current_period_start:start.toISOString(),
            current_period_end:nextDate.toISOString(),last_payment_reference:tx.status==="paid"?tx.reference:null,updated_at:new Date().toISOString()
          };
          const {data:existingBillingSub}=await admin.from("billing_subscriptions").select("id")
            .eq("user_id",tx.user_id).eq("billing_period",tx.billing_period)
            .is("provider_subscription_code",null).in("status",["pending","expired","active"])
            .order("created_at",{ascending:false}).limit(1).maybeSingle();
          if(existingBillingSub){
            await admin.from("billing_subscriptions").update(billingSubValues).eq("id",existingBillingSub.id);
          }else{
            await admin.from("billing_subscriptions").upsert(billingSubValues,{onConflict:"provider_subscription_code"});
          }
          const {data:existingSellerSub}=await admin.from("seller_subscriptions").select("id")
            .eq("seller_id",tx.user_id).eq("plan_code","plus").eq("provider","paystack")
            .is("provider_subscription_id",null).order("created_at",{ascending:false}).limit(1).maybeSingle();
          if(existingSellerSub){
            await admin.from("seller_subscriptions").update({
              provider_customer_id:customerCode,provider_subscription_id:data.subscription_code,
              status:tx.status==="paid"?"active":"incomplete",current_period_start:start.toISOString(),
              current_period_end:nextDate.toISOString(),updated_at:new Date().toISOString()
            }).eq("id",existingSellerSub.id);
          }else{
            await admin.from("seller_subscriptions").insert({
              seller_id:tx.user_id,plan_code:"plus",provider:"paystack",provider_customer_id:customerCode,
              provider_subscription_id:data.subscription_code,status:tx.status==="paid"?"active":"incomplete",
              current_period_start:start.toISOString(),current_period_end:nextDate.toISOString()
            });
          }
        }
      }
    }

    if(type==="invoice.payment_failed"){
      const code=data.subscription?.subscription_code||data.subscription_code;
      if(code){
        await admin.from("billing_subscriptions").update({status:"past_due",updated_at:new Date().toISOString()}).eq("provider_subscription_code",code);
        await admin.from("seller_subscriptions").update({status:"past_due",updated_at:new Date().toISOString()}).eq("provider_subscription_id",code);
      }
    }
    if(type==="subscription.not_renew"){
      const code=data.subscription_code;
      if(code){
        await admin.from("billing_subscriptions").update({status:"non_renewing",cancel_at_period_end:true,updated_at:new Date().toISOString()}).eq("provider_subscription_code",code);
        await admin.from("seller_subscriptions").update({cancel_at_period_end:true,updated_at:new Date().toISOString()}).eq("provider_subscription_id",code);
      }
    }
    if(type==="subscription.disable"){
      const code=data.subscription_code;
      if(code){
        await admin.from("billing_subscriptions").update({status:"cancelled",cancel_at_period_end:false,updated_at:new Date().toISOString()}).eq("provider_subscription_code",code);
        await admin.from("seller_subscriptions").update({status:"cancelled",cancel_at_period_end:false,updated_at:new Date().toISOString()}).eq("provider_subscription_id",code);
      }
    }
    if(type.startsWith("refund.") && refundTransactionReference){
      const {data:tx,error:txError}=await admin.from("billing_transactions")
        .select("id,purpose,campaign_id,user_id,amount_minor,currency,refunded_amount_minor")
        .eq("reference",refundTransactionReference).maybeSingle();
      if(txError)throw new Error("refund_transaction_lookup_failed");
      if(tx){
        const refundStatus=String(data.status||type.slice("refund.".length)).toLowerCase();
        if(["pending","processing","needs-attention","failed"].includes(refundStatus)){
          await admin.from("billing_transactions").update({refund_status:refundStatus,updated_at:new Date().toISOString()}).eq("id",tx.id);
        }else if(refundStatus==="processed"){
          const refundAmount=Number(data.amount);
          const expectedCurrency=String(tx.currency||"").trim().toUpperCase();
          const refundCurrency=String(data.currency||"").trim().toUpperCase();
          if(!Number.isFinite(refundAmount)||refundAmount<=0||refundCurrency!==expectedCurrency)throw new Error("refund_amount_or_currency_invalid");
          const previousRefunded=Number(tx.refunded_amount_minor||0);
          const totalRefunded=previousRefunded+refundAmount;
          if(totalRefunded>Number(tx.amount_minor))throw new Error("refund_total_exceeds_original_payment");
          const fullyRefunded=totalRefunded>=Number(tx.amount_minor);
          const nextStatus=fullyRefunded?"refunded":"partially_refunded";
          await admin.from("billing_transactions").update({
            refunded_amount_minor:totalRefunded,refund_status:"processed",status:nextStatus,updated_at:new Date().toISOString()
          }).eq("id",tx.id);
          if(tx.purpose==="campaign_budget"&&tx.campaign_id){
            await admin.from("campaign_payments").update({status:fullyRefunded?"refunded":"partially_refunded"})
              .eq("transaction_reference",refundTransactionReference);
            // Any completed refund pauses delivery until the reduced campaign balance is reviewed.
            await admin.from("seller_campaigns").update({
              status:"paused",payment_status:fullyRefunded?"refunded":"partially_refunded",updated_at:new Date().toISOString()
            }).eq("id",tx.campaign_id);
          }
        }
      }
    }

    await admin.from("paystack_webhook_events").update({processed_at:new Date().toISOString(),processing_error:null}).eq("provider_event_id",eventKey);
    return response(200,{received:true});
  }catch(error){
    const message=error instanceof Error?error.message:"webhook_processing_failed";
    await admin.from("paystack_webhook_events").update({processing_error:message}).eq("provider_event_id",eventKey);
    return response(500,{error:"webhook_processing_failed",message});
  }
});
