import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });

  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply(401, { error: "authentication_required" });

  let campaignId: string;
  try {
    const body = await req.json();
    campaignId = typeof body?.campaign_id === "string" ? body.campaign_id : "";
  } catch {
    return reply(400, { error: "invalid_json" });
  }
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) return reply(400, { error: "invalid_campaign_id" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return reply(503, { error: "campaign_activation_not_configured" });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData?.user;
  if (userError || !user) return reply(401, { error: "invalid_session" });

  const { data: campaign, error: campaignError } = await userClient
    .from("seller_campaigns")
    .select("id,seller_id,status,payment_status,approval_status,budget_amount,budget_amount_usd,currency,duration_days")
    .eq("id", campaignId)
    .maybeSingle();

  if (campaignError) return reply(500, { error: "campaign_lookup_failed" });
  if (!campaign || campaign.seller_id !== user.id) return reply(404, { error: "campaign_not_found" });
  if (campaign.status !== "draft" || campaign.payment_status !== "unpaid" || campaign.approval_status !== "approved") {
    return reply(409, { error: "campaign_not_eligible_for_activation", message: "Campaign must be approved and still unpaid before activation." });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: payment, error: paymentError } = await admin
    .from("campaign_payments")
    .select("id,amount,currency,status")
    .eq("campaign_id", campaign.id)
    .eq("seller_id", user.id)
    .eq("status", "paid")
    
    .not("verified_at", "is", null)
    .not("provider_payment_id", "is", null)
    .limit(1)
    .maybeSingle();

  if (paymentError) return reply(500, { error: "payment_verification_lookup_failed" });
  const expectedPaymentCurrency = campaign.currency === "NGN" ? "NGN" : "USD";
  const expectedPaymentAmount = campaign.currency === "NGN" ? Number(campaign.budget_amount) : Number(campaign.budget_amount_usd);
  if (payment && (payment.currency !== expectedPaymentCurrency || Math.round(Number(payment.amount)*100) !== Math.round(expectedPaymentAmount*100))) return reply(409,{error:"campaign_payment_amount_mismatch",message:"The verified payment does not match the campaign budget and currency conversion."});

  const now = new Date();
  if (!payment) {
    return reply(402, { error: "verified_campaign_payment_required", message: "A verified payment for the exact campaign budget is required. A Plus subscription does not replace campaign spend." });
  }

  const endsAt = new Date(now.getTime() + Number(campaign.duration_days) * 24 * 60 * 60 * 1000);
  const { data: activated, error: activationError } = await admin
    .from("seller_campaigns")
    .update({
      status: "active",
      payment_status: "paid",
      starts_at: now.toISOString(),
      ends_at: endsAt.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq("id", campaign.id)
    .eq("seller_id", user.id)
    .eq("status", "draft")
    .eq("payment_status", "unpaid")
    .select("id,status,starts_at,ends_at")
    .maybeSingle();

  if (activationError) return reply(500, { error: "campaign_activation_failed" });
  if (!activated) return reply(409, { error: "campaign_state_changed_retry" });

  // The database trigger queues delivery. Kick the private worker immediately after activation.
  const deliveryResponse = await fetch(`${supabaseUrl}/functions/v1/vantora-campaign-delivery`, {
    method: "POST",
    headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": "application/json" },
    body: JSON.stringify({ trigger: "campaign_activated" }),
  });
  const delivery = await deliveryResponse.json().catch(() => ({ error: "Delivery worker response unavailable." }));
  return reply(200, { success: true, campaign: activated, entitlement: "verified_campaign_payment", delivery });
});
