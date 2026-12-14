import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export default async function DiscoverPage(){
 const supabase=getSupabaseBrowserClient();
 const trackingBase=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const {data}=await supabase.from("listings").select("id,title,description,category,price,currency,target_market,checkout_url").eq("status","published").order("created_at",{ascending:false}).limit(30);
 return <main className="discoverShell"><nav className="nav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><a href="/dashboard">Workspace</a><a className="navCta" href="/auth">Join</a></div></nav><section className="dashIntro"><span className="eyebrow">VANTORA DISCOVERY</span><h1>Discover offers that fit what you need.</h1><p>Only published offers appear here. Contact and checkout details are shared by the seller.</p></section><section className="listingGrid">{(data||[]).length?(data||[]).map(item=><article className="listingCard" key={item.id}><span className="eyebrow">{item.category}</span><h2>{item.title}</h2><p>{item.description}</p><small>{item.target_market||"Market not specified"}</small>{item.price!==null&&<strong>{item.currency||""} {item.price}</strong>}{item.checkout_url&&<a className="primaryButton" href={trackingBase?`${trackingBase}/functions/v1/track-checkout?listing_id=${item.id}`:item.checkout_url} target="_blank" rel="noreferrer">Visit seller checkout ↗</a>}</article>):<div className="emptyState wide">No published offers yet. No published offers are available yet. Check back as the network grows.</div>}</section></main>;
}
