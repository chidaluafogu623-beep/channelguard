import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });

  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply(401, { error: "authentication_required" });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return reply(503, { error: "review_not_configured" });

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  const user = authData?.user;
  if (authError || !user) return reply(401, { error: "invalid_session" });

  let body: { campaign_id?: string; decision?: string; note?: string };
  try { body = await req.json(); } catch { return reply(400, { error: "invalid_json" }); }
  const campaignId = body.campaign_id || "";
  const decision = body.decision || "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(campaignId) || !["approve", "reject"].includes(decision)) {
    return reply(400, { error: "invalid_review_request" });
  }
  if (note.length > 1000) return reply(400, { error: "review_note_too_long" });
  if (decision === "reject" && note.length < 8) {
    return reply(400, { error: "rejection_reason_required", message: "Provide a clear reason of at least 8 characters." });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const [reviewerResult, platformAdminResult] = await Promise.all([
    admin.from("campaign_reviewers").select("user_id").eq("user_id", user.id).maybeSingle(),
    admin.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (reviewerResult.error || platformAdminResult.error) return reply(500, { error: "reviewer_check_failed" });
  if (!reviewerResult.data && !platformAdminResult.data) return reply(403, { error: "campaign_review_permission_required" });

  const { data: campaign, error: campaignError } = await admin
    .from("seller_campaigns")
    .select("id,seller_id,campaign_name,approval_status")
    .eq("id", campaignId).maybeSingle();
  if (campaignError) return reply(500, { error: "campaign_lookup_failed" });
  if (!campaign) return reply(404, { error: "campaign_not_found" });
  if (campaign.seller_id === user.id) return reply(403, { error: "self_review_not_allowed", message: "Campaign owners cannot review their own campaigns." });
  if (campaign.approval_status !== "pending") return reply(409, { error: "campaign_already_reviewed" });

  const approved = decision === "approve";
  const { data: updated, error: updateError } = await admin
    .from("seller_campaigns")
    .update({
      approval_status: approved ? "approved" : "rejected",
      approved_at: approved ? new Date().toISOString() : null,
      approved_by: approved ? user.id : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", campaignId).eq("approval_status", "pending")
    .select("id,approval_status,approved_at").maybeSingle();
  if (updateError) return reply(500, { error: "campaign_review_update_failed" });
  if (!updated) return reply(409, { error: "campaign_review_race_retry" });

  const { error: auditError } = await admin.from("campaign_review_events").insert({
    campaign_id: campaign.id,
    seller_id: campaign.seller_id,
    reviewer_id: user.id,
    decision: approved ? "approved" : "rejected",
    note,
  });
  if (auditError) {
    console.error("Campaign review audit write failed", auditError.message);
    return reply(500, { error: "campaign_review_audit_failed", campaign: updated });
  }

  const { error: notificationError } = await admin.from("user_notifications").insert({
    user_id: campaign.seller_id,
    notification_type: "campaign_review",
    title: approved ? "Campaign approved" : "Campaign needs changes",
    body: approved
      ? `Your campaign "${campaign.campaign_name}" was approved. It still needs verified payment before it can launch.`
      : `Your campaign "${campaign.campaign_name}" was not approved. Review note: ${note}`,
    href: "/dashboard#campaign-workspace",
  });
  if (notificationError) console.error("Campaign review notification failed", notificationError.message);

  return reply(200, { success: true, campaign: updated, audit_recorded: true });
});
