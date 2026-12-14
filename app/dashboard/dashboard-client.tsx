"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Listing={id:string;title:string;category:string;status:string;price:number|null;currency:string|null;created_at:string};
type Request={id:string;title:string;category:string;status:string;market:string|null;created_at:string};
type MatchOffer={listing_id:string;seller_id:string;title:string;description:string;category:string;price:number|null;currency:string|null;target_market:string|null;checkout_url:string|null;match_reason:string};
type SellerMatch={id:string;buyer_request_id:string;listing_id:string;buyer_id:string;status:string;created_at:string};
type SaleReport={id:string;match_id:string;listing_id:string;seller_id:string;buyer_id:string;order_value:number;currency:string;status:string;seller_note:string|null;created_at:string};

export default function DashboardClient(){
 const router=useRouter();
 const [userId,setUserId]=useState("");
 const [email,setEmail]=useState("");
 const [listings,setListings]=useState<Listing[]>([]);
 const [clickCounts,setClickCounts]=useState<Record<string,number>>({});
 const [requests,setRequests]=useState<Request[]>([]);
 const [sellerMatches,setSellerMatches]=useState<SellerMatch[]>([]);
 const [saleReports,setSaleReports]=useState<SaleReport[]>([]);
 const [saleFormMatch,setSaleFormMatch]=useState<string|null>(null);
 const [saleAmount,setSaleAmount]=useState("");
 const [saleCurrency,setSaleCurrency]=useState("NGN");
 const [saleNote,setSaleNote]=useState("");
 const [matchResults,setMatchResults]=useState<Record<string,MatchOffer[]>>({});
 const [matching,setMatching]=useState<string|null>(null);
 const [tab,setTab]=useState<"listing"|"request">("listing");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const [title,setTitle]=useState("");
 const [description,setDescription]=useState("");
 const [category,setCategory]=useState("General");
 const [price,setPrice]=useState("");
 const [currency,setCurrency]=useState("NGN");
 const [checkout,setCheckout]=useState("");
 const [market,setMarket]=useState("Nigeria");
 const [budget,setBudget]=useState("");

 async function load(){
  const sb=getSupabaseBrowserClient();
  const {data:{user}}=await sb.auth.getUser();
  if(!user){router.replace("/auth");return;}
  setUserId(user.id);setEmail(user.email||"");
  const [l,r,m,sellerSales,buyerSales]=await Promise.all([
   sb.from("listings").select("id,title,category,status,price,currency,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}),
   sb.from("buyer_requests").select("id,title,category,status,market,created_at").eq("buyer_id",user.id).order("created_at",{ascending:false}),
   sb.from("matches").select("id,buyer_request_id,listing_id,buyer_id,status,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}),
   sb.from("sale_reports").select("id,match_id,listing_id,seller_id,buyer_id,order_value,currency,status,seller_note,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}),
   sb.from("sale_reports").select("id,match_id,listing_id,seller_id,buyer_id,order_value,currency,status,seller_note,created_at").eq("buyer_id",user.id).order("created_at",{ascending:false})
  ]);
  if(l.error)throw l.error;if(r.error)throw r.error;if(m.error)throw m.error;if(sellerSales.error)throw sellerSales.error;if(buyerSales.error)throw buyerSales.error;
  setListings((l.data||[]) as Listing[]);setRequests((r.data||[]) as Request[]);setSellerMatches((m.data||[]) as SellerMatch[]);
  const {data:counts,error:countsError}=await sb.from("seller_checkout_click_counts").select("listing_id,checkout_clicks_30d");if(countsError)throw countsError;setClickCounts(Object.fromEntries((counts||[]).map(item=>[item.listing_id,Number(item.checkout_clicks_30d||0)])));
  const sales=[...(sellerSales.data||[]),...(buyerSales.data||[])];setSaleReports(Array.from(new Map(sales.map(s=>[s.id,s])).values()) as SaleReport[]);
 }
 useEffect(()=>{load().catch(e=>setMessage(e.message));},[]);

 async function create(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setMessage("");
  try{
   const sb=getSupabaseBrowserClient();
   if(tab==="listing"){
    const {error}=await sb.from("listings").insert({seller_id:userId,title,description,category,price:price?Number(price):null,currency:price?currency:null,checkout_url:checkout||null,target_market:market,status:"draft"});
    if(error)throw error;setMessage("Offer saved as a draft. Publish it when ready.");
   }else{
    const {error}=await sb.from("buyer_requests").insert({buyer_id:userId,title,details:description,category,budget_max:budget?Number(budget):null,currency:budget?currency:null,market,urgency:"flexible",status:"open"});
    if(error)throw error;setMessage("Buyer request submitted. You can now search published offers for a possible match.");
   }
   setTitle("");setDescription("");setPrice("");setBudget("");setCheckout("");await load();
  }catch(e){setMessage(e instanceof Error?e.message:"Could not save this yet.");}
  finally{setBusy(false);}
 }
 async function setListingStatus(id:string,status:"published"|"paused"){
  const sb=getSupabaseBrowserClient();const {error}=await sb.from("listings").update({status}).eq("id",id).eq("seller_id",userId);
  if(error){setMessage(error.message);return;}setMessage(status==="published"?"Offer published to discovery.":"Offer paused.");await load();
 }
 async function closeRequest(id:string){
  const sb=getSupabaseBrowserClient();const {error}=await sb.from("buyer_requests").update({status:"closed"}).eq("id",id).eq("buyer_id",userId);
  if(error){setMessage(error.message);return;}setMessage("Buyer request closed.");await load();
 }
 async function findMatches(requestId:string){
  setMatching(requestId);setMessage("");
  try{const sb=getSupabaseBrowserClient();const {data,error}=await sb.rpc("find_listing_matches",{p_request_id:requestId});if(error)throw error;setMatchResults(prev=>({...prev,[requestId]:(data||[]) as MatchOffer[]}));if(!data?.length)setMessage("No published offers match this request yet. You can check again later.");}
  catch(e){setMessage(e instanceof Error?e.message:"Could not search for matches.");}
  finally{setMatching(null);}
 }
 async function connectToSeller(requestId:string,offer:MatchOffer){
  setMessage("");const sb=getSupabaseBrowserClient();
  const {error}=await sb.from("matches").insert({buyer_request_id:requestId,listing_id:offer.listing_id,buyer_id:userId,seller_id:offer.seller_id,match_reason:offer.match_reason});
  if(error){setMessage(error.code==="23505"?"You've already connected with this seller for this request.":error.message);return;}
  setMessage("Connection request sent. The seller can now see the request details in their workspace.");await load();
 }
 async function updateMatchStatus(id:string,status:"viewed"|"contacted"|"dismissed"){
  const sb=getSupabaseBrowserClient();const {error}=await sb.from("matches").update({status}).eq("id",id).eq("seller_id",userId);
  if(error){setMessage(error.message);return;}setMessage("Connection status updated.");await load();
 }
 async function reportSale(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(!saleFormMatch)return;const match=sellerMatches.find(x=>x.id===saleFormMatch);if(!match)return;
  const amount=Number(saleAmount);if(!Number.isFinite(amount)||amount<0){setMessage("Enter a valid order amount.");return;}
  const sb=getSupabaseBrowserClient();const {error}=await sb.from("sale_reports").insert({match_id:match.id,listing_id:match.listing_id,seller_id:userId,buyer_id:match.buyer_id,order_value:amount,currency:saleCurrency,seller_note:saleNote||null,status:"seller_reported"});
  if(error){setMessage(error.message);return;}setMessage("Sale report submitted. It will only be buyer-confirmed after the buyer reviews it.");setSaleFormMatch(null);setSaleAmount("");setSaleNote("");await load();
 }
 async function reviewSale(id:string,status:"buyer_confirmed"|"disputed"){
  const sb=getSupabaseBrowserClient();const {error}=await sb.from("sale_reports").update({status}).eq("id",id).eq("buyer_id",userId);
  if(error){setMessage(error.message);return;}setMessage(status==="buyer_confirmed"?"You confirmed this sale report.":"You disputed this sale report.");await load();
 }
 async function signOut(){const sb=getSupabaseBrowserClient();await sb.auth.signOut();router.push("/");router.refresh();}

 return <main className="dashShell">
  <nav className="nav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><span className="userEmail">{email}</span><button className="textButton" onClick={signOut}>Sign out</button></div></nav>
  <section className="dashIntro"><span className="eyebrow">YOUR WORKSPACE</span><h1>Make meaningful connections.</h1><p>Publish an offer, describe what you need, and explore relevant buyer-seller connections.</p></section>
  <section className="dashGrid">
   <div className="dashPanel">
    <div className="tabRow"><button className={tab==="listing"?"activeTab":""} onClick={()=>setTab("listing")}>Add a business offer</button><button className={tab==="request"?"activeTab":""} onClick={()=>setTab("request")}>Post what I need</button></div>
    <form className="stackForm" onSubmit={create}>
     <label>{tab==="listing"?"Product or service title":"What are you looking for?"}<input value={title} onChange={e=>setTitle(e.target.value)} required minLength={3} maxLength={140}/></label>
     <label>Details<textarea value={description} onChange={e=>setDescription(e.target.value)} required minLength={10} maxLength={5000} rows={4}/></label>
     <label>Category<input value={category} onChange={e=>setCategory(e.target.value)} required/></label>
     <label>Market / location<input value={market} onChange={e=>setMarket(e.target.value)}/></label>
     {tab==="listing"?<><label>Price (optional)<input type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label>{price&&<label>Currency<input value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase().slice(0,3))} maxLength={3}/></label>}<label>Existing checkout or store link (optional)<input type="url" placeholder="https://" value={checkout} onChange={e=>setCheckout(e.target.value)}/></label></>:<label>Maximum budget (optional)<input type="number" min="0" step="0.01" value={budget} onChange={e=>setBudget(e.target.value)}/></label>}
     <button className="primaryButton" disabled={busy}>{busy?"Saving…":tab==="listing"?"Save offer as draft":"Submit buyer request"}</button>
    </form>
    {message&&<p className="formMessage" role="status">{message}</p>}
   </div>
   <div className="dashPanel">
    <h2>Your activity</h2><h3>Business offers ({listings.length})</h3>
    {listings.length?listings.map(x=><article className="activityItem" key={x.id}><strong>{x.title}</strong><span>{x.category} · {x.status}</span><small>Checkout clicks in last 30 days: {clickCounts[x.id]??0}</small>{x.status==="draft"||x.status==="paused"?<button className="miniAction" onClick={()=>setListingStatus(x.id,"published")}>Publish offer</button>:x.status==="published"?<button className="miniAction" onClick={()=>setListingStatus(x.id,"paused")}>Pause offer</button>:null}</article>):<p className="emptyState">No offers yet.</p>}
    <h3 className="activityHeading">Buyer requests ({requests.length})</h3>
    {requests.length?requests.map(x=><article className="activityItem" key={x.id}><strong>{x.title}</strong><span>{x.category} · {x.status}</span>{x.status!=="closed"&&<><button className="miniAction" disabled={matching===x.id} onClick={()=>findMatches(x.id)}>{matching===x.id?"Searching…":"Find matching offers"}</button><button className="miniAction mutedAction" onClick={()=>closeRequest(x.id)}>Close request</button></>}{matchResults[x.id]?.map(offer=><div className="matchCard" key={offer.listing_id}><strong>{offer.title}</strong><span>{offer.category} · {offer.target_market||"Market not specified"}</span><p>{offer.description}</p>{offer.price!==null&&<b>{offer.currency||""} {offer.price}</b>}<small>{offer.match_reason}</small><button className="miniAction" onClick={()=>connectToSeller(x.id,offer)}>Connect with seller</button></div>)}</article>):<p className="emptyState">No requests yet.</p>}
    <h3 className="activityHeading">Buyer connections ({sellerMatches.length})</h3>
    {sellerMatches.length?sellerMatches.map(match=><article className="activityItem" key={match.id}><strong>Buyer request received</strong><span>Connection status: {match.status}</span>{match.status==="suggested"&&<button className="miniAction" onClick={()=>updateMatchStatus(match.id,"viewed")}>Mark as viewed</button>}{match.status!=="contacted"&&match.status!=="dismissed"&&<button className="miniAction" onClick={()=>updateMatchStatus(match.id,"contacted")}>Mark as contacted</button>}{match.status!=="dismissed"&&<button className="miniAction mutedAction" onClick={()=>updateMatchStatus(match.id,"dismissed")}>Dismiss</button>}{!saleReports.some(s=>s.match_id===match.id)&&<button className="miniAction" onClick={()=>setSaleFormMatch(saleFormMatch===match.id?null:match.id)}>Report a completed order</button>}{saleFormMatch===match.id&&<form className="saleForm" onSubmit={reportSale}><label>Order amount<input type="number" min="0" step="0.01" value={saleAmount} onChange={e=>setSaleAmount(e.target.value)} required/></label><label>Currency<input maxLength={3} value={saleCurrency} onChange={e=>setSaleCurrency(e.target.value.toUpperCase().slice(0,3))} required/></label><label>Optional note<input value={saleNote} onChange={e=>setSaleNote(e.target.value)} maxLength={500}/></label><button className="miniAction" type="submit">Submit sale report</button></form>}</article>):<p className="emptyState">No buyer connections yet.</p>}
    <h3 className="activityHeading">Sale reports ({saleReports.length})</h3>
    {saleReports.length?saleReports.map(sale=><article className="activityItem" key={sale.id}><strong>{sale.currency} {Number(sale.order_value).toLocaleString()}</strong><span>Status: {sale.status.replace("_"," ")}</span>{sale.seller_note&&<small>{sale.seller_note}</small>}{sale.buyer_id===userId&&sale.status==="seller_reported"&&<div className="inlineActions"><button className="miniAction" onClick={()=>reviewSale(sale.id,"buyer_confirmed")}>Confirm sale</button><button className="miniAction mutedAction" onClick={()=>reviewSale(sale.id,"disputed")}>Dispute</button></div>}</article>):<p className="emptyState">No sale reports yet.</p>}
   </div>
  </section>
  <p className="pilotNote">Founder testing mode: no payments or commissions are processed here. Public seller customer-acquisition campaigns will require a paid campaign purchase or active subscription; billing is not enabled yet. Matching currently uses category, target market and maximum budget. Buyer confirmation is not independent payment verification.</p>
 </main>;
}
