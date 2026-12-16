"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Listing={id:string;title:string;description:string|null;category:string;status:string;price:number|null;currency:string|null;target_market:string|null;checkout_url:string|null;image_url:string|null;created_at:string};
type Campaign={id:string;campaign_name:string;status:string;payment_status:string;approval_status:string;budget_amount:number;currency:string;created_at:string};
type Connection={id:string;provider:string;status:string;last_synced_at:string|null;last_sync_error:string|null};
type Insight={level:"priority"|"improve"|"good";title:string;detail:string;action:string};

export default function BusinessAssistantClient(){
 const router=useRouter();
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [listings,setListings]=useState<Listing[]>([]);
 const [campaigns,setCampaigns]=useState<Campaign[]>([]);
 const [connections,setConnections]=useState<Connection[]>([]);
 const [question,setQuestion]=useState("");
 const [answer,setAnswer]=useState("");
 const [asking,setAsking]=useState(false);

 useEffect(()=>{void load();},[]);
 async function load(){
  setLoading(true);setError("");
  try{
   const sb=getSupabaseBrowserClient();
   const {data:{user},error:authError}=await sb.auth.getUser();
   if(authError||!user){router.replace("/auth");return;}
   const [l,c,s]=await Promise.all([
    sb.from("listings").select("id,title,description,category,status,price,currency,target_market,checkout_url,image_url,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}).limit(100),
    sb.from("seller_campaigns").select("id,campaign_name,status,payment_status,approval_status,budget_amount,currency,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}).limit(50),
    sb.from("store_connections").select("id,provider,status,last_synced_at,last_sync_error").eq("user_id",user.id).order("created_at",{ascending:false}).limit(20)
   ]);
   if(l.error)throw l.error;if(c.error)throw c.error;if(s.error)throw s.error;
   setListings((l.data||[]) as Listing[]);setCampaigns((c.data||[]) as Campaign[]);setConnections((s.data||[]) as Connection[]);
  }catch(e){setError(e instanceof Error?e.message:"Could not load your business data.");}
  finally{setLoading(false);}
 }

 const insights=useMemo<Insight[]>(()=>{
  const out:Insight[]=[];
  const live=listings.filter(x=>x.status==="published");
  const drafts=listings.filter(x=>x.status==="draft");
  if(!listings.length)out.push({level:"priority",title:"Your catalogue is empty",detail:"There are no offers in your VANTORA catalogue yet, so buyers cannot discover your products here.",action:"Add one clear offer with a complete description, price, market and checkout destination."});
  if(drafts.length)out.push({level:"improve",title:`${drafts.length} draft offer${drafts.length===1?"":"s"} need attention`,detail:"Draft offers are not discoverable by buyers until you review and publish them.",action:"Review each draft for accuracy, then publish only offers that are ready."});
  const missingCheckout=live.filter(x=>!x.checkout_url);
  if(missingCheckout.length)out.push({level:"priority",title:"Published offers missing checkout links",detail:`${missingCheckout.length} published offer${missingCheckout.length===1?"":"s"} have no checkout URL recorded.`,action:"Add a working payment or product page link so interested buyers know where to complete a purchase."});
  const thin=live.filter(x=>(x.description||"").trim().length<100);
  if(thin.length)out.push({level:"improve",title:"Some offer descriptions are too short",detail:`${thin.length} published offer${thin.length===1?"":"s"} have descriptions under 100 characters.`,action:"Explain the buyer, outcome, included items, delivery method and any important limitations."});
  const noImage=live.filter(x=>!x.image_url);
  if(noImage.length)out.push({level:"improve",title:"Add product visuals",detail:`${noImage.length} published offer${noImage.length===1?"":"s"} have no image attached.`,action:"Add a clear, genuine product image or preview where it helps buyers understand the offer."});
  const missingPrice=live.filter(x=>x.price===null||!Number.isFinite(Number(x.price))||Number(x.price)<=0);
  if(missingPrice.length)out.push({level:"priority",title:"Published offers need a valid price",detail:`${missingPrice.length} published offer${missingPrice.length===1?"":"s"} have no valid positive price recorded.`,action:"Confirm the correct price and currency before promoting the offer."});
  const missingMarket=live.filter(x=>!(x.target_market||"").trim());
  if(missingMarket.length)out.push({level:"improve",title:"Set a target market",detail:`${missingMarket.length} published offer${missingMarket.length===1?"":"s"} do not specify a target market.`,action:"Choose the country or audience the offer can realistically serve, including delivery or access limits."});
  const unpaid=campaigns.filter(x=>x.payment_status!=="paid");
  const awaitingApproval=campaigns.filter(x=>x.payment_status==="paid"&&x.approval_status!=="approved");
  const approvedNotRunning=campaigns.filter(x=>x.payment_status==="paid"&&x.approval_status==="approved"&&x.status!=="active");
  if(unpaid.length)out.push({level:"priority",title:"Campaign billing is incomplete",detail:`${unpaid.length} campaign${unpaid.length===1?"":"s"} do not show a paid status, so delivery should not be expected.`,action:"Wait until an approved payment method is available and the campaign payment is confirmed. Do not retry charges while billing is disabled."});
  if(awaitingApproval.length)out.push({level:"improve",title:"Campaigns are awaiting approval",detail:`${awaitingApproval.length} paid campaign${awaitingApproval.length===1?"":"s"} are not yet marked approved.`,action:"Check the campaign review status; payment alone does not mean a campaign is delivering."});
  if(approvedNotRunning.length)out.push({level:"improve",title:"Approved campaigns are not active",detail:`${approvedNotRunning.length} approved campaign${approvedNotRunning.length===1?"":"s"} are not marked active.`,action:"Check the displayed campaign status and delivery eligibility before expecting traffic."});
  const errored=connections.filter(x=>x.status==="error"||x.last_sync_error);
  if(errored.length)out.push({level:"priority",title:"A store connection needs attention",detail:`${errored.length} connected store record${errored.length===1?"":"s"} show a sync error.`,action:"Open Store Connections, review the displayed error and retry only after correcting its cause."});
  if(!out.length)out.push({level:"good",title:"No obvious catalogue setup issues found",detail:"The available data does not show missing checkout links, short descriptions or stalled campaigns.",action:"Keep your catalogue accurate and review buyer demand and match activity regularly."});
  return out;
 },[listings,campaigns,connections]);

 function respond(raw:string){
  const q=raw.toLowerCase();
  const live=listings.filter(x=>x.status==="published").length;
  if(/customer|buyer|traffic|market|promot|sales|acquir/.test(q)){
   const ready= listings.filter(x=>x.status==="published"&&!!x.checkout_url&&!!x.target_market&&x.price!==null&&Number(x.price)>0);
   const missing=listings.filter(x=>x.status==="published"&&(!x.checkout_url||!x.target_market||x.price===null||Number(x.price)<=0));
   return `You currently have ${live} published offer(s), and ${ready.length} have a recorded price, target market and checkout link. ${missing.length?missing.length+" published offer(s) need those basics completed before you promote them. ":""}A practical low-cost sequence is: (1) check the buyer-demand board for requests that genuinely match your offer; (2) improve the offer page and checkout path; (3) contact only relevant prospects through permitted channels; (4) track enquiries and completed orders separately. Do not treat impressions, matches or campaign delivery as guaranteed sales, and avoid spending on ads until the checkout path works.`;
  }
  if(/product|offer|listing|catalog/.test(q)){
   const issues=insights.filter(x=>x.level!=="good");
   return issues.length?`I found ${issues.length} catalogue/business issue(s): ${issues.map(x=>x.title).join("; ")}. Start with the priority items, then improve descriptions and visuals. I have not changed any of your listings.`:`You have ${listings.length} offer(s), including ${live} published. No obvious catalogue setup issue was detected in the fields VANTORA can currently inspect.`;
  }
  if(/campaign|advert/.test(q)){
   const active=campaigns.filter(x=>x.status==="active").length;
   const unpaid=campaigns.filter(x=>x.payment_status!=="paid").length;
   const review=campaigns.filter(x=>x.payment_status==="paid"&&x.approval_status!=="approved").length;
   return `There are ${campaigns.length} campaign record(s), with ${active} marked active. ${unpaid} do not show paid status and ${review} paid campaign(s) are not yet approved. A saved campaign, successful payment or approval alone does not guarantee delivery: confirm the status is active and delivery events are being recorded. Billing may still be disabled for live use.`;
  }
  if(/store|woocommerce|shopify|selar|connect/.test(q)){
   return connections.length?`You have ${connections.length} native store connection record(s). Current providers: ${[...new Set(connections.map(x=>x.provider))].join(", ")}. Only WooCommerce has a completed native connection flow at this stage; imported products remain drafts until you publish them.`:"No native store is connected yet. WooCommerce is the first native integration available; Shopify and Selar are not yet supported as native connections.";
  }
  if(/help|start|what should|recommend|improve|problem|wrong/.test(q)){
   return insights.map((x,i)=>`${i+1}. ${x.title}: ${x.detail} Next: ${x.action}`).join("\n\n");
  }
  return "I can currently review your catalogue, checkout links, campaign states and native store connections. Ask me about offers, products, campaigns, customer acquisition or store connections. This preview uses account data and rule-based checks; full generative AI chat is not enabled yet.";
 }
 function ask(e:React.FormEvent){
  e.preventDefault();if(!question.trim())return;
  setAsking(true);setAnswer(respond(question.trim()));setAsking(false);
 }

 return <main className="dashShell">
  <nav className="nav workspaceNav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="workspaceNavActions"><a className="textLink" href="/dashboard">Back to workspace ↗</a></div></nav>
  <section className="dashIntro"><span className="eyebrow">BUSINESS ASSISTANT</span><h1>Understand what your business needs next.</h1><p>Review your VANTORA offers, campaign status and connected stores. Recommendations are based on the data in your account.</p></section>
  <section className="dashGrid">
   <div className="dashPanel"><div className="panelHeading"><h2>Business health check</h2><button className="secondaryButton" type="button" onClick={()=>void load()} disabled={loading}>Refresh data</button></div>
    {loading?<p className="emptyState">Reviewing your business data…</p>:error?<p className="formMessage" role="alert">{error}</p>:<><div className="statsGrid"><div className="statCard"><strong>{listings.length}</strong><span>Total offers</span></div><div className="statCard"><strong>{listings.filter(x=>x.status==="published").length}</strong><span>Published</span></div><div className="statCard"><strong>{campaigns.filter(x=>x.status==="active").length}</strong><span>Active campaigns</span></div><div className="statCard"><strong>{connections.filter(x=>x.status==="connected").length}</strong><span>Connected stores</span></div></div>
     <div className="assistantInsights">{insights.map((x,i)=><article className="activityItem" key={i}><span className={x.level==="priority"?"eyebrow warningText":x.level==="good"?"eyebrow successText":"eyebrow"}>{x.level==="priority"?"PRIORITY":x.level==="good"?"HEALTHY":"IMPROVEMENT"}</span><strong>{x.title}</strong><p>{x.detail}</p><small>Suggested next step: {x.action}</small></article>)}</div>
    </>}
   </div>
   <div className="dashPanel"><h2>Ask about your business</h2><p className="finePrint">This first release answers common business questions using your account data. It does not make changes to your store or campaigns.</p>
    <div className="assistantPrompts"><button type="button" className="secondaryButton" onClick={()=>setQuestion("What should I improve first?")}>What should I improve first?</button><button type="button" className="secondaryButton" onClick={()=>setQuestion("How can I get more customers?")}>How can I get more customers?</button><button type="button" className="secondaryButton" onClick={()=>setQuestion("Are my campaigns running?")}>Are my campaigns running?</button></div>
    <form className="stackForm" onSubmit={ask}><label htmlFor="assistant-question">Your question</label><textarea id="assistant-question" rows={3} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about your offers, marketing or campaigns…"/><button className="primaryButton" disabled={asking||!question.trim()}>Ask VANTORA assistant</button></form>
    {answer&&<article className="assistantAnswer"><strong>VANTORA assistant</strong><p style={{whiteSpace:"pre-wrap"}}>{answer}</p></article>}
   </div>
  </section>
  <p className="finePrint">Assistant preview: checks are rule-based, not a generative AI model. It never edits your data automatically. Live AI chat and permission-based actions are the next implementation layer.</p>
 </main>;
}
