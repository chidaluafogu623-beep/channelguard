import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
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
  try {
    const body = await req.json();
    const campaignId = String(body.campaign_id ?? "");
    const eventType = String(body.event_type ?? "");
    const visitorId = String(body.visitor_id ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(campaignId)) return reply({ error: "Invalid campaign." }, 400);
    if (!["impression", "click", "whatsapp_click", "website_visit"].includes(eventType)) return reply({ error: "Invalid event type." }, 400);
    if (visitorId.length < 16 || visitorId.length > 100) return reply({ error: "Invalid visitor token." }, 400);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(visitorId));
    const tokenHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("record_public_campaign_event", {
      p_campaign_id: campaignId, p_event_type: eventType, p_visitor_token_hash: tokenHash,
    });
    if (error) throw error;
    return reply({ recorded: Boolean(data) });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Could not record campaign event." }, 400);
  }
});
