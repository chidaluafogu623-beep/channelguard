import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json(405,{error:"method_not_allowed"});
 const auth=req.headers.get("Authorization");if(!auth)return json(401,{error:"authentication_required"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const secret=Deno.env.get("FLW_SECRET_KEY"),mode=Deno.env.get("FLW_MODE")||"test",site=Deno.env.get("VANTORA_SITE_URL")||"https://channelguard-next.vercel.app";
 if(!url||!anon||!service)return json(503,{error:"billing_backend_not_configured"});
 if(mode!=="test"||!secret?.startsWith("FLWSECK_TEST-"))return json(503,{error:"flutterwave_test_mode_not_configured",message:"Flutterwave checkout is disabled until adult-managed test credentials are configured."});
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await userClient.auth.getUser();const user=userData?.user;
 if(userError||!user?.email)return json(401,{error:"valid_account_email_required"});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return json(400,{error:"invalid_json"});}
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const purpose=body.purpose;let amountMinor=0,billingPeriod:"monthly"|"annual"|null=null,campaignId:string|null=null,planId:string|null=null;
 let metadata:Record<string,unknown>={email:user.email.toLowerCase(),provider:"flutterwave"};
 if(purpose==="campaign_budget"){
  campaignId=typeof body.campaign_id==="string"?body.campaign_id:null;
  if(!campaignId||!/^[0-9a-f-]{36}$/i.test(campaignId))return json(400,{error:"valid_campaign_id_required"});
  const {data:c,error}=await userClient.from("seller_campaigns").select("id,seller_id,status,payment_status,approval_status,budget_amount,currency,duration_days").eq("id",campaignId).maybeSingle();
  if(error)return json(500,{error:"campaign_lookup_failed"});
  if(!c||c.seller_id!==user.id)return json(404,{error:"campaign_not_found"});
  if(c.status!=="draft"||c.payment_status!=="unpaid"||c.approval_status!=="approved")return json(409,{error:"campaign_not_ready_for_payment"});
  if(c.currency!=="NGN"||Number(c.budget_amount)<3500)return json(400,{error:"unsupported_campaign_currency_or_budget",message:"VANTORA currently supports NGN campaign budgets with a ₦3,500 minimum."});
  amountMinor=Math.round(Number(c.budget_amount)*100);metadata={...metadata,campaign_id:c.id,purpose:"campaign_budget"};
 }else if(purpose==="plus_subscription"){
  billingPeriod=body.billing_period==="annual"?"annual":body.billing_period==="monthly"?"monthly":null;
  if(!billingPeriod)return json(400,{error:"valid_billing_period_required"});
  const {data:p,error}=await userClient.from("profiles").select("requested_plan,requested_billing_period").eq("id",user.id).maybeSingle();
  if(error)return json(500,{error:"profile_lookup_failed"});
  if(p?.requested_plan!=="plus")return json(403,{error:"plus_plan_not_selected"});
  if(p?.requested_billing_period!==billingPeriod)return json(409,{error:"billing_period_mismatch"});
  const now=new Date().toISOString();
  const {data:existing,error:existingError}=await admin.from("billing_subscriptions").select("id,status,current_period_end").eq("user_id",user.id).in("status",["active","non_renewing","past_due"]).gt("current_period_end",now).limit(1).maybeSingle();
  if(existingError)return json(500,{error:"subscription_lookup_failed"});
  if(existing)return json(409,{error:"plus_already_active",message:"Your VANTORA Plus access is already active for a paid period."});
  amountMinor=billingPeriod==="annual"?20000000:2000000;
  planId=(billingPeriod==="annual"?Deno.env.get("FLW_PLUS_ANNUAL_PLAN_ID"):Deno.env.get("FLW_PLUS_MONTHLY_PLAN_ID"))||null;
  if(!planId||!/^[0-9]+$/.test(planId))return json(503,{error:"flutterwave_payment_plan_not_configured",message:"The Flutterwave test payment plan IDs have not been configured."});
  metadata={...metadata,purpose:"plus_subscription",billing_period:billingPeriod,plan_id:planId};
 }else return json(400,{error:"unsupported_payment_purpose"});
 const txRef=`VANTORA-${crypto.randomUUID()}`;
 const {data:ledger,error:ledgerError}=await admin.from("billing_transactions").insert({user_id:user.id,purpose,campaign_id:campaignId,billing_period:billingPeriod,provider:"flutterwave",reference:txRef,amount_minor:amountMinor,currency:"NGN",status:"initialized",metadata}).select("id").single();
 if(ledgerError||!ledger)return json(500,{error:"could_not_create_payment_record"});
 if(campaignId){
  const {error}=await admin.from("campaign_payments").insert({campaign_id:campaignId,seller_id:user.id,provider:"flutterwave",provider_payment_id:txRef,transaction_reference:txRef,amount:amountMinor/100,currency:"NGN",status:"pending"});
  if(error){await admin.from("billing_transactions").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",ledger.id);return json(500,{error:"could_not_create_campaign_payment_record"});}
 }
 const payload:Record<string,unknown>={tx_ref:txRef,amount:amountMinor/100,currency:"NGN",redirect_url:`${site.replace(/\/$/,"")}/billing`,customer:{email:user.email},customizations:{title:"VANTORA",description:purpose==="campaign_budget"?"VANTORA campaign budget":"VANTORA Plus subscription"},meta:{...metadata,vantora_transaction_id:ledger.id,user_id:user.id}};
 if(planId)payload.payment_plan=Number(planId);
 const response=await fetch("https://api.flutterwave.com/v3/payments",{method:"POST",headers:{Authorization:`Bearer ${secret}`,"Content-Type":"application/json"},body:JSON.stringify(payload)});
 const result=await response.json().catch(()=>null);
 if(!response.ok||result?.status!=="success"||!result?.data?.link){
  await admin.from("billing_transactions").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",ledger.id);
  if(campaignId)await admin.from("campaign_payments").update({status:"failed"}).eq("transaction_reference",txRef);
  return json(502,{error:"flutterwave_initialization_failed",message:"Flutterwave did not create a checkout session."});
 }
 await admin.from("billing_transactions").update({status:"pending",authorization_url:result.data.link,updated_at:new Date().toISOString()}).eq("id",ledger.id);
 return json(200,{authorization_url:result.data.link,reference:txRef,purpose,amount_minor:amountMinor,currency:"NGN",mode:"test"});
});