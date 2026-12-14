"use client";

import { useMemo, useState } from "react";

type Offer = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number | null;
  currency: string | null;
  target_market: string | null;
  checkout_url: string | null;
};

export default function DiscoverClient({ offers, trackingBase }: { offers: Offer[]; trackingBase: string | undefined }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [market, setMarket] = useState("all");
  const [sort, setSort] = useState("newest");

  const categories = useMemo(() => Array.from(new Set(offers.map(x => x.category).filter(Boolean))).sort(), [offers]);
  const markets = useMemo(() => Array.from(new Set(offers.map(x => x.target_market || "Market not specified"))).sort(), [offers]);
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

  return <main className="discoverShell">
    <nav className="nav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><a href="/dashboard">Workspace</a><a className="navCta" href="/auth">Join</a></div></nav>
    <section className="dashIntro"><span className="eyebrow">VANTORA DISCOVERY</span><h1>Discover offers that fit what you need.</h1><p>Search published offers by keyword, category and market. If you can't find what you need, post a buyer request and let relevant businesses respond.</p><a className="primaryButton" href="/auth">Post what you're looking for ↗</a></section>
    <section className="discoverTools" aria-label="Filter offers">
      <label className="discoverSearch">Search offers<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Try a product, service or keyword"/></label>
      <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{categories.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
      <label>Market<select value={market} onChange={e=>setMarket(e.target.value)}><option value="all">All markets</option>{markets.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
      <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest first</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
    </section>
    <div className="discoverCount">{filtered.length} {filtered.length===1?"offer":"offers"} found</div>
    <section className="listingGrid">{filtered.length?filtered.map(item=><article className="listingCard" key={item.id}><span className="eyebrow">{item.category}</span><h2>{item.title}</h2><p>{item.description}</p><small>{item.target_market||"Market not specified"}</small>{item.price!==null&&<strong>{item.currency||""} {item.price.toLocaleString()}</strong>}{item.checkout_url&&<a className="primaryButton" href={trackingBase?trackingBase+"/functions/v1/track-checkout?listing_id="+encodeURIComponent(item.id):item.checkout_url} target="_blank" rel="noreferrer">Visit seller checkout ↗</a>}</article>):<div className="emptyState wide">{offers.length?"No offers match those filters. Try a broader search or post a buyer request.":"No published offers are available yet. Be among the first to publish an offer, or post a request so businesses can respond."}<p><a className="textLink" href="/auth">Post what you need ↗</a></p></div>}</section>
    <footer><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><span>Where demand meets business.</span></footer>
  </main>;
}
