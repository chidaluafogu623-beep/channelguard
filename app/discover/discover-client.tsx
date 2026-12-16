"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { trackCampaignEvent } from "@/lib/campaign-tracking";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Offer = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number | null;
  currency: string | null;
  target_market: string | null;
  checkout_url: string | null;
  image_url?: string | null;
};

export type SponsoredOffer = Omit<Offer, "id"> & { campaign_id:string; listing_id:string; campaign_name:string; objective:string; destination_type:string; destination_url:string|null; audience_language:string|null };

export default function DiscoverClient({ offers, sponsored, trackingBase }: { offers: Offer[]; sponsored: SponsoredOffer[]; trackingBase: string | undefined }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [market, setMarket] = useState("all");
  const [viewerCountry, setViewerCountry] = useState("");
  const [sort, setSort] = useState("newest");
  const recordedImpressions = useRef(new Set<string>());
  const pendingImpressions = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    (async () => {
      const sb = getSupabaseBrowserClient();
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) return;
      const { data } = await sb.from("profiles").select("country_code").eq("id", auth.user.id).maybeSingle();
      if (active) setViewerCountry(String(data?.country_code || "").trim().toUpperCase());
    })();
    return () => { active = false; };
  }, []);

  const countryNames: Record<string,string> = { DE:"Germany", NG:"Nigeria", US:"United States", GB:"United Kingdom", CA:"Canada", AU:"Australia", NZ:"New Zealand", GH:"Ghana", KE:"Kenya", ZA:"South Africa", UG:"Uganda", TZ:"Tanzania", IN:"India", JP:"Japan", CN:"China", SG:"Singapore", AE:"United Arab Emirates", SA:"Saudi Arabia", CH:"Switzerland", SE:"Sweden", NO:"Norway", DK:"Denmark", BR:"Brazil", MX:"Mexico", PH:"Philippines", ID:"Indonesia", EG:"Egypt", PK:"Pakistan", BD:"Bangladesh" };
  const viewerCountryName = countryNames[viewerCountry] || (viewerCountry ? new Intl.DisplayNames(["en"], { type: "region" }).of(viewerCountry) || "" : "");

  const categories = useMemo(() => Array.from(new Set(offers.map(x => x.category).filter(Boolean))).sort(), [offers]);
  const markets = useMemo(() => Array.from(new Set([...offers.map(x => x.target_market || "Market not specified"),...sponsored.map(x=>x.target_market||"Market not specified")])).sort(), [offers,sponsored]);
  const sponsoredFiltered = useMemo(() => {
    const term=search.trim().toLowerCase();
    return sponsored.filter(item => {
      const searchable=[item.title,item.description,item.category,item.target_market||""].join(" ").toLowerCase();
      const campaignMarket=(item.target_market||"Global").trim().toLowerCase();
      const globalMarket=!campaignMarket||campaignMarket==="global"||campaignMarket==="all markets";
      const matchesViewerCountry=viewerCountry && [viewerCountry.toLowerCase(),viewerCountryName.toLowerCase()].includes(campaignMarket);
      const matchesChosenMarket=market!=="all"&&(market.trim().toLowerCase()===campaignMarket||globalMarket);
      const marketEligible=market==="all"?(globalMarket||Boolean(matchesViewerCountry)):matchesChosenMarket;
      return (!term||searchable.includes(term)) && (category==="all"||item.category===category) && marketEligible;
    });
  },[sponsored,search,category,market,viewerCountry,viewerCountryName]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const items = offers.filter(item => {
      const searchable = [item.title, item.description, item.category, item.target_market || ""].join(" ").toLowerCase();
      return (!term || searchable.includes(term))
        && (category === "all" || item.category === category)
        && (market === "all" || (item.target_market || "Market not specified") === market);
    });
    if (sort === "price-low") items.sort((a,b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER));
    if (sort === "price-high") items.sort((a,b) => (b.price ?? -1) - (a.price ?? -1));
    return items;
  }, [offers, search, category, market, sort]);

  useEffect(() => {
    if (!sponsoredFiltered.length || typeof IntersectionObserver === "undefined") return;
    let active = true;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const elements = Array.from(document.querySelectorAll<HTMLElement>("[data-vantora-campaign-id]"));
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        const campaignId = element.dataset.vantoraCampaignId;
        if (!campaignId || recordedImpressions.current.has(campaignId) || pendingImpressions.current.has(campaignId)) continue;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5 && !timers.has(campaignId)) {
          timers.set(campaignId, setTimeout(async () => {
            timers.delete(campaignId);
            if (!active || recordedImpressions.current.has(campaignId) || pendingImpressions.current.has(campaignId)) return;
            pendingImpressions.current.add(campaignId);
            try {
              const recorded = await trackCampaignEvent(campaignId, "impression");
              if (recorded) recordedImpressions.current.add(campaignId);
            } finally {
              pendingImpressions.current.delete(campaignId);
            }
          }, 1000));
        } else if ((!entry.isIntersecting || entry.intersectionRatio < 0.5) && timers.has(campaignId)) {
          clearTimeout(timers.get(campaignId));
          timers.delete(campaignId);
        }
      }
    }, { threshold: [0, 0.5, 1] });
    elements.forEach(element => observer.observe(element));
    return () => {
      active = false;
      observer.disconnect();
      timers.forEach(timer => clearTimeout(timer));
      timers.clear();
    };
  }, [sponsoredFiltered]);

  async function recordSponsoredClick(campaignId:string,eventType:"click"|"whatsapp_click"|"website_visit"="click") {
    await trackCampaignEvent(campaignId,eventType);
  }

  return <main className="discoverShell">
    <nav className="nav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><a href="/dashboard">Workspace</a><a href="/demand">Buyer demand</a><a className="navCta" href="/auth">Join</a></div></nav>
    <section className="dashIntro"><span className="eyebrow">VANTORA DISCOVERY</span><h1>Discover offers that fit what you need.</h1><p>Search published offers by keyword, category and market. If you can't find what you need, post a buyer request and let relevant businesses respond.</p><a className="primaryButton" href="/auth">Post what you're looking for ↗</a></section>
    <section className="discoverTools" aria-label="Filter offers">
      <label className="discoverSearch">Search offers<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Try a product, service or keyword"/></label>
      <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{categories.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
      <label>Market<select value={market} onChange={e=>setMarket(e.target.value)}><option value="all">All markets</option>{markets.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
      <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest first</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
    </section>
    {sponsoredFiltered.length>0&&<section className="sponsoredDiscovery"><div className="sponsoredDiscoveryHead"><div><span className="eyebrow">VANTORA CAMPAIGNS</span><h2>Featured for your discovery</h2><p>Paid placements from approved campaigns. Sponsored offers are labelled clearly.</p></div><span className="sponsoredLabel">SPONSORED</span></div><div className="listingGrid">{sponsoredFiltered.map(item=><article className="listingCard sponsoredListing" key={item.campaign_id} data-vantora-campaign-id={item.campaign_id}><span className="sponsoredTag">Sponsored · {item.category}</span>{item.image_url&&<img className="listingImage" src={item.image_url} alt={item.title} loading="lazy" referrerPolicy="no-referrer"/>}<h2>{item.title}</h2><p>{item.description}</p><small>{item.target_market||"Market not specified"}</small><a className="textLink" href={`/offer/${item.listing_id}`} onClick={()=>{void recordSponsoredClick(item.campaign_id);}}>View offer details ↗</a>{item.price!==null&&<strong>{item.currency||""} {item.price.toLocaleString()}</strong>}{item.objective==="whatsapp_enquiries"&&item.destination_url&&<a className="primaryButton" href={item.destination_url} target="_blank" rel="noreferrer" onClick={()=>{void recordSponsoredClick(item.campaign_id,"whatsapp_click");}}>Enquire on WhatsApp ↗</a>}{item.objective==="website_visits"&&item.destination_url&&<a className="primaryButton" href={item.destination_url} target="_blank" rel="noreferrer" onClick={()=>{void recordSponsoredClick(item.campaign_id,"website_visit");}}>Visit website or store ↗</a>}{item.objective!=="whatsapp_enquiries"&&item.objective!=="website_visits"&&item.checkout_url&&<a className="primaryButton" onClick={()=>{void recordSponsoredClick(item.campaign_id);}} href={trackingBase?trackingBase+"/functions/v1/track-checkout?listing_id="+encodeURIComponent(item.listing_id):item.checkout_url} target="_blank" rel="noreferrer">Visit seller checkout ↗</a>}</article>)}</div></section>}
    <div className="discoverCount">{filtered.length} {filtered.length===1?"offer":"offers"} found</div>
    <section className="listingGrid">{filtered.length?filtered.map(item=><article className="listingCard" key={item.id}><span className="eyebrow">{item.category}</span><h2>{item.title}</h2><p>{item.description}</p><small>{item.target_market||"Market not specified"}</small><a className="textLink" href={`/offer/${item.id}`}>View offer details ↗</a>{item.price!==null&&<strong>{item.currency||""} {item.price.toLocaleString()}</strong>}{item.checkout_url&&<a className="primaryButton" href={trackingBase?trackingBase+"/functions/v1/track-checkout?listing_id="+encodeURIComponent(item.id):item.checkout_url} target="_blank" rel="noreferrer">Visit seller checkout ↗</a>}</article>):<div className="emptyState wide">{offers.length?"No offers match those filters. Try a broader search or post a buyer request.":"No published offers are available yet. Be among the first to publish an offer, or post a request so businesses can respond."}<p><a className="textLink" href="/auth">Post what you need ↗</a></p></div>}</section>
    <footer><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><span>Where demand meets business.</span></footer>
  </main>;
}
