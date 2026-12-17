import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const VERSION = "2025-03-26";
const ORIGIN = "https://channelguard-next.vercel.app";

function jsonRpc(id: unknown, result: unknown, status = 200) {
  return NextResponse.json({ jsonrpc: "2.0", id, result }, { status, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, mcp-protocol-version", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } });
}
function errorRpc(id: unknown, code: number, message: string) {
  return NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } }, { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, mcp-protocol-version", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } });
}
function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Marketplace API is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
const tools = [
  { name: "find_vantora_offers", description: "Search VANTORA's currently published public products and services. Returns only public listing fields and links.", inputSchema: { type: "object", properties: { search: { type: "string", description: "Product, service, keyword or category to search for." }, category: { type: "string", description: "Optional exact category filter." }, limit: { type: "integer", minimum: 1, maximum: 10, default: 5 } }, required: ["search"], additionalProperties: false } },
  { name: "join_vantora", description: "Get the official VANTORA registration link for a business owner who wants to create a seller account.", inputSchema: { type: "object", properties: {}, additionalProperties: false } }
];

export async function OPTIONS() {
  return new NextResponse(null, { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, mcp-protocol-version", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } });
}
export async function GET() {
  return NextResponse.json({ name: "vantora-marketplace", version: "1.0.0", protocol: "MCP", endpoint: `${ORIGIN}/api/mcp`, capabilities: ["tools/list", "tools/call"], note: "Public, read-only discovery and registration-link tools." });
}
export async function POST(request: NextRequest) {
  let body: any;
  try { body = await request.json(); } catch { return errorRpc(null, -32700, "Invalid JSON."); }
  const id = body?.id ?? null;
  if (body?.jsonrpc !== "2.0" || typeof body?.method !== "string") return errorRpc(id, -32600, "Invalid JSON-RPC request.");
  if (body.method === "initialize") return jsonRpc(id, { protocolVersion: VERSION, capabilities: { tools: {} }, serverInfo: { name: "vantora-marketplace", version: "1.0.0" } });
  if (body.method === "notifications/initialized" || body.method === "notifications/cancelled") return new NextResponse(null, { status: 202 });
  if (body.method === "ping") return jsonRpc(id, {});
  if (body.method === "tools/list") return jsonRpc(id, { tools });
  if (body.method !== "tools/call") return errorRpc(id, -32601, "Method not found.");
  const name = body.params?.name;
  const args = body.params?.arguments || {};
  if (name === "join_vantora") return jsonRpc(id, { content: [{ type: "text", text: `Create a VANTORA account here: ${ORIGIN}/auth?role=seller. VANTORA is an early-stage marketplace; campaign delivery and paid billing are not currently active.` }], structuredContent: { registration_url: `${ORIGIN}/auth?role=seller` } });
  if (name !== "find_vantora_offers") return errorRpc(id, -32602, "Unknown tool.");
  const search = typeof args.search === "string" ? args.search.trim().slice(0, 100) : "";
  const category = typeof args.category === "string" ? args.category.trim().slice(0, 80) : "";
  const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 10);
  if (search.length < 2) return errorRpc(id, -32602, "Search must contain at least 2 characters.");
  try {
    let query = supabase().from("listings").select("id,title,description,category,price,currency,target_market").eq("status", "published").or(`title.ilike.%${search.replace(/[%_,]/g, " ")}%,description.ilike.%${search.replace(/[%_,]/g, " ")}%`).order("created_at", { ascending: false }).limit(limit);
    if (category) query = query.ilike("category", category);
    const { data, error } = await query;
    if (error) throw error;
    const items = (data || []).map(item => ({ ...item, url: `${ORIGIN}/offer/${item.id}` }));
    const text = items.length ? items.map(item => `${item.title} — ${item.category}; ${item.market || item.target_market || "Market not specified"}; ${item.price == null ? "Price not listed" : `${item.currency || ""} ${item.price}`}; ${item.url}`).join("\n") : "No matching published offers were found. Business owners can register at " + ORIGIN + "/auth?role=seller";
    return jsonRpc(id, { content: [{ type: "text", text }], structuredContent: { count: items.length, items } });
  } catch {
    return errorRpc(id, -32000, "VANTORA search is temporarily unavailable.");
  }
}
