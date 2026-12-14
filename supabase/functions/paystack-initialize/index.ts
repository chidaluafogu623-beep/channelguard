import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
Deno.serve((req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 return new Response(JSON.stringify({error:"provider_retired",message:"Paystack has been retired from VANTORA. Use the Flutterwave billing integration."}),{status:410,headers});
});
