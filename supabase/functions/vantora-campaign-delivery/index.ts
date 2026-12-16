import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type BuyerRequest = {
  id: string; buyer_id: string; title: string; details: string | null; category: string;
  market: string | null; budget_min: number | null; budget_max: number | null; currency: string | null;
};
const STOP_WORDS = new Set(["about","after","also","and","are","beginner","business","course","covering","from","guide","help","into","learn","looking","need","online","practical","product","service","that","their","them","this","those","through","want","with","your","will","would","people","best","good","great","complete","simple","easy"]);
const DOMAIN_TERMS = new Set(["marketing","advertising","advertisement","customer","acquisition","sales","social","affiliate","dropshipping","ecommerce","commerce","software","design","development","education","tutoring","fitness","health","finance","accounting","legal","travel","food","beauty","fashion","realestate","property","logistics","shipping","security","automation","analytics","content","writing","video","photography"]);
function meaningfulTokens(value: string) {
  return new Set((value.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(token => token.length >= 4 && !STOP_WORDS.has(token)));
}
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
  // Campaign budgets are prepaid in full. Buyer introductions do not incur
  // a separate per-enquiry debit; delivery eligibility is governed by payment,
  // approval, schedule and matching rules.
  // Re-queue jobs paused by the retired per-enquiry pricing gate.
  const { error: legacyResumeError } = await db.from("campaign_delivery_jobs")
    .update({ status: "queued", last_error: null, queued_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("status", "paused")
    .eq("last_error", "Campaign delivery is paused: qualified-lead pricing has not been configured.");
  if (legacyResumeError) return reply({ error: "Legacy campaign jobs could not be resumed." }, 500);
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
        .select("id,seller_id,listing_id,campaign_name,target_market,budget_amount,currency,objective,listings!inner(id,title,description,category,price,currency,status)")
        .eq("id", job.campaign_id).eq("seller_id", job.seller_id).eq("status", "active")
        .eq("payment_status", "paid").eq("approval_status", "approved")
        .lte("starts_at", now).gt("ends_at", now).maybeSingle();
      if (campaignError) throw campaignError;
      const listing = campaign?.listings;
      if (!campaign || !listing || listing.status !== "published") {
        await db.from("campaign_delivery_jobs").update({ status: "paused", updated_at: new Date().toISOString(), last_error: "Campaign is not currently eligible for delivery." }).eq("id", job.id);
        continue;
      }

      if (campaign.objective !== "qualified_leads") {
        const completedAt = new Date().toISOString();
        const { error: placementDoneError } = await db.from("campaign_delivery_jobs").update({
          status: "completed", attempts: 0, eligible_requests_found: 0, matches_created: 0,
          completed_at: completedAt, updated_at: completedAt, last_error: null,
        }).eq("id", job.id);
        if (placementDoneError) throw placementDoneError;
        results.push({ campaign_id: campaign.id, objective: campaign.objective, buyer_introductions: 0, channel: "VANTORA Discovery sponsored placement" });
        continue;
      }

      let requestQuery = db.from("buyer_requests")
        .select("id,buyer_id,title,details,category,market,budget_min,budget_max,currency")
        .eq("status", "open").eq("publicly_discoverable", true)
        .neq("buyer_id", campaign.seller_id);
      const target = (campaign.target_market || "").trim().toLowerCase();
      const legacyMarketAliases = ({ nigeria:"ng",ng:"nigeria",germany:"de",de:"germany","united states":"us",us:"united states","united kingdom":"gb",gb:"united kingdom",canada:"ca",ca:"canada",australia:"au",au:"australia","new zealand":"nz",nz:"new zealand",ghana:"gh",gh:"ghana",kenya:"ke",ke:"kenya","south africa":"za",za:"south africa",uganda:"ug",ug:"uganda",tanzania:"tz",tz:"tanzania",india:"in",in:"india",japan:"jp",jp:"japan",china:"cn",cn:"china",singapore:"sg",sg:"singapore","united arab emirates":"ae",ae:"united arab emirates","saudi arabia":"sa",sa:"saudi arabia",switzerland:"ch",ch:"switzerland",sweden:"se",se:"sweden",norway:"no",no:"norway",denmark:"dk",dk:"denmark",brazil:"br",br:"brazil",mexico:"mx",mx:"mexico",philippines:"ph",ph:"philippines",indonesia:"id",id:"indonesia",egypt:"eg",eg:"egypt",pakistan:"pk",pk:"pakistan",bangladesh:"bd",bd:"bangladesh",france:"fr",fr:"france",italy:"it",it:"italy",spain:"es",es:"spain",netherlands:"nl",nl:"netherlands",ireland:"ie",ie:"ireland",poland:"pl",pl:"poland",türkiye:"tr",turkey:"tr",tr:"türkiye","south korea":"kr",kr:"south korea",malaysia:"my",my:"malaysia",thailand:"th",th:"thailand",vietnam:"vn",vn:"vietnam"} as Record<string,string>);
      const marketAlias = /^[a-z]{2}$/.test(target)
        ? (new Intl.DisplayNames(["en"], { type: "region" }).of(target.toUpperCase()) || target).toLowerCase()
        : (legacyMarketAliases[target] || target);
      if (target && !["global", "all markets"].includes(target)) {
        const quoteMarket = (value: string) => `"${value.replace(/\\/g,"\\\\").replace(/"/g,\\"\\")}"`; requestQuery = requestQuery.or(`market.ilike.${quoteMarket(target)},market.ilike.${quoteMarket(marketAlias)}`);
      }
      const { data: openRequests, error: requestError } = await requestQuery
        .order("created_at", { ascending: false }).limit(1000);
      if (requestError) throw requestError;

      const offerTokens = meaningfulTokens(`${listing.title ?? ""} ${listing.description ?? ""}`);
      const eligible = (openRequests ?? []).filter((r: BuyerRequest) => {
        const requestMarket = (r.market || "").trim().toLowerCase();
        const marketOK = !target || ["global", "all markets"].includes(target) || requestMarket === target || requestMarket === marketAlias;
        const currencyOK = !r.currency || !listing.currency || r.currency.trim().toUpperCase() === listing.currency.trim().toUpperCase();
        const budgetOK = listing.price == null || ((r.budget_min == null || Number(listing.price) >= Number(r.budget_min)) && (r.budget_max == null || Number(listing.price) <= Number(r.budget_max)));
        const exactCategory = (r.category || "").trim().toLowerCase() === (listing.category || "").trim().toLowerCase();
        const requestTokens = meaningfulTokens(`${r.title ?? ""} ${r.details ?? ""}`);
        const shared = [...requestTokens].filter(token => offerTokens.has(token));
        const topicMatch = (r.category || "").trim().toLowerCase() === "general" && shared.length >= 2 && shared.some(token => DOMAIN_TERMS.has(token));
        return marketOK && currencyOK && budgetOK && (exactCategory || topicMatch) && r.buyer_id !== campaign.seller_id;
      }).slice(0, 100);

      const { data: introducedCount, error: batchError } = await db.rpc("record_campaign_delivery_batch", {
        p_campaign_id: campaign.id,
        p_listing_id: campaign.listing_id,
        p_seller_id: campaign.seller_id,
        p_matches: eligible.map((r: BuyerRequest) => ({
          buyer_request_id: r.id,
          buyer_id: r.buyer_id,
          match_reason: `Campaign ${campaign.campaign_name}: ${(r.category || "").trim().toLowerCase() === "general" ? "strong topic" : "category"} match with compatible market, currency and buyer budget.`,
        })),
      });
      if (batchError) throw batchError;
      const createdCount = Number(introducedCount ?? 0);
      const { error: doneError } = await db.from("campaign_delivery_jobs").update({
        status: "completed", attempts: 0, eligible_requests_found: eligible.length, matches_created: createdCount,
        completed_at: new Date().toISOString(), updated_at: new Date().toISOString(), last_error: null,
      }).eq("id", job.id);
      if (doneError) throw doneError;
      results.push({ campaign_id: campaign.id, budget: campaign.budget_amount, currency: campaign.currency, matching_requests: eligible.length, buyer_introductions: createdCount, channel: "VANTORA open buyer requests" });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Delivery failed.";
      await db.from("campaign_delivery_jobs").update({ status: "failed", last_error: message.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", job.id);
      results.push({ campaign_id: job.campaign_id, error: message });
    }
  }
  return reply({ processed_jobs: results.length, results, note: "This worker reaches only buyers who have already posted matching open requests on VANTORA. No external ad inventory or guaranteed sales are included." });
});
