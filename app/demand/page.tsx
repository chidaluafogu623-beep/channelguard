import type { Metadata } from "next";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import DemandBoardClient, { type PublicDemand } from "./demand-client";
export const revalidate=60;
export const metadata:Metadata={title:"Buyer demand | VANTORA",description:"Explore opt-in buyer requests and connect your published offer with people actively looking for products and services.",alternates:{canonical:"https://channelguard-next.vercel.app/demand"},openGraph:{title:"Public buyer demand | VANTORA",description:"Explore buyer requests shared publicly on VANTORA.",url:"https://channelguard-next.vercel.app/demand",siteName:"VANTORA"}};
export default async function DemandPage(){
 const sb=getSupabaseBrowserClient();
 const {data,error}=await sb.from("public_demand_board").select("id,title,category,market,budget_min,budget_max,currency,urgency,created_at").order("created_at",{ascending:false}).limit(100);
 if(error)throw new Error("Public buyer demand could not be loaded.");
 return <DemandBoardClient requests={(data||[]) as PublicDemand[]}/>;
}
