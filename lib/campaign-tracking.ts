import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type CampaignEventType = "impression" | "click" | "whatsapp_click" | "website_visit";

export async function trackCampaignEvent(campaignId: string, eventType: CampaignEventType): Promise<boolean> {
  if (typeof window === "undefined") return false;
  let visitorId = "";
  try {
    visitorId = window.localStorage.getItem("vantora_campaign_visitor") || "";
    if (!visitorId) {
      visitorId = window.crypto.randomUUID();
      window.localStorage.setItem("vantora_campaign_visitor", visitorId);
    }
  } catch {
    visitorId = window.crypto.randomUUID();
  }
  try {
    const sb = getSupabaseBrowserClient();
    const { data, error } = await sb.functions.invoke("vantora-campaign-event", {
      body: { campaign_id: campaignId, event_type: eventType, visitor_id: visitorId },
    });
    return !error && data?.recorded === true;
  } catch {
    return false;
  }
}
