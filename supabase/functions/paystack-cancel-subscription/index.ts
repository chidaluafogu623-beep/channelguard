import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json(405,{error:"method_not_allowed"});
 const auth=req.headers.get("Authorization");if(!auth)return json(401,{error:"authentication_required"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const secret=Deno.env.get("PAYSTACK_SECRET_KEY"),mode=Deno.env.get("PAYSTACK_MODE")||"test";
 if(!url||!anon||!service)return json(503,{error:"billing_backend_not_configured"});
 if(mode!=="live"||!secret?.startsWith("sk_live_"))return json(503,{error:"billing_not_enabled",message:"Subscription management is disabled until the adult-managed Paystack merchant account is approved and live billing is enabled."});
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await userClient.auth.getUser();const user=userData?.user;
 if(userError||!user)return json(401,{error:"invalid_session"});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:sub,error}=await admin.from("billing_subscriptions").select("id,provider_subscription_code,provider_email_token,status")
  .eq("user_id",user.id).in("status",["active","non_renewing","past_due"])
  .not("provider_subscription_code","is",null).order("created_at",{ascending:false}).limit(1).maybeSingle();
 if(error)return json(500,{error:"subscription_lookup_failed"});
 if(!sub?.provider_subscription_code||!sub.provider_email_token)return json(409,{error:"subscription_cancellation_unavailable",message:"Paystack has not supplied the subscription cancellation token yet."});
 const response=await fetch("https://api.paystack.co/subscription/disable",{
  method:"POST",headers:{Authorization:`Bearer ${secret}`,"Content-Type":"application/json"},
  body:JSON.stringify({code:sub.provider_subscription_code,token:sub.provider_email_token})
 });
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.status)return json(502,{error:"paystack_cancellation_failed",message:"Paystack could not confirm the cancellation request."});
 const now=new Date().toISOString();
 await admin.from("billing_subscriptions").update({status:"cancelled",cancel_at_period_end:false,updated_at:now}).eq("id",sub.id);
 await admin.from("seller_subscriptions").update({status:"cancelled",cancel_at_period_end:false,updated_at:now}).eq("provider_subscription_id",sub.provider_subscription_code).eq("seller_id",user.id);
 return json(200,{cancelled:true,message:"The recurring subscription has been disabled in Paystack live mode."});
});
