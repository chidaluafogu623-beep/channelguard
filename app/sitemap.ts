import type { MetadataRoute } from "next";
import {getSupabaseBrowserClient} from "@/lib/supabase/client";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const base="https://channelguard-next.vercel.app";const sb=getSupabaseBrowserClient();
 const [{data:offers},{data:requests}]=await Promise.all([
  sb.from("listings").select("id,updated_at").eq("status","published").limit(5000),
  sb.from("public_demand_board").select("id,created_at").limit(5000)
 ]);
 return [
  {url:base,lastModified:new Date(),changeFrequency:"daily",priority:1},
  {url:`${base}/discover`,lastModified:new Date(),changeFrequency:"hourly",priority:0.9},
  {url:`${base}/demand`,lastModified:new Date(),changeFrequency:"hourly",priority:0.8},
  ...(offers||[]).map(item=>({url:`${base}/offer/${item.id}`,lastModified:item.updated_at?new Date(item.updated_at):new Date(),changeFrequency:"daily" as const,priority:0.7})),
  ...(requests||[]).map(item=>({url:`${base}/demand`,lastModified:item.created_at?new Date(item.created_at):new Date(),changeFrequency:"daily" as const,priority:0.4}))
 ];
}