import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import DiscoverClient from "./discover-client";

export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.from("listings")
    .select("id,title,description,category,price,currency,target_market,checkout_url")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Offers could not be loaded right now.");
  const { data: sponsored, error: sponsoredError } = await supabase
    .from("discovery_sponsored_campaigns")
    .select("campaign_id,listing_id,title,description,category,price,currency,target_market,checkout_url,campaign_name,objective")
    .limit(12);
  if (sponsoredError) throw new Error("Sponsored placements could not be loaded right now.");
  return <DiscoverClient offers={data || []} sponsored={sponsored || []} trackingBase={process.env.NEXT_PUBLIC_SUPABASE_URL} />;
}
