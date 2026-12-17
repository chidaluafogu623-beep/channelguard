import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Marketplace API is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
  const category = (request.nextUrl.searchParams.get("category") || "").trim().slice(0, 80);
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit") || 12), 1), 30);
  if (q.length < 2 && category.length === 0) {
    return NextResponse.json({ error: "Provide a search term (at least 2 characters) or category.", items: [] }, { status: 400 });
  }
  try {
    let query = supabase().from("listings")
      .select("id,title,description,category,price,currency,target_market,image_url,checkout_url,created_at")
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (q.length >= 2) query = query.or(`title.ilike.%${q.replace(/[%_,]/g, " ")}%,description.ilike.%${q.replace(/[%_,]/g, " ")}%`);
    if (category) query = query.ilike("category", category);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ source: "VANTORA", count: data?.length || 0, items: (data || []).map(item => ({
      id: item.id, title: item.title, description: item.description, category: item.category,
      price: item.price, currency: item.currency, market: item.target_market,
      image_url: item.image_url, url: `https://channelguard-next.vercel.app/offer/${item.id}`,
      checkout_url: item.checkout_url
    })) }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch {
    return NextResponse.json({ error: "VANTORA offers are temporarily unavailable.", items: [] }, { status: 503 });
  }
}
