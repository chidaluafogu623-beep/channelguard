"use client";
import {useEffect,useState} from "react";
import {getSupabaseBrowserClient} from "@/lib/supabase/client";
export type PublicDemand={id:string;title:string;category:string;market:string|null;budget_min:number|null;budget_max:number|null;currency:string|null;urgency:string;created_at:string};
type Listing={id:string;title:string;category:string;target_market:string|null};
export default function DemandBoardClient({requests}:{requests:PublicDemand[]}){
 const [userId,setUserId]=useState("");const [listings,setListings]=useState<Listing[]>([]);const [selectedListing,setSelectedListing]=useState("");const [busy,setBusy]=useState("");const [message,setMessage]=useState("");const [connected,setConnected]=useState<string[]>([]);
 useEffect(()=>{let active=true;async function load(){const sb=getSupabaseBrowserClient();const {data}=await sb.auth.getUser();if(!active||!data.user)return;setUserId(data.user.id);const {data:offers}=await sb.from("listings").select("id,title,category,target_market").eq("seller_id",data.user.id).eq("status","published").order("created_at",{ascending:false});if(!active)return;setListings((offers||[]) as Listing[]);setSelectedListing(offers?.[0]?.id||"");}void load();return()=>{active=false;};},[]);
 async function respond(request:PublicDemand){
  if(!userId){window.location.href="/auth?next=%2Fdemand";return;}
  if(!selectedListing){setMessage("Publish an offer before responding to buyer requests.");return;}
  setBusy(request.id);setMessage("");
  try{
   const sb=getSupabaseBrowserClient();
   // Check for an existing introduction first. The matching RPC intentionally
   // omits already-introduced pairs, so checking it afterwards would mislabel
   // a duplicate as a category/market/budget mismatch.
   const {data:existingMatch,error:existingMatchError}=await sb
    .from("matches")
    .select("id,status")
    .eq("buyer_request_id",request.id)
    .eq("listing_id",selectedListing)
    .eq("seller_id",userId)
    .neq("status","dismissed")
    .maybeSingle();
   if(existingMatchError)throw existingMatchError;
   if(existingMatch){
    setConnected(old=>old.includes(request.id)?old:[...old,request.id]);
    setMessage("You have already introduced this offer to this buyer request. The existing introduction is still available in the buyer's VANTORA workspace.");
    return;
   }
   const {data,error}=await sb.rpc("find_buyer_demand_matches",{p_listing_id:selectedListing});
   if(error)throw error;
   const match=(data||[]).find((item:{buyer_request_id:string})=>item.buyer_request_id===request.id) as {buyer_id:string;match_reason:string}|undefined;
   if(!match){setMessage("That request does not currently match the selected offer's category, market and budget. Try a more relevant offer.");return;}
   const {error:insertError}=await sb.from("matches").insert({buyer_request_id:request.id,listing_id:selectedListing,buyer_id:match.buyer_id,seller_id:userId,match_reason:match.match_reason});
   if(insertError){if(insertError.code==="23505"){setConnected(old=>[...old,request.id]);setMessage("You have already introduced an offer to this request.");return;}throw insertError;}
   setConnected(old=>[...old,request.id]);setMessage("Your offer has been introduced. The buyer can review it in their VANTORA workspace.");
  }catch(error){setMessage(error instanceof Error?error.message:"Could not respond to this request.");}
  finally{setBusy("");}
 }
 const money=(amount:number|null,currency:string|null)=>amount===null?"Not specified":`${currency||""} ${Number(amount).toLocaleString()}`;
 return <main className="demandBoardPage">
  <nav className="nav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><a href="/discover">Explore offers</a><a href="/dashboard">Workspace</a><a className="navCta" href="/auth">Join VANTORA ↗</a></div></nav>
  <header className="demandBoardHero"><span className="eyebrow">PUBLIC BUYER DEMAND</span><h1>See what people<br/><span>are looking for.</span></h1><p>These buyers chose to share a limited version of their request publicly. Their identity and full request details stay private until a connection is made.</p><a className="secondaryButton" href="/auth?next=%2Fdashboard">Post what you need ↗</a></header>
  {userId&&listings.length>0&&<section className="demandRespondBar"><label>Respond using your published offer<select value={selectedListing} onChange={e=>setSelectedListing(e.target.value)}>{listings.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}</select></label></section>}
  {userId&&listings.length===0&&<p className="emptyState demandEmpty">You need a published offer before you can respond. <a href="/dashboard">Publish an offer in your workspace ↗</a></p>}
  <section className="publicDemandGrid">{requests.length?requests.map(request=><article className="publicDemandCard" key={request.id}><span className="eyebrow">{request.category}</span><h2>{request.title}</h2><p>{request.market||"Market flexible"} · {request.urgency.replaceAll("_"," ")}</p><dl><div><dt>Budget from</dt><dd>{money(request.budget_min,request.currency)}</dd></div><div><dt>Budget up to</dt><dd>{money(request.budget_max,request.currency)}</dd></div></dl><small>Shared {new Date(request.created_at).toLocaleDateString()}</small>{connected.includes(request.id)?<span className="demandConnected">Introduction sent</span>:<button className="primaryButton" type="button" disabled={busy===request.id||!!busy} onClick={()=>void respond(request)}>{busy===request.id?"Checking fit…":userId?"Introduce my offer":"Sign in to respond"}</button>}</article>):<div className="emptyState wide">No public buyer requests yet. Buyers can choose to share a limited version of their request when they post it. <a href="/auth">Join VANTORA ↗</a></div>}</section>
  {message&&<p className="formMessage demandBoardMessage" role="status">{message}</p>}
  <footer><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><span>Where demand meets business.</span></footer>
 </main>;
}