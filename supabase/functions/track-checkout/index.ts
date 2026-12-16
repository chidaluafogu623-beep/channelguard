import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });

  const requestUrl = new URL(req.url);
  const listingId = requestUrl.searchParams.get("listing_id");
  if (!listingId || !/^[0-9a-f-]{36}$/i.test(listingId)) {
    return new Response("Invalid listing", { status: 400 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return new Response("Tracking is unavailable", { status: 503 });

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const { data: listing, error } = await admin
    .from("listings")
    .select("id,status,checkout_url")
    .eq("id", listingId)
    .maybeSingle();

  if (error) return new Response("Could not load offer", { status: 502 });
  if (!listing || listing.status !== "published" || !listing.checkout_url) {
    return new Response("This offer is not currently available", { status: 404 });
  }

  let destination: URL;
  try {
    destination = new URL(listing.checkout_url);
    if (destination.protocol !== "https:" && destination.protocol !== "http:") throw new Error("Invalid protocol");
  } catch {
    return new Response("Seller checkout link is invalid", { status: 422 });
  }

  const cookie = req.headers.get("cookie") ?? "";
  const existingVisitor = cookie.match(/(?:^|;\s*)cg_vid=([0-9a-f-]{36})(?:;|$)/i)?.[1];
  const visitorId = existingVisitor ?? crypto.randomUUID();
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const visitorHash = await sha256(visitorId + ":" + forwarded);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { data: recent, error: lookupError } = await admin
    .from("referral_events")
    .select("id")
    .eq("listing_id", listingId)
    .eq("visitor_token_hash", visitorHash)
    .eq("event_type", "checkout_click")
    .gte("occurred_at", since)
    .limit(1);

  if (!lookupError && (!recent || recent.length === 0)) {
    await admin.from("referral_events").insert({
      listing_id: listingId,
      visitor_token_hash: visitorHash,
      event_type: "checkout_click",
    });
  }

  const headers = new Headers({ Location: destination.toString(), "Cache-Control": "no-store" });
  if (!existingVisitor) headers.append("Set-Cookie", `cg_vid=${visitorId}; Max-Age=31536000; Path=/; HttpOnly; Secure; SameSite=Lax`);
  return new Response(null, { status: 302, headers });
});
