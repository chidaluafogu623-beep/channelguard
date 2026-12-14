import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
Deno.serve((req:Request)=>new Response(JSON.stringify({error:"payment_provider_replaced",message:"VANTORA billing has moved to Flutterwave. This Paystack endpoint is retired."}),{status:req.method==="OPTIONS"?204:410,headers}));
