import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json(405,{error:"method_not_allowed"});
 const auth=req.headers.get("Authorization");if(!auth)return json(401,{error:"authentication_required"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const secret=Deno.env.get("PAYSTACK_SECRET_KEY"),mode=Deno.env.get("PAYSTACK_MODE")||"disabled";
 if(!url||!anon||!service)return json(503,{error:"billing_backend_not_configured"});
 if(mode!=="live"||!secret?.startsWith("sk_live_"))return json(503,{error:"billing_not_enabled",message:"VANTORA payment verification is disabled until the adult-managed Paystack merchant account is approved and live billing is enabled."});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return json(400,{error:"invalid_json"});}
 const reference=typeof body.reference==="string"?body.reference:"";
 if(!/^VANTORA-[0-9a-f-]{36}$/i.test(reference))return json(400,{error:"invalid_reference"});
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await userClient.auth.getUser();const user=userData?.user;
 if(userError||!user)return json(401,{error:"invalid_session"});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:tx,error:txError}=await admin.from("billing_transactions").select("*").eq("reference",reference).eq("user_id",user.id).maybeSingle();
 if(txError)return json(500,{error:"transaction_lookup_failed"});
 if(!tx)return json(404,{error:"transaction_not_found"});
 if(tx.status==="paid")return json(200,{paid:true,purpose:tx.purpose,reference,subscription_activation_pending:tx.purpose==="plus_subscription"});
 if(tx.status==="refunded"||tx.status==="failed")return json(409,{paid:false,status:tx.status});
 const response=await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,{headers:{Authorization:`Bearer ${secret}`}});
 const result=await response.json().catch(()=>null);const data=result?.data;
 if(!response.ok||!result?.status||!data)return json(502,{error:"paystack_verification_failed"});
 if(data.status!=="success")return json(200,{paid:false,status:data.status||"pending"});
 if(Number(data.amount)!==Number(tx.amount_minor)||data.currency!==tx.currency||data.reference!==reference)return json(409,{error:"payment_details_mismatch"});
 const customerCode=typeof data.customer?.customer_code==="string"?data.customer.customer_code:null;
 await admin.from("billing_transactions").update({status:"paid",provider_transaction_id:String(data.id),provider_customer_code:customerCode,paid_at:data.paid_at||new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",tx.id);
 if(tx.purpose==="campaign_budget"&&tx.campaign_id){
   const {data:campaign}=await admin.from("seller_campaigns").select("id,seller_id,status,payment_status,approval_status,budget_amount,budget_amount_usd,currency,duration_days").eq("id",tx.campaign_id).maybeSingle();
   const expectedCurrency=campaign?.currency==="NGN"?"NGN":"USD";
   const expectedAmount=campaign?.currency==="NGN"?Number(campaign?.budget_amount):Number(campaign?.budget_amount_usd);
   if(!campaign||campaign.seller_id!==user.id||tx.currency!==expectedCurrency||!campaign.budget_amount_usd||campaign.approval_status!=="approved"||campaign.status!=="draft"||campaign.payment_status!=="unpaid"||Math.round(expectedAmount*100)!==Number(tx.amount_minor))return json(409,{error:"campaign_not_eligible_for_activation"});
   const now=new Date(),end=new Date(now.getTime()+Number(campaign.duration_days)*86400000);
   await admin.from("campaign_payments").update({status:"paid",provider_payment_id:String(data.id),verified_at:now.toISOString()}).eq("transaction_reference",reference).eq("seller_id",user.id);
   const {error}=await admin.from("seller_campaigns").update({status:"active",payment_status:"paid",starts_at:now.toISOString(),ends_at:end.toISOString(),updated_at:now.toISOString()}).eq("id",campaign.id).eq("status","draft").eq("payment_status","unpaid");
   if(error)return json(500,{error:"campaign_activation_failed"});
   await fetch(`${url}/functions/v1/vantora-campaign-delivery`,{method:"POST",headers:{Authorization:`Bearer ${service}`,apikey:service,"Content-Type":"application/json"},body:JSON.stringify({trigger:"verified_payment_callback"})});
   return json(200,{paid:true,purpose:tx.purpose,reference,campaign_activated:true});
 }
 return json(200,{paid:true,purpose:tx.purpose,reference,subscription_activation_pending:true,message:"Payment verified. Recurring subscription confirmation is processed separately by Paystack's subscription webhook."});
});
