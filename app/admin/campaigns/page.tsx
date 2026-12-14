"use client";
import Link from "next/link";
import { useEffect,useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
type Campaign={id:string;campaign_name:string;budget_amount:number;currency:string;target_market:string|null;duration_days:number;created_at:string;listings:{title:string;category:string}[]|null};
export default function AdminCampaignReviewPage(){
 const [checking,setChecking]=useState(true),[allowed,setAllowed]=useState(false),[items,setItems]=useState<Campaign[]>([]),[busy,setBusy]=useState<string|null>(null),[message,setMessage]=useState("");
 async function load(){
  const sb=getSupabaseBrowserClient();
  const {data:{user}}=await sb.auth.getUser();
  if(!user){setAllowed(false);setChecking(false);return;}
  const {data:admin,error}=await sb.rpc("is_platform_admin");
  if(error||!admin){setAllowed(false);setChecking(false);return;}
  setAllowed(true);
  const {data,error:loadError}=await sb.from("seller_campaigns").select("id,campaign_name,budget_amount,currency,target_market,duration_days,created_at,listings(title,category)").eq("approval_status","pending").order("created_at",{ascending:true});
  if(loadError)setMessage(loadError.message);else setItems((data||[]) as Campaign[]);
  setChecking(false);
 }
 useEffect(()=>{void load();},[]);
 async function review(id:string,decision:"approve"|"reject"){
  setBusy(id);setMessage("");
  try{const sb=getSupabaseBrowserClient();const {error}=await sb.functions.invoke("review-campaign",{body:{campaign_id:id,decision}});if(error)throw error;setMessage(decision==="approve"?"Campaign approved. Payment is still required before launch.":"Campaign rejected.");await load();}
  catch(e){setMessage(e instanceof Error?e.message:"Review failed.");}
  finally{setBusy(null);}
 }
 return <main className="dashShell"><nav className="nav workspaceNav"><Link className="brand" href="/">VANTORA<span className="brandMark">✦</span></Link><div className="navLinks"><a href="/dashboard">Workspace</a></div></nav><section className="dashIntro"><span className="eyebrow">PLATFORM OPERATIONS</span><h1>Campaign review</h1><p>Review campaign offers before paid activation.</p></section>{checking?<p>Checking access…</p>:!allowed?<p className="emptyState">Access restricted. This page is available only to provisioned VANTORA platform administrators.</p>:<section className="dashPanel"><h2>Pending campaigns ({items.length})</h2>{items.length?items.map(item=>{const listing=item.listings?.[0];return <article className="activityItem" key={item.id}><strong>{item.campaign_name}</strong><span>{listing?.title||"Offer"} · {listing?.category||"Category not available"}</span><small>{item.currency} {Number(item.budget_amount).toLocaleString()} budget · {item.target_market||"Market not set"} · {item.duration_days} days</small><div className="inlineActions"><button className="primaryButton" disabled={busy===item.id} onClick={()=>void review(item.id,"approve")}>Approve</button><button className="miniAction mutedAction" disabled={busy===item.id} onClick={()=>void review(item.id,"reject")}>Reject</button></div></article>}):<p className="emptyState">No campaigns are waiting for review.</p>}</section>}{message&&<p className="formMessage">{message}</p>}</main>;
}