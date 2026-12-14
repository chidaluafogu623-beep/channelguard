"use client";
import { useEffect,useMemo,useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Listing={id:string;title:string;status:string;currency:string|null};
type Campaign={id:string;campaign_name:string;listing_id:string;objective:string;target_market:string|null;budget_amount:number;currency:string;duration_days:number;status:string;payment_status:string;created_at:string};
type Subscription={plan_code:string;status:string;current_period_end:string|null;cancel_at_period_end:boolean};\ntype CampaignCounts={campaign_id:string;impressions:number;clicks:number;qualified_leads:number;buyer_confirmed_purchases:number};
export default function CampaignWorkspace({userId,listings,campaigns,subscriptions,onRefresh}:{userId:string;listings:Listing[];campaigns:Campaign[];subscriptions:Subscription[];onRefresh:()=>Promise<void>}){
 const [name,setName]=useState("");const [listingId,setListingId]=useState("");const [objective,setObjective]=useState("qualified_leads");const [market,setMarket]=useState("Nigeria");const [budget,setBudget]=useState("");const [days,setDays]=useState("7");
 const [editing,setEditing]=useState<string|null>(null);const [saving,setSaving]=useState(false);const [notice,setNotice]=useState("");const [counts,setCounts]=useState<Record<string,CampaignCounts>>({});\n useEffect(()=>{let live=true;async function loadCounts(){const sb=getSupabaseBrowserClient();const {data,error}=await sb.from("seller_campaign_event_counts").select("campaign_id,impressions,clicks,qualified_leads,buyer_confirmed_purchases");if(!live)return;if(error){setNotice(error.message);return;}setCounts(Object.fromEntries((data||[]).map((x:any)=>[x.campaign_id,{...x,impressions:Number(x.impressions||0),clicks:Number(x.clicks||0),qualified_leads:Number(x.qualified_leads||0),buyer_confirmed_purchases:Number(x.buyer_confirmed_purchases||0)}])));}void loadCounts();return()=>{live=false;}},[campaigns]);
 const activeSub=subscriptions.find(s=>s.status==="active"&&(!s.current_period_end||new Date(s.current_period_end)>new Date()));
 const currency=listings.find(l=>l.id===listingId)?.currency||"NGN";
 const formattedBudget=useMemo(()=>{const n=Number(budget);return Number.isFinite(n)&&n>0?new Intl.NumberFormat(undefined,{style:"currency",currency,maximumFractionDigits:2}).format(n):"—"},[budget,currency]);
 function reset(){setName("");setListingId("");setObjective("qualified_leads");setMarket("Nigeria");setBudget("");setDays("7");setEditing(null);}
 async function save(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setSaving(true);setNotice("");
  try{
   const offer=listings.find(x=>x.id===listingId&&x.status==="published");if(!offer)throw new Error("Select one of your published offers.");
   const amount=Number(budget),duration=Number(days);if(!Number.isFinite(amount)||amount<=0)throw new Error("Enter a budget greater than zero.");if(!Number.isInteger(duration)||duration<1||duration>90)throw new Error("Duration must be between 1 and 90 days.");
   const sb=getSupabaseBrowserClient();const payload={campaign_name:name.trim(),listing_id:listingId,objective,target_market:market.trim()||null,budget_amount:amount,currency:offer.currency||"NGN",duration_days:duration};
   const result=editing?await sb.from("seller_campaigns").update(payload).eq("id",editing).eq("seller_id",userId).eq("status","draft").eq("payment_status","unpaid"):await sb.from("seller_campaigns").insert({...payload,seller_id:userId,status:"draft",payment_status:"unpaid"});
   if(result.error)throw result.error;setNotice(editing?"Draft updated. It is still not active.":"Campaign draft saved. It is not an advert and no payment was taken.");reset();await onRefresh();
  }catch(e){setNotice(e instanceof Error?e.message:"Could not save the campaign draft.");}finally{setSaving(false);}
 }
 function edit(c:Campaign){setEditing(c.id);setName(c.campaign_name);setListingId(c.listing_id);setObjective(c.objective);setMarket(c.target_market||"");setBudget(String(c.budget_amount));setDays(String(c.duration_days));setNotice("Editing an unpaid draft. Saving will not activate it.");}
 async function remove(id:string){if(!window.confirm("Delete this unpaid campaign draft?"))return;setSaving(true);setNotice("");try{const sb=getSupabaseBrowserClient();const {error}=await sb.from("seller_campaigns").delete().eq("id",id).eq("seller_id",userId).eq("status","draft").eq("payment_status","unpaid");if(error)throw error;setNotice("Draft deleted.");await onRefresh();}catch(e){setNotice(e instanceof Error?e.message:"Could not delete this draft.");}finally{setSaving(false);}}
 return <section id="campaign-workspace" className="campaignWorkspace">
  <div className="campaignWorkspaceHead"><div><span className="eyebrow">CUSTOMER ACQUISITION</span><h2>Campaign workspace</h2><p>Prepare a promotion brief, review its budget and keep control of your drafts.</p></div><a href="/campaigns">How campaign access works ↗</a></div>
  <div className="campaignStatusLine"><span><i/> Campaign delivery is not open yet</span><span>{activeSub?activeSub.plan_code+" · active subscription":"No active subscription"}</span></div>
  <div className="campaignWorkspaceGrid">
   <div className="campaignBuilder">
    <div className="campaignBuilderTitle"><span>{editing?"EDIT DRAFT":"NEW CAMPAIGN BRIEF"}</span><h3>{editing?"Update your campaign":"What do you want to promote?"}</h3></div>
    {listings.some(x=>x.status==="published")?<form className="stackForm campaignForm" onSubmit={save}>
     <label>Campaign name<input value={name} onChange={e=>setName(e.target.value)} required minLength={3} maxLength={120} placeholder="Give this campaign a name"/></label>
     <label>Offer to promote<select value={listingId} onChange={e=>setListingId(e.target.value)} required><option value="">Select a published offer</option>{listings.filter(x=>x.status==="published").map(x=><option value={x.id} key={x.id}>{x.title}</option>)}</select></label>
     <label>What result matters most?<select value={objective} onChange={e=>setObjective(e.target.value)}><option value="qualified_leads">Qualified enquiries</option><option value="checkout_visits">Checkout visits</option><option value="sales">Sales attribution</option></select></label>
     <label>Target market<input value={market} onChange={e=>setMarket(e.target.value)} maxLength={120} placeholder="Country, region or audience market"/></label>
     <div className="campaignFormPair"><label>Maximum budget<input type="number" min="0.01" step="0.01" value={budget} onChange={e=>setBudget(e.target.value)} required/></label><label>Duration<select value={days} onChange={e=>setDays(e.target.value)}>{[7,14,21,30,45,60,90].map(n=><option key={n} value={n}>{n} days</option>)}</select></label></div>
     <div className="campaignBudgetReview"><small>YOUR PROPOSED BUDGET</small><strong>{formattedBudget}</strong><p>This is your proposed campaign budget only. It is not a payment, a confirmed ad spend or a promise of reach.</p></div>
     <div className="campaignFormActions"><button className="primaryButton" disabled={saving}>{saving?"Saving…":editing?"Save changes":"Save campaign draft"}</button>{editing&&<button className="miniAction" type="button" onClick={reset}>Cancel edit</button>}</div>
    </form>:<p className="emptyState">Publish at least one offer before preparing a campaign.</p>}
   </div>
   <aside className="campaignCostPanel"><span className="eyebrow">COST & ACTIVATION</span><h3>Know what you approve.</h3><dl><div><dt>Your proposed budget</dt><dd>{formattedBudget}</dd></div><div><dt>VANTORA campaign fee</dt><dd>Not published</dd></div><div><dt>Payment due now</dt><dd>₦0</dd></div><div><dt>Campaign status</dt><dd>Draft only</dd></div></dl><p>VANTORA has not published campaign fees or connected payment and distribution. A draft cannot be charged, scheduled or promoted. The full cost breakdown and terms must be shown here before paid activation is offered.</p></aside>
  </div>
  <div className="campaignDraftList"><div className="campaignDraftHeading"><h3>Your campaign drafts</h3><span>{campaigns.length} total</span></div>
   {campaigns.length?campaigns.map(c=><article className="campaignDraftRow" key={c.id}><div className="campaignDraftMain"><strong>{c.campaign_name}</strong><span>{c.objective.replaceAll("_"," ")} · {c.target_market||"Market not set"}</span><small>{c.currency.trim()} {Number(c.budget_amount).toLocaleString()} proposed · {c.duration_days} days</small></div><div className="campaignDraftState"><b>{c.status==="draft"?"DRAFT":c.status.toUpperCase()}</b><small>{c.payment_status==="unpaid"?"Not paid":"Payment: "+c.payment_status}</small></div><div className="campaignMetrics"><span><b>{counts[c.id]?.impressions||0}</b><small>Views</small></span><span><b>{counts[c.id]?.clicks||0}</b><small>Clicks</small></span><span><b>{counts[c.id]?.qualified_leads||0}</b><small>Leads</small></span><span><b>{counts[c.id]?.buyer_confirmed_purchases||0}</b><small>Confirmed</small></span></div>{c.status==="draft"&&c.payment_status==="unpaid"&&<div className="campaignDraftActions"><button className="miniAction" disabled={saving} onClick={()=>edit(c)}>Edit</button><button className="miniAction mutedAction" disabled={saving} onClick={()=>remove(c.id)}>Delete</button></div>}</article>):<p className="emptyState">Your saved campaign briefs will appear here.</p>}
  </div>
  {notice&&<p className="formMessage" role="status">{notice}</p>}
  <p className="pilotNote">No payments are collected and no campaigns are running. Campaign drafts do not represent purchased advertising, confirmed distribution or guaranteed sales.</p>
 </section>;
}
