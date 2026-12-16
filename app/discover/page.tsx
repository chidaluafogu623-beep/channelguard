import type { Metadata } from "next";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import DiscoverClient, { type SponsoredOffer } from "./discover-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Discover products and services", description: "Explore published products, services and digital offers from businesses on VANTORA.", alternates: { canonical: "https://channelguard-next.vercel.app/discover" }, openGraph: { title: "Discover offers | VANTORA", description: "Explore published products and services on VANTORA.", url: "https://channelguard-next.vercel.app/discover" } };

export default async function DiscoverPage() {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.from("listings")
    .select("id,title,description,category,price,currency,target_market,image_url,checkout_url")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Offers could not be loaded right now.");
  const { data: sponsored, error: sponsoredError } = await supabase
    .from("discovery_sponsored_campaigns")
    .select("campaign_id,listing_id,title,description,category,price,currency,target_market,checkout_url,campaign_name,objective,image_url,destination_type,destination_url,audience_language")
    .limit(12);
  if (sponsoredError) throw new Error("Sponsored placements could not be loaded right now.");
  return <DiscoverClient offers={data || []} sponsored={(sponsored || []) as unknown as SponsoredOffer[]} trackingBase={process.env.NEXT_PUBLIC_SUPABASE_URL} />;
}
