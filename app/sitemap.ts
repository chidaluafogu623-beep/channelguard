import type { MetadataRoute } from "next";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const base = "https://channelguard-next.vercel.app";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sb = getSupabaseBrowserClient();
  const { data: offers } = await sb.from("listings").select("id,updated_at").eq("status", "published").order("updated_at", { ascending: false }).limit(5000);
  const now = new Date();
  return [
    { url: base, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${base}/discover`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/demand`, lastModified: now, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}/request`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${base}/pricing`, lastModified: now, changeFrequency: "weekly", priority: 0.5 },
    { url: `${base}/campaigns`, lastModified: now, changeFrequency: "weekly", priority: 0.5 },
    ...(offers || []).map(item => ({
      url: `${base}/offer/${item.id}`,
      lastModified: item.updated_at ? new Date(item.updated_at) : now,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
  ];
}
