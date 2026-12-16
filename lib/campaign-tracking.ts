export type CampaignEventType = "impression" | "click" | "whatsapp_click" | "website_visit";

export async function trackCampaignEvent(campaignId: string, eventType: CampaignEventType): Promise<boolean> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base || typeof window === "undefined") return false;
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
    const response = await fetch(`${base}/functions/v1/vantora-campaign-event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaign_id: campaignId, event_type: eventType, visitor_id: visitorId }),
      keepalive: true,
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.recorded === true;
  } catch {
    return false;
  }
}
