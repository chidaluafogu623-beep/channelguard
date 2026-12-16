import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (status:number, body:Record<string,unknown>) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req:Request) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:cors});
  if (req.method !== "POST") return reply(405,{error:"method_not_allowed"});
  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply(401,{error:"authentication_required"});

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply(503,{error:"billing_backend_not_configured"});

  const userClient = createClient(url, anon, {
    global:{headers:{Authorization:authorization}},
    auth:{persistSession:false,autoRefreshToken:false},
  });
  const {data:userData,error:userError} = await userClient.auth.getUser();
  if (userError || !userData?.user) return reply(401,{error:"invalid_session"});

  const mode = Deno.env.get("PAYSTACK_MODE") || "disabled";
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY") || "";
  const liveEnabled = mode === "live"
    && Deno.env.get("PAYSTACK_LIVE_ENABLED") === "true"
    && secret.startsWith("sk_live_");
  const testEnabled = mode === "test"
    && Deno.env.get("VANTORA_ALLOW_TEST_CHECKOUT") === "true"
    && secret.startsWith("sk_test_");
  const paymentsEnabled = liveEnabled || testEnabled;

  // Campaigns use a prepaid total budget with a $2 USD-equivalent minimum.
  // No per-qualified-enquiry price configuration is required.
  const campaignPricingReady = true;
  const plusPlansReady = Boolean(Deno.env.get("PAYSTACK_PLUS_MONTHLY_PLAN_CODE"))
    && Boolean(Deno.env.get("PAYSTACK_PLUS_ANNUAL_PLAN_CODE"));

  return reply(200,{
    mode: liveEnabled ? "live" : testEnabled ? "test" : "disabled",
    payments_enabled: paymentsEnabled,
    campaign_checkout_enabled: paymentsEnabled && campaignPricingReady,
    plus_checkout_enabled: paymentsEnabled && plusPlansReady,
    campaign_pricing_ready: campaignPricingReady,
    message: !paymentsEnabled
      ? "Checkout is unavailable until the approved merchant configuration is enabled."
      : !campaignPricingReady
        ? "Campaign checkout is paused until VANTORA publishes its qualified-lead price."
        : testEnabled
          ? "Sandbox checkout is enabled for controlled testing only; no live customer charges are collected."
          : "Live checkout is enabled.",
  });
});
