import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return json(405,{error:"method_not_allowed"});
 const auth=req.headers.get("Authorization");if(!auth)return json(401,{error:"authentication_required"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),secret=Deno.env.get("FLW_SECRET_KEY");
 if(!url||!anon||!service)return json(503,{error:"billing_backend_not_configured"});
 if(Deno.env.get("FLW_MODE")!=="test"||!secret?.startsWith("FLWSECK_TEST-"))return json(503,{error:"flutterwave_test_mode_not_configured"});
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:u,error:ue}=await userClient.auth.getUser();const user=u?.user;if(ue||!user)return json(401,{error:"invalid_session"});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return json(400,{error:"invalid_json"});}
 const id=typeof body.subscription_id==="string"?body.subscription_id:"";if(!/^[0-9a-f-]{36}$/i.test(id))return json(400,{error:"valid_subscription_id_required"});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:sub,error}=await admin.from("billing_subscriptions").select("id,user_id,provider_subscription_code,provider_customer_code,provider_plan_code,status,current_period_end").eq("id",id).eq("user_id",user.id).eq("provider","flutterwave").maybeSingle();
 if(error)return json(500,{error:"subscription_lookup_failed"});if(!sub)return json(404,{error:"subscription_not_found"});
 if(!["active","past_due","non_renewing"].includes(sub.status))return json(409,{error:"subscription_not_cancellable"});
 let providerId=sub.provider_subscription_code;
 if(!providerId&&sub.provider_customer_code&&sub.provider_plan_code){
  const list=await fetch(`https://api.flutterwave.com/v3/subscriptions?email=${encodeURIComponent(sub.provider_customer_code)}&plan=${encodeURIComponent(sub.provider_plan_code)}`,{headers:{Authorization:`Bearer ${secret}`}});
  const j=await list.json().catch(()=>null);const rows=Array.isArray(j?.data)?j.data:[];
  const found=rows.find((x:any)=>String(x.plan)===String(sub.provider_plan_code)&&String(x.status).toLowerCase()==="active");
  if(found)providerId=String(found.id);
 }
 if(!providerId)return json(409,{error:"subscription_cancellation_unavailable",message:"Flutterwave has not returned a cancellable subscription ID yet."});
 const response=await fetch(`https://api.flutterwave.com/v3/subscriptions/${encodeURIComponent(providerId)}/cancel`,{method:"PUT",headers:{Authorization:`Bearer ${secret}`,"Content-Type":"application/json"}});
 const result=await response.json().catch(()=>null);
 if(!response.ok||result?.status!=="success")return json(502,{error:"flutterwave_cancellation_failed"});
 const now=new Date().toISOString();
 await admin.from("billing_subscriptions").update({provider_subscription_code:providerId,status:"non_renewing",cancel_at_period_end:true,updated_at:now}).eq("id",sub.id).eq("user_id",user.id);
 await admin.from("seller_subscriptions").update({provider_subscription_id:providerId,cancel_at_period_end:true,updated_at:now}).eq("seller_id",user.id).eq("plan_code","plus").eq("provider","flutterwave");
 return json(200,{success:true,cancel_at_period_end:true,message:"Automatic renewal has been cancelled. Paid access remains until the current period ends."});
});