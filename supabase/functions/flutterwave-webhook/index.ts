import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
const response=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
const same=(a:string,b:string)=>{if(a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0;};
async function verify(secret:string,id:string){const r=await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(id)}/verify`,{headers:{Authorization:`Bearer ${secret}`}});const j=await r.json().catch(()=>null);return r.ok&&j?.status==="success"?j.data:null;}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return response(405,{error:"method_not_allowed"});
 const secret=Deno.env.get("FLW_SECRET_KEY"),hash=Deno.env.get("FLW_SECRET_HASH"),supplied=req.headers.get("verif-hash");
 if(Deno.env.get("FLW_MODE")!=="test"||!secret?.startsWith("FLWSECK_TEST-")||!hash||!supplied||!same(hash,supplied))return response(401,{error:"invalid_webhook_signature"});
 let event:Record<string,any>;try{event=await req.json();}catch{return response(400,{error:"invalid_json"});}
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!service)return response(503,{error:"billing_backend_not_configured"});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),type=String(event.event||event["event.type"]||"unknown"),data=event.data||{};
 const txRef=typeof data.tx_ref==="string"?data.tx_ref:null,eventKey=`${type}:${data.id??data.tx_ref??crypto.randomUUID()}`;
 const {error:logError}=await admin.from("flutterwave_webhook_events").insert({provider_event_id:eventKey,event_type:type,transaction_reference:txRef,payload:event});
 if(logError?.code==="23505"){const {data:old}=await admin.from("flutterwave_webhook_events").select("processed_at").eq("provider_event_id",eventKey).maybeSingle();if(old?.processed_at)return response(200,{received:true,duplicate:true});}
 else if(logError)return response(500,{error:"webhook_audit_write_failed"});
 try{
  if(type==="charge.completed"&&data.id){
   const verified=await verify(secret,String(data.id));
   if(!verified||String(verified.status).toLowerCase()!=="successful")throw new Error("flutterwave_transaction_not_successful");
   const reference=String(verified.tx_ref||"");
   const {data:tx}=await admin.from("billing_transactions").select("*").eq("reference",reference).eq("provider","flutterwave").maybeSingle();
   if(tx){
    if(verified.currency!=="NGN"||Math.round(Number(verified.amount)*100)!==Number(tx.amount_minor))throw new Error("payment_amount_or_currency_mismatch");
    const now=new Date();await admin.from("billing_transactions").update({status:"paid",provider_transaction_id:String(verified.id),provider_customer_code:String(verified.customer?.email||"").toLowerCase()||null,paid_at:verified.created_at||now.toISOString(),updated_at:now.toISOString()}).eq("id",tx.id);
    if(tx.purpose==="campaign_budget"&&tx.campaign_id){
     const {data:c}=await admin.from("seller_campaigns").select("id,seller_id,status,payment_status,approval_status,budget_amount,currency,duration_days").eq("id",tx.campaign_id).maybeSingle();
     if(!c||c.seller_id!==tx.user_id||c.approval_status!=="approved"||c.status!=="draft"||c.payment_status!=="unpaid"||c.currency!=="NGN"||Math.round(Number(c.budget_amount)*100)!==Number(tx.amount_minor))throw new Error("paid_campaign_not_eligible_for_activation");
     const end=new Date(now.getTime()+Number(c.duration_days)*86400000);
     await admin.from("campaign_payments").update({status:"paid",provider_payment_id:String(verified.id),verified_at:now.toISOString()}).eq("transaction_reference",reference).eq("seller_id",tx.user_id);
     const {error}=await admin.from("seller_campaigns").update({status:"active",payment_status:"paid",starts_at:now.toISOString(),ends_at:end.toISOString(),updated_at:now.toISOString()}).eq("id",c.id).eq("status","draft").eq("payment_status","unpaid");
     if(error)throw new Error("campaign_activation_failed");
     await fetch(`${url}/functions/v1/vantora-campaign-delivery`,{method:"POST",headers:{Authorization:`Bearer ${service}`,apikey:service,"Content-Type":"application/json"},body:JSON.stringify({trigger:"flutterwave_webhook"})});
    }else if(tx.purpose==="plus_subscription"){
     const period=tx.billing_period==="annual"?365:30,now=new Date(),end=new Date(now.getTime()+period*86400000).toISOString(),email=String(verified.customer?.email||"").toLowerCase(),planId=String(tx.metadata?.plan_id||"");
     let providerSubId:string|null=null;
     if(email&&planId){const list=await fetch(`https://api.flutterwave.com/v3/subscriptions?email=${encodeURIComponent(email)}&plan=${encodeURIComponent(planId)}`,{headers:{Authorization:`Bearer ${secret}`}});const j=await list.json().catch(()=>null);const found=(Array.isArray(j?.data)?j.data:[]).find((x:any)=>String(x.plan)===planId&&String(x.status).toLowerCase()==="active");if(found)providerSubId=String(found.id);}
     const values={user_id:tx.user_id,provider:"flutterwave",provider_customer_code:email||null,provider_subscription_code:providerSubId,provider_plan_code:planId,billing_period:tx.billing_period,amount_minor:tx.amount_minor,currency:"NGN",status:"active",current_period_start:now.toISOString(),current_period_end:end,last_payment_reference:reference,updated_at:now.toISOString()};
     const {data:old}=await admin.from("billing_subscriptions").select("id").eq("user_id",tx.user_id).eq("provider","flutterwave").eq("billing_period",tx.billing_period).in("status",["pending","active","past_due","non_renewing"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
     if(old)await admin.from("billing_subscriptions").update(values).eq("id",old.id);else await admin.from("billing_subscriptions").insert(values);
     const {data:seller}=await admin.from("seller_subscriptions").select("id").eq("seller_id",tx.user_id).eq("plan_code","plus").eq("provider","flutterwave").order("created_at",{ascending:false}).limit(1).maybeSingle();
     const sv={provider:"flutterwave",provider_customer_id:email||null,provider_subscription_id:providerSubId,status:"active",current_period_start:now.toISOString(),current_period_end:end,cancel_at_period_end:false,updated_at:now.toISOString()};
     if(seller)await admin.from("seller_subscriptions").update(sv).eq("id",seller.id);else await admin.from("seller_subscriptions").insert({seller_id:tx.user_id,plan_code:"plus",...sv});
    }
   }else{
    const email=String(verified.customer?.email||"").toLowerCase();
    if(email){
     const {data:sub}=await admin.from("billing_subscriptions").select("id,user_id,billing_period,amount_minor,currency,current_period_end,provider_plan_code,status").eq("provider","flutterwave").eq("provider_customer_code",email).in("status",["active","past_due"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
     if(sub&&verified.currency===sub.currency&&Math.round(Number(verified.amount)*100)===Number(sub.amount_minor)){
      const days=sub.billing_period==="annual"?365:30,now=new Date(),prior=sub.current_period_end?new Date(sub.current_period_end):now,start=prior>now?prior:now,end=new Date(start.getTime()+days*86400000);
      await admin.from("billing_subscriptions").update({status:"active",last_payment_reference:reference,current_period_start:start.toISOString(),current_period_end:end.toISOString(),updated_at:now.toISOString()}).eq("id",sub.id);
      await admin.from("seller_subscriptions").update({status:"active",current_period_start:start.toISOString(),current_period_end:end.toISOString(),updated_at:now.toISOString()}).eq("seller_id",sub.user_id).eq("plan_code","plus").eq("provider","flutterwave");
     }
    }
   }
  }
  if(["subscription.cancelled","subscription.canceled","subscription.disabled"].includes(type)){
   const id=String(data.id||data.subscription_id||"");if(id){const {data:sub}=await admin.from("billing_subscriptions").select("user_id,current_period_end").eq("provider_subscription_code",id).maybeSingle();const active=!!sub?.current_period_end&&new Date(sub.current_period_end)>new Date();await admin.from("billing_subscriptions").update({status:active?"non_renewing":"cancelled",cancel_at_period_end:active,updated_at:new Date().toISOString()}).eq("provider_subscription_code",id);await admin.from("seller_subscriptions").update({status:active?"active":"cancelled",cancel_at_period_end:active,updated_at:new Date().toISOString()}).eq("provider_subscription_id",id);}
  }
  await admin.from("flutterwave_webhook_events").update({processed_at:new Date().toISOString(),processing_error:null}).eq("provider_event_id",eventKey);
  return response(200,{received:true});
 }catch(e){const message=e instanceof Error?e.message:"webhook_processing_failed";await admin.from("flutterwave_webhook_events").update({processing_error:message}).eq("provider_event_id",eventKey);return response(500,{error:"webhook_processing_failed",message});}
});