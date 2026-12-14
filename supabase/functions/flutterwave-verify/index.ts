import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});
async function findProviderSubscription(secret:string,email:string,planId:string){
 const url=`https://api.flutterwave.com/v3/subscriptions?email=${encodeURIComponent(email)}&plan=${encodeURIComponent(planId)}`;
 const r=await fetch(url,{headers:{Authorization:`Bearer ${secret}`}});const j=await r.json().catch(()=>null);
 const rows=Array.isArray(j?.data)?j.data:[];
 return rows.find((x:any)=>String(x.plan)===String(planId)&&String(x.status).toLowerCase()==="active")||null;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json(405,{error:"method_not_allowed"});
 const auth=req.headers.get("Authorization");if(!auth)return json(401,{error:"authentication_required"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),secret=Deno.env.get("FLW_SECRET_KEY");
 if(!url||!anon||!service)return json(503,{error:"billing_backend_not_configured"});
 if((Deno.env.get("FLW_MODE")||"test")!=="test"||!secret?.startsWith("FLWSECK_TEST-"))return json(503,{error:"flutterwave_test_mode_not_configured"});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return json(400,{error:"invalid_json"});}
 const reference=typeof body.reference==="string"?body.reference:"",transactionId=String(body.transaction_id||"");
 if(!/^VANTORA-[0-9a-f-]{36}$/i.test(reference)||!/^[0-9]+$/.test(transactionId))return json(400,{error:"valid_reference_and_transaction_id_required"});
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await userClient.auth.getUser();const user=userData?.user;
 if(userError||!user)return json(401,{error:"invalid_session"});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:tx,error:txError}=await admin.from("billing_transactions").select("*").eq("reference",reference).eq("user_id",user.id).eq("provider","flutterwave").maybeSingle();
 if(txError)return json(500,{error:"transaction_lookup_failed"});if(!tx)return json(404,{error:"transaction_not_found"});
 if(["refunded","failed"].includes(tx.status))return json(409,{paid:false,status:tx.status});
 if(tx.status==="paid"){
  if(tx.purpose==="campaign_budget"){
   const {data:c}=await admin.from("seller_campaigns").select("status,payment_status").eq("id",tx.campaign_id).maybeSingle();
   if(c?.status==="active"&&c.payment_status==="paid")return json(200,{paid:true,purpose:tx.purpose,reference,campaign_activated:true});
  }
  if(tx.purpose==="plus_subscription"){
   const {data:s}=await admin.from("billing_subscriptions").select("status,current_period_end").eq("user_id",user.id).eq("provider","flutterwave").eq("last_payment_reference",reference).maybeSingle();
   if(s?.status==="active"&&s.current_period_end&&new Date(s.current_period_end)>new Date())return json(200,{paid:true,purpose:tx.purpose,reference,subscription_active:true});
  }
 }
 const response=await fetch(`https://api.flutterwave.com/v3/transactions/${transactionId}/verify`,{headers:{Authorization:`Bearer ${secret}`}});
 const result=await response.json().catch(()=>null),data=result?.data;
 if(!response.ok||result?.status!=="success"||!data)return json(502,{error:"flutterwave_verification_failed"});
 if(String(data.tx_ref)!==reference||String(data.status).toLowerCase()!=="successful"||data.currency!=="NGN"||Math.round(Number(data.amount)*100)!==Number(tx.amount_minor))return json(409,{error:"payment_details_mismatch"});
 const now=new Date();
 await admin.from("billing_transactions").update({status:"paid",provider_transaction_id:String(data.id),provider_customer_code:user.email?.toLowerCase()||null,paid_at:data.created_at||now.toISOString(),updated_at:now.toISOString()}).eq("id",tx.id);
 if(tx.purpose==="campaign_budget"&&tx.campaign_id){
  const {data:c}=await admin.from("seller_campaigns").select("id,seller_id,status,payment_status,approval_status,budget_amount,currency,duration_days").eq("id",tx.campaign_id).maybeSingle();
  if(!c||c.seller_id!==user.id||c.approval_status!=="approved"||c.currency!=="NGN"||Math.round(Number(c.budget_amount)*100)!==Number(tx.amount_minor))return json(409,{error:"campaign_not_eligible_for_activation"});
  if(c.status==="active"&&c.payment_status==="paid")return json(200,{paid:true,purpose:tx.purpose,reference,campaign_activated:true});
  if(c.status!=="draft"||c.payment_status!=="unpaid")return json(409,{error:"campaign_not_eligible_for_activation"});
  const end=new Date(now.getTime()+Number(c.duration_days)*86400000);
  const {error:pe}=await admin.from("campaign_payments").update({status:"paid",provider_payment_id:String(data.id),verified_at:now.toISOString()}).eq("transaction_reference",reference).eq("seller_id",user.id);
  if(pe)return json(500,{error:"campaign_payment_record_update_failed"});
  const {error:ce}=await admin.from("seller_campaigns").update({status:"active",payment_status:"paid",starts_at:now.toISOString(),ends_at:end.toISOString(),updated_at:now.toISOString()}).eq("id",c.id).eq("status","draft").eq("payment_status","unpaid");
  if(ce)return json(500,{error:"campaign_activation_failed"});
  await fetch(`${url}/functions/v1/vantora-campaign-delivery`,{method:"POST",headers:{Authorization:`Bearer ${service}`,apikey:service,"Content-Type":"application/json"},body:JSON.stringify({trigger:"flutterwave_verified_payment"})});
  return json(200,{paid:true,purpose:tx.purpose,reference,campaign_activated:true});
 }
 if(tx.purpose==="plus_subscription"){
  const planId=String(tx.metadata?.plan_id||"");
  const providerSub=planId?await findProviderSubscription(secret,user.email||"",planId):null;
  const period=tx.billing_period==="annual"?365:30;
  const end=new Date(now.getTime()+period*86400000).toISOString();
  const values={user_id:user.id,provider:"flutterwave",provider_customer_code:user.email?.toLowerCase()||null,provider_subscription_code:providerSub?String(providerSub.id):null,provider_plan_code:planId,billing_period:tx.billing_period,amount_minor:tx.amount_minor,currency:"NGN",status:"active",current_period_start:now.toISOString(),current_period_end:end,last_payment_reference:reference,updated_at:now.toISOString()};
  const {data:existing}=await admin.from("billing_subscriptions").select("id").eq("user_id",user.id).eq("provider","flutterwave").eq("billing_period",tx.billing_period).in("status",["pending","active","past_due","non_renewing"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(existing)await admin.from("billing_subscriptions").update(values).eq("id",existing.id);else await admin.from("billing_subscriptions").insert(values);
  const {data:sellerSub}=await admin.from("seller_subscriptions").select("id").eq("seller_id",user.id).eq("plan_code","plus").eq("provider","flutterwave").order("created_at",{ascending:false}).limit(1).maybeSingle();
  const sellerValues={provider:"flutterwave",provider_customer_id:user.email?.toLowerCase()||null,provider_subscription_id:providerSub?String(providerSub.id):null,status:"active",current_period_start:now.toISOString(),current_period_end:end,cancel_at_period_end:false,updated_at:now.toISOString()};
  if(sellerSub)await admin.from("seller_subscriptions").update(sellerValues).eq("id",sellerSub.id);else await admin.from("seller_subscriptions").insert({seller_id:user.id,plan_code:"plus",...sellerValues});
  return json(200,{paid:true,purpose:tx.purpose,reference,subscription_active:true,subscription_management_pending:!providerSub});
 }
 return json(200,{paid:true,purpose:tx.purpose,reference});
});