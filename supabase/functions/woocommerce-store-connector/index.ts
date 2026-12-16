import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const headers = { "Access-Control-Allow-Origin": "https://channelguard-next.vercel.app", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
Deno.serve((req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  return new Response(JSON.stringify({ error: "Store connections have been retired. Add and manage offers directly in VANTORA." }), { status: 410, headers });
});
