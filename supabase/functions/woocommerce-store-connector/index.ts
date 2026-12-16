import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://channelguard-next.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
const APP_URL = "https://channelguard-next.vercel.app";
const PROJECT_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(PROJECT_URL, SERVICE_KEY, { auth: { persistSession: false } });

async function sha256(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function isPublicIp(ip: string) {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return !(
      v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") ||
      v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") ||
      v.startsWith("feb") || v.startsWith("::ffff:")
    );
  }
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a,b] = parts;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)));
}
async function validStoreUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
    const host = u.hostname.toLowerCase();
    if (!host.includes(".") || host === "localhost" || host.endsWith(".local") ||
        host.endsWith(".internal") || host.endsWith(".test") ||
        /^\\d{1,3}(\\.\\d{1,3}){3}$/.test(host) || host.includes(":")) return null;
    const lookups = await Promise.allSettled([
      Deno.resolveDns(host, "A"), Deno.resolveDns(host, "AAAA")
    ]);
    const addresses = lookups.flatMap(x => x.status === "fulfilled" ? x.value : []);
    if (!addresses.length || addresses.some(ip => !isPublicIp(ip))) return null;
    return u.origin;
  } catch { return null; }
}
async function authenticate(req: Request) {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const userClient = createClient(PROJECT_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data, error } = await userClient.auth.getUser(token);
  return error || !data.user ? null : data.user;
}
function cleanHtml(value: string) {
  return value.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/\s+/g, " ").trim().slice(0, 5000);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  if (req.method === "POST" && url.searchParams.get("action") === "callback") {
    try {
      const body = await req.json();
      const state = String(body.user_id || "");
      const consumerKey = String(body.consumer_key || "");
      const consumerSecret = String(body.consumer_secret || "");
      const permission = String(body.key_permissions || "");
      if (state.length < 32 || !consumerKey.startsWith("ck_") ||
          !consumerSecret.startsWith("cs_") || permission !== "read") {
        return new Response("Invalid VANTORA connection callback", { status: 400 });
      }
      const { data: stateRows, error: stateError } = await admin.rpc("consume_store_connection_state", {
        p_state_hash: await sha256(state), p_provider: "woocommerce",
      });
      const pending = Array.isArray(stateRows) ? stateRows[0] : null;
      if (stateError || !pending) return new Response("Connection request expired or already used", { status: 400 });
      const host = new URL(pending.store_url).hostname;
      const secretPayload = JSON.stringify({ consumer_key: consumerKey, consumer_secret: consumerSecret });
      const { data: connectionId, error: saveError } = await admin.rpc("create_store_connection_secure", {
        p_user_id: pending.user_id,
        p_provider: "woocommerce",
        p_store_url: pending.store_url,
        p_store_name: host,
        p_external_store_id: host,
        p_secret: secretPayload,
        p_sync_mode: "catalogue",
      });
      if (saveError || !connectionId) return new Response("Could not securely save this connection", { status: 500 });
      await admin.from("store_connections").update({
        status: "connected",
        default_currency: pending.default_currency || "NGN",
        target_market: pending.target_market || "Global",
      }).eq("id", connectionId).eq("user_id", pending.user_id);
      return Response.redirect(`${APP_URL}/dashboard/store-connections?connected=1`, 303);
    } catch {
      return new Response("Invalid connection callback", { status: 400 });
    }
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const user = await authenticate(req);
  if (!user) return json({ error: "Sign in to VANTORA first." }, 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }

  if (body.action === "start") {
    const storeUrl = await validStoreUrl(String(body.store_url || ""));
    if (!storeUrl) return json({ error: "Enter a public HTTPS WooCommerce store URL." }, 400);
    const currency = String(body.default_currency || "NGN").toUpperCase();
    const market = String(body.target_market || "Global").trim().slice(0, 80);
    if (!/^[A-Z]{3}$/.test(currency)) return json({ error: "Enter a valid 3-letter currency code." }, 400);
    const state = `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
    const { error } = await admin.from("store_connection_states").insert({
      user_id: user.id, provider: "woocommerce", store_url: storeUrl,
      default_currency: currency, target_market: market,
      state_hash: await sha256(state), expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (error) return json({ error: "Could not start the secure connection. Try again." }, 500);
    const callback = `${PROJECT_URL}/functions/v1/woocommerce-store-connector?action=callback`;
    const params = new URLSearchParams({
      app_name: "VANTORA", scope: "read", user_id: state,
      return_url: `${APP_URL}/dashboard/store-connections?returned=1`,
      callback_url: callback,
    });
    return json({ authorization_url: `${storeUrl}/wc-auth/v1/authorize?${params.toString()}`, currency, market });
  }

  if (body.action === "sync") {
    const connectionId = String(body.connection_id || "");
    const currency = String(body.default_currency || "NGN").toUpperCase();
    const market = String(body.target_market || "Global").trim().slice(0, 80);
    if (!/^[0-9a-f-]{36}$/i.test(connectionId) || !/^[A-Z]{3}$/.test(currency))
      return json({ error: "Invalid connection or currency." }, 400);
    const { data: connection } = await admin.from("store_connections")
      .select("id,user_id,provider,store_url,status").eq("id", connectionId)
      .eq("user_id", user.id).eq("provider", "woocommerce").maybeSingle();
    if (!connection || connection.status !== "connected") return json({ error: "Connected store not found." }, 404);
    const { data: credentials, error: secretError } = await admin.rpc("read_store_connection_secret", { p_connection_id: connectionId });
    const record = Array.isArray(credentials) ? credentials[0] : null;
    if (secretError || !record?.secret) return json({ error: "Stored store credentials are unavailable." }, 500);
    let keys: { consumer_key: string; consumer_secret: string };
    try { keys = JSON.parse(record.secret); } catch { return json({ error: "Stored credentials are invalid." }, 500); }
    const base = await validStoreUrl(connection.store_url);
    if (!base) return json({ error: "Store URL is no longer valid." }, 400);
    const auth = btoa(`${keys.consumer_key}:${keys.consumer_secret}`);
    let imported = 0;
    let page = 1;
    try {
      while (page <= 5) {
        const endpoint = `${base}/wp-json/wc/v3/products?status=publish&per_page=100&page=${page}`;
        const response = await fetch(endpoint, {
          headers: { Authorization: `Basic ${auth}`, Accept: "application/json" },
          redirect: "manual",
          signal: AbortSignal.timeout(15000),
        });
        if (response.status >= 300 && response.status < 400) return json({ error: "The store redirected the API request. Check its HTTPS and WordPress URL settings." }, 400);
        if (!response.ok) return json({ error: response.status === 401 || response.status === 403 ? "WooCommerce rejected the read-only key. Reconnect with valid read permission." : `WooCommerce API returned ${response.status}.` }, 400);
        const products = await response.json();
        if (!Array.isArray(products)) return json({ error: "Unexpected product response from WooCommerce." }, 502);
        if (!products.length) break;
        for (const p of products) {
          if (!p?.id || !p?.name) continue;
          const existing = await admin.from("store_product_links").select("listing_id")
            .eq("connection_id", connectionId).eq("external_product_id", String(p.id)).maybeSingle();
          const listing = {
            seller_id: user.id,
            title: String(p.name).slice(0, 180),
            description: cleanHtml(String(p.short_description || p.description || p.name)),
            category: Array.isArray(p.categories) && p.categories[0]?.name ? String(p.categories[0].name).slice(0,80) : "General",
            price: p.price !== "" && Number.isFinite(Number(p.price)) ? Number(p.price) : null,
            currency: p.price !== "" ? currency : null,
            target_market: market,
            checkout_url: typeof p.permalink === "string" && p.permalink.startsWith("https://") ? p.permalink : null,
            image_url: typeof p.images?.[0]?.src === "string" && p.images[0].src.startsWith("https://") ? p.images[0].src : null,
            status: "draft",
            updated_at: new Date().toISOString(),
          };
          let listingId = existing.data?.listing_id || null;
          if (listingId) {
            const { error } = await admin.from("listings").update(listing)
              .eq("id", listingId).eq("seller_id", user.id);
            if (error) continue;
          } else {
            const { data: created, error } = await admin.from("listings").insert(listing).select("id").single();
            if (error || !created) continue;
            listingId = created.id;
          }
          await admin.from("store_product_links").upsert({
            connection_id: connectionId, user_id: user.id,
            external_product_id: String(p.id), listing_id: listingId,
            external_updated_at: p.date_modified_gmt ? new Date(p.date_modified_gmt + "Z").toISOString() : null,
            last_seen_at: new Date().toISOString(),
          }, { onConflict: "connection_id,external_product_id" });
          imported++;
        }
        if (products.length < 100) break;
        page++;
      }
      await admin.from("store_connections").update({
        last_synced_at: new Date().toISOString(), last_sync_error: null,
        default_currency: currency, target_market: market, status: "connected",
      }).eq("id", connectionId).eq("user_id", user.id);
      return json({ imported, message: `${imported} WooCommerce products synced as VANTORA drafts. Review before publishing.` });
    } catch {
      await admin.from("store_connections").update({ last_sync_error: "Product sync failed. Check store availability and API access." })
        .eq("id", connectionId).eq("user_id", user.id);
      return json({ error: "Could not reach the WooCommerce product API. Check the store URL and try again." }, 502);
    }
  }
  return json({ error: "Unknown action." }, 400);
});
