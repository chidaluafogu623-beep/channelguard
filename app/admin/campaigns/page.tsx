"use client";
import { useEffect,useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Campaign={id:string;campaign_name:string;budget_amount:number;currency:string;target_market:string|null;duration_days:number;created_at:string;listings:{title:string;category:string}|{title:string;category:string}[]|null};
type ReviewEvent={id:string;decision:"approved"|"rejected";note:string;created_at:string;seller_campaigns:{campaign_name:string}|{campaign_name:string}[]|null};

export default function AdminCampaignReviewPage(){
 const [checking,setChecking]=useState(true),[allowed,setAllowed]=useState(false),[items,setItems]=useState<Campaign[]>([]),[events,setEvents]=useState<ReviewEvent[]>([]),[busy,setBusy]=useState<string|null>(null),[message,setMessage]=useState(""),[notes,setNotes]=useState<Record<string,string>>({});
 async function load(){
  const sb=getSupabaseBrowserClient();
  const {data:{user}}=await sb.auth.getUser();
  if(!user){setAllowed(false);setChecking(false);return;}
  const {data:admin,error}=await sb.rpc("is_platform_admin");
  if(error||!admin){setAllowed(false);setChecking(false);return;}
  setAllowed(true);
  const [pending,history]=await Promise.all([
   sb.from("seller_campaigns").select("id,campaign_name,budget_amount,currency,target_market,duration_days,created_at,listings(title,category)").eq("approval_status","pending").order("created_at",{ascending:true}),
   sb.from("campaign_review_events").select("id,decision,note,created_at,seller_campaigns(campaign_name)").order("created_at",{ascending:false}).limit(30)
  ]);
  if(pending.error)setMessage(pending.error.message);else setItems((pending.data||[]) as Campaign[]);
  if(history.error)setMessage(history.error.message);else setEvents((history.data||[]) as ReviewEvent[]);
  setChecking(false);
 }
 useEffect(()=>{void load();},[]);
 async function review(id:string,decision:"approve"|"reject"){
  const note=(notes[id]||"").trim();
  if(decision==="reject"&&note.length<8){setMessage("Add a clear rejection reason of at least 8 characters.");return;}
  setBusy(id);setMessage("");
  try{
   const sb=getSupabaseBrowserClient();
   const {data,error}=await sb.functions.invoke("review-campaign",{body:{campaign_id:id,decision,note}});
   if(error)throw error;
   if(data?.error)throw new Error(data.message||data.error);
   setMessage(decision==="approve"?"Campaign approved. Verified payment is still required before launch.":"Campaign rejected and the reason was recorded.");
   setNotes(prev=>({...prev,[id]:""}));
   await load();
  }catch(e){setMessage(e instanceof Error?e.message:"Review failed.");}
  finally{setBusy(null);}
 }
 return <main className="dashShell">
  <nav className="nav workspaceNav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><a href="/dashboard">Workspace</a></div></nav>
  <section className="dashIntro"><span className="eyebrow">PLATFORM OPERATIONS</span><h1>Campaign review</h1><p>Review campaign offers before paid activation. Every decision is recorded with the administrator and review note.</p></section>
  {checking?<p>Checking access…</p>:!allowed?<p className="emptyState">Access restricted. This page is available only to provisioned VANTORA platform administrators.</p>:<>
   <section className="dashPanel"><h2>Pending campaigns ({items.length})</h2>
    {items.length?items.map(item=>{const listing=Array.isArray(item.listings)?item.listings[0]:item.listings;return <article className="activityItem" key={item.id}>
     <strong>{item.campaign_name}</strong><span>{listing?.title||"Offer"} · {listing?.category||"Category not available"}</span>
     <small>{item.currency} {Number(item.budget_amount).toLocaleString()} budget · {item.target_market||"Market not set"} · {item.duration_days} days</small>
     <label>Review note<textarea value={notes[item.id]||""} onChange={e=>setNotes(prev=>({...prev,[item.id]:e.target.value.slice(0,1000)}))} maxLength={1000} rows={3} placeholder="Record the reason for rejection, or any approval notes."/></label>
     <div className="inlineActions"><button className="primaryButton" disabled={busy===item.id} onClick={()=>void review(item.id,"approve")}>{busy===item.id?"Saving…":"Approve"}</button><button className="miniAction mutedAction" disabled={busy===item.id||!(notes[item.id]||"").trim()} onClick={()=>void review(item.id,"reject")}>Reject with reason</button></div>
    </article>}):<p className="emptyState">No campaigns are waiting for review.</p>}
   </section>
   <section className="dashPanel"><h2>Recent review history</h2>{events.length?events.map(event=>{const campaign=Array.isArray(event.seller_campaigns)?event.seller_campaigns[0]:event.seller_campaigns;return <article className="activityItem" key={event.id}><strong>{campaign?.campaign_name||"Campaign"}</strong><span>{event.decision==="approved"?"Approved":"Rejected"} · {new Date(event.created_at).toLocaleString()}</span>{event.note&&<small>Note: {event.note}</small>}</article>}):<p className="emptyState">No review decisions have been recorded yet.</p>}</section>
  </>}
  {message&&<p className="formMessage" role="status">{message}</p>}
 </main>;
}
