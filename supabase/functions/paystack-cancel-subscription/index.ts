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
 if(mode!=="test"||!secret?.startsWith("sk_test_"))return json(503,{error:"test_billing_not_configured"});
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await userClient.auth.getUser();const user=userData?.user;
 if(userError||!user)return json(401,{error:"invalid_session"});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return json(400,{error:"invalid_json"});}
 const id=typeof body.subscription_id==="string"?body.subscription_id:"";
 if(!/^[0-9a-f-]{36}$/i.test(id))return json(400,{error:"valid_subscription_id_required"});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:sub,error}=await admin.from("billing_subscriptions").select("id,user_id,provider_subscription_code,provider_email_token,status")
  .eq("id",id).eq("user_id",user.id).maybeSingle();
 if(error)return json(500,{error:"subscription_lookup_failed"});
 if(!sub)return json(404,{error:"subscription_not_found"});
 if(!sub.provider_subscription_code||!sub.provider_email_token)return json(409,{error:"subscription_cancellation_unavailable"});
 if(!["active","past_due"].includes(sub.status))return json(409,{error:"subscription_not_cancellable",status:sub.status});
 const response=await fetch("https://api.paystack.co/subscription/disable",{
  method:"POST",headers:{Authorization:`Bearer ${secret}`,"Content-Type":"application/json"},
  body:JSON.stringify({code:sub.provider_subscription_code,token:sub.provider_email_token})
 });
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.status)return json(502,{error:"paystack_cancellation_failed",message:"Paystack could not confirm the renewal cancellation."});
 const now=new Date().toISOString();
 const {error:updateError}=await admin.from("billing_subscriptions").update({status:"non_renewing",cancel_at_period_end:true,updated_at:now}).eq("id",sub.id).eq("user_id",user.id);
 if(updateError)return json(500,{error:"subscription_status_update_failed"});
 await admin.from("seller_subscriptions").update({cancel_at_period_end:true,updated_at:now})
  .eq("seller_id",user.id).eq("provider_subscription_id",sub.provider_subscription_code);
 return json(200,{success:true,cancel_at_period_end:true,message:"Automatic renewal has been disabled. Access remains available until the current paid period ends."});
});
