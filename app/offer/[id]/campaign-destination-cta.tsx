"use client";
import { trackCampaignEvent } from "@/lib/campaign-tracking";

export default function CampaignDestinationCTA({campaignId,objective,destinationUrl}:{campaignId:string;objective:"whatsapp_enquiries"|"website_visits";destinationUrl:string}){
 const eventType=objective==="whatsapp_enquiries"?"whatsapp_click":"website_visit";
 const label=objective==="whatsapp_enquiries"?"Enquire on WhatsApp ↗":"Visit website or store ↗";
 async function track(){await trackCampaignEvent(campaignId,eventType);}
 return <a className="primaryButton" href={destinationUrl} target="_blank" rel="noreferrer" onClick={()=>{void track();}}>{label}</a>;
}
