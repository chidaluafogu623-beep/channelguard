"use client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function CampaignDestinationCTA({campaignId,objective,destinationUrl}:{campaignId:string;objective:"whatsapp_enquiries"|"website_visits";destinationUrl:string}){
 const eventType=objective==="whatsapp_enquiries"?"whatsapp_click":"website_visit";
 const label=objective==="whatsapp_enquiries"?"Enquire on WhatsApp ↗":"Visit website or store ↗";
 async function track(){const sb=getSupabaseBrowserClient();const {data}=await sb.auth.getUser();if(data.user)await sb.rpc("record_campaign_event",{p_campaign_id:campaignId,p_event_type:eventType});}
 return <a className="primaryButton" href={destinationUrl} target="_blank" rel="noreferrer" onClick={()=>{void track();}}>{label}</a>;
}
