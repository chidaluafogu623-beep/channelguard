import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import ShareOfferButton from "./share-button";
import CampaignDestinationCTA from "./campaign-destination-cta";

export const revalidate = 60;
const siteUrl = "https://channelguard-next.vercel.app";

async function getOffer(id:string){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return null;
 const sb=getSupabaseBrowserClient();
 const {data,error}=await sb.from("listings").select("id,title,description,category,price,currency,target_market,image_url,checkout_url,fulfilment_details,created_at").eq("id",id).eq("status","published").maybeSingle();
 if(error)throw new Error("Offer could not be loaded.");
 return data;
}
export async function generateMetadata({params}:{params:Promise<{id:string}>}):Promise<Metadata>{
 const {id}=await params;const offer=await getOffer(id);
 if(!offer)return {title:"Offer unavailable | VANTORA",robots:{index:false,follow:false}};
 const description=String(offer.description||"").slice(0,155);
 const url=`${siteUrl}/offer/${offer.id}`;
 return {title:`${offer.title} | VANTORA`,description,alternates:{canonical:url},openGraph:{title:offer.title,description,url,type:"website",siteName:"VANTORA",images:offer.image_url?[{url:offer.image_url,alt:offer.title}]:[]},twitter:{card:"summary",title:offer.title,description}};
}
export default async function OfferPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const offer=await getOffer(id);if(!offer)notFound();
 const checkout=offer.checkout_url?(process.env.NEXT_PUBLIC_SUPABASE_URL?`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/track-checkout?listing_id=${encodeURIComponent(offer.id)}`:offer.checkout_url):null;
 const sb=getSupabaseBrowserClient();
 const {data:campaignDestination}=await sb.from("discovery_sponsored_campaigns")
  .select("campaign_id,objective,destination_url")
  .eq("listing_id",offer.id).in("objective",["whatsapp_enquiries","website_visits"])
  .limit(1).maybeSingle();
 const canonical=`${siteUrl}/offer/${offer.id}`;
 return <main className="publicOfferPage">
  <nav className="nav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><a href="/discover">Explore offers</a><a href="/demand">Buyer demand</a><a className="navCta" href="/auth">Join VANTORA ↗</a></div></nav>
  <article className="publicOfferCard">
   <span className="eyebrow">{offer.category}</span>
   {offer.image_url&&<img className="publicOfferImage" src={offer.image_url} alt={offer.title} referrerPolicy="no-referrer"/>}<h1>{offer.title}</h1>
   <p className="publicOfferMarket">{offer.target_market||"Market not specified"}</p>
   {offer.price!==null&&<strong className="publicOfferPrice">{String(offer.currency||"")} {Number(offer.price).toLocaleString()}</strong>}
   <div className="publicOfferDescription">{offer.description}</div>
   {offer.fulfilment_details&&<section><h2>Delivery and fulfilment</h2><p>{offer.fulfilment_details}</p></section>}
   <div className="publicOfferActions">{campaignDestination?.destination_url&&campaignDestination.objective==="whatsapp_enquiries"?<CampaignDestinationCTA campaignId={campaignDestination.campaign_id} objective="whatsapp_enquiries" destinationUrl={campaignDestination.destination_url}/>:campaignDestination?.destination_url&&campaignDestination.objective==="website_visits"?<CampaignDestinationCTA campaignId={campaignDestination.campaign_id} objective="website_visits" destinationUrl={campaignDestination.destination_url}/>:checkout?<a className="primaryButton" href={checkout} target="_blank" rel="noreferrer">Visit seller checkout ↗</a>:<a className="primaryButton" href="/auth?next=%2Fdashboard">Ask about this offer ↗</a>}<ShareOfferButton url={canonical} title={offer.title}/></div>
   <p className="publicOfferNote">This offer is published by an independent seller. Confirm product details, fulfilment and payment terms directly with the seller before purchasing.</p>
  </article>
  <footer><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><span>Where demand meets business.</span></footer>
 </main>;
}