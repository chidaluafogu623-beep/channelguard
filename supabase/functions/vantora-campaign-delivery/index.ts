import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type BuyerRequest = {
  id: string; buyer_id: string; title: string; category: string;
  market: string | null; budget_max: number | null; currency: string | null;
};
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-vantora-cron-token",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return reply({ error: "Server configuration is incomplete." }, 500);
  const bearer = req.headers.get("Authorization") ?? "";
  const cronToken = req.headers.get("x-vantora-cron-token") ?? "";
  const expectedCronToken = Deno.env.get("VANTORA_CRON_TOKEN") ?? "";
  const serviceAuthorized = bearer === `Bearer ${serviceKey}`;
  const cronAuthorized = Boolean(expectedCronToken) && cronToken === expectedCronToken;
  if (!serviceAuthorized && !cronAuthorized) return reply({ error: "Forbidden" }, 403);

  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const now = new Date().toISOString();
  const { data: jobs, error } = await db.from("campaign_delivery_jobs")
    .select("id,campaign_id,seller_id,attempts").eq("status", "queued")
    .lte("queued_at", now).order("queued_at").limit(10);
  if (error) return reply({ error: error.message }, 500);

  const results: Record<string, unknown>[] = [];
  for (const job of jobs ?? []) {
    const { data: claimed } = await db.from("campaign_delivery_jobs")
      .update({ status: "processing", started_at: now, attempts: job.attempts + 1, updated_at: now })
      .eq("id", job.id).eq("status", "queued").select("id").maybeSingle();
    if (!claimed) continue;
    try {
      const { data: campaign, error: campaignError } = await db.from("seller_campaigns")
        .select("id,seller_id,listing_id,campaign_name,target_market,budget_amount,currency,objective,listings!inner(id,title,category,price,currency,status)")
        .eq("id", job.campaign_id).eq("seller_id", job.seller_id).eq("status", "active")
        .eq("payment_status", "paid").eq("approval_status", "approved")
        .lte("starts_at", now).gt("ends_at", now).maybeSingle();
      if (campaignError) throw campaignError;
      const listing = campaign?.listings;
      if (!campaign || !listing || listing.status !== "published") {
        await db.from("campaign_delivery_jobs").update({ status: "paused", updated_at: new Date().toISOString(), last_error: "Campaign is not currently eligible for delivery." }).eq("id", job.id);
        continue;
      }

      const { data: openRequests, error: requestError } = await db.from("buyer_requests")
        .select("id,buyer_id,title,category,market,budget_max,currency")
        .eq("status", "open").eq("publicly_discoverable", true).eq("category", listing.category)
        .neq("buyer_id", campaign.seller_id).order("created_at", { ascending: false }).limit(250);
      if (requestError) throw requestError;

      const target = (campaign.target_market || "").trim().toLowerCase();
      const eligible = (openRequests ?? []).filter((r: BuyerRequest) => {
        const market = (r.market || "").trim().toLowerCase();
        const marketOK = !target || ["global", "all markets"].includes(target) || !market || market === "global" || market === target;
        const currencyOK = !r.currency || !listing.currency || r.currency.trim() === listing.currency.trim();
        const budgetOK = listing.price == null || r.budget_max == null || Number(r.budget_max) >= Number(listing.price);
        return marketOK && currencyOK && budgetOK && r.buyer_id !== campaign.seller_id;
      }).slice(0, 100);

      let created: Array<{ id: string; buyer_request_id: string; buyer_id: string }> = [];
      if (eligible.length) {
        const { data, error: matchError } = await db.from("matches").upsert(
          eligible.map((r: BuyerRequest) => ({
            buyer_request_id: r.id, listing_id: campaign.listing_id, buyer_id: r.buyer_id,
            seller_id: campaign.seller_id,
            match_reason: `Campaign ${campaign.campaign_name}: your open request matches this offer's category, market and stated budget.`,
            status: "suggested",
          })),
          { onConflict: "buyer_request_id,listing_id", ignoreDuplicates: true },
        ).select("id,buyer_request_id,buyer_id");
        if (matchError) throw matchError;
        created = data ?? [];
      }
      if (created.length) {
        const notificationRows = created.flatMap(match => [
          {
            user_id: match.buyer_id,
            notification_type: "new_match",
            title: "A business responded to your request",
            body: `A VANTORA campaign introduced "${listing.title}" for your buyer request. Review the offer in your workspace.`,
            href: "/dashboard",
          },
          {
            user_id: campaign.seller_id,
            notification_type: "new_match",
            title: "A campaign found a relevant buyer",
            body: `Your campaign introduced "${listing.title}" to a buyer with a matching open request. Review the connection in your workspace.`,
            href: "/dashboard",
          },
        ]);
        const { error: notificationsError } = await db.from("user_notifications").insert(notificationRows);
        if (notificationsError) throw notificationsError;

        const { error: recipientsError } = await db.from("campaign_delivery_recipients").upsert(
          created.map(m => ({
            campaign_id: campaign.id, seller_id: campaign.seller_id,
            buyer_request_id: m.buyer_request_id, buyer_id: m.buyer_id,
            match_id: m.id, channel: "vantora_buyer_requests", status: "introduced",
          })),
          { onConflict: "campaign_id,buyer_request_id", ignoreDuplicates: true },
        );
        if (recipientsError) throw recipientsError;
        const { error: eventsError } = await db.from("campaign_events").insert(
          created.map(m => ({ campaign_id: campaign.id, listing_id: campaign.listing_id, actor_id: m.buyer_id, event_type: "qualified_lead" })),
        );
        if (eventsError) throw eventsError;
      }
      const { error: doneError } = await db.from("campaign_delivery_jobs").update({
        status: "completed", eligible_requests_found: eligible.length, matches_created: created.length,
        completed_at: new Date().toISOString(), updated_at: new Date().toISOString(), last_error: null,
      }).eq("id", job.id);
      if (doneError) throw doneError;
      results.push({ campaign_id: campaign.id, budget: campaign.budget_amount, currency: campaign.currency, matching_requests: eligible.length, buyer_introductions: created.length, channel: "VANTORA open buyer requests" });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Delivery failed.";
      await db.from("campaign_delivery_jobs").update({ status: "failed", last_error: message.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", job.id);
      results.push({ campaign_id: job.campaign_id, error: message });
    }
  }
  return reply({ processed_jobs: results.length, results, note: "This worker reaches only buyers who have already posted matching open requests on VANTORA. No external ad inventory or guaranteed sales are included." });
});
