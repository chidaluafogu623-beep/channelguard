"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { normalizeCountryTarget, normalizeMarketIfCountry } from "@/lib/countries";
import CampaignWorkspace from "./campaign-workspace";

type Listing={id:string;title:string;category:string;status:string;price:number|null;currency:string|null;target_market:string|null;image_url:string|null;created_at:string};
type Request={id:string;title:string;category:string;status:string;market:string|null;created_at:string};
type MatchOffer={listing_id:string;seller_id:string;title:string;description:string;category:string;price:number|null;currency:string|null;target_market:string|null;checkout_url:string|null;match_reason:string};
type BuyerRequestRelation={title:string;details:string;category:string;budget_min:number|null;budget_max:number|null;currency:string|null;market:string|null;urgency:string;status:string};
type SellerMatch={id:string;buyer_request_id:string;listing_id:string;buyer_id:string;status:string;created_at:string;buyer_requests:BuyerRequestRelation|BuyerRequestRelation[]|null};
type BuyerOfferRelation={title:string;description:string;category:string;price:number|null;currency:string|null;target_market:string|null;status:string;checkout_url:string|null};
type BuyerMatch={id:string;buyer_request_id:string;listing_id:string;seller_id:string;status:string;match_reason:string|null;created_at:string;listings:BuyerOfferRelation|BuyerOfferRelation[]|null};
type SaleReport={id:string;match_id:string;listing_id:string;seller_id:string;buyer_id:string;order_value:number;currency:string;status:string;seller_note:string|null;created_at:string};
type DemandOpportunity={buyer_request_id:string;buyer_id:string;title:string;details:string;category:string;budget_min:number|null;budget_max:number|null;currency:string|null;market:string|null;urgency:string;created_at:string;match_reason:string};
type Campaign={id:string;campaign_name:string;listing_id:string;objective:string;target_market:string|null;audience_target?:number|null;budget_amount:number;currency:string;fx_rate_to_usd:number|null;duration_days:number;status:string;payment_status:string;approval_status:string;created_at:string};
type Subscription={plan_code:string;status:string;current_period_end:string|null;cancel_at_period_end:boolean};
type UserNotification={id:string;notification_type:string;title:string;body:string;href:string;read_at:string|null;created_at:string};

export default function DashboardClient(){
 const router=useRouter();
 const [sidebarOpen,setSidebarOpen]=useState(false);
 const [userId,setUserId]=useState("");
 const [email,setEmail]=useState("");
 const [countryCode,setCountryCode]=useState("");
 const [referralCode,setReferralCode]=useState("");
 const [referralCount,setReferralCount]=useState(0);
 const [referredBuyerCount,setReferredBuyerCount]=useState(0);
 const [referralMessage,setReferralMessage]=useState("");
 const [countrySaving,setCountrySaving]=useState(false);
 const [countryMessage,setCountryMessage]=useState("");
 const [requestedPlan,setRequestedPlan]=useState("campaign_access");
 const [listings,setListings]=useState<Listing[]>([]);
 const [clickCounts,setClickCounts]=useState<Record<string,number>>({});
 const [requests,setRequests]=useState<Request[]>([]);
 const [sellerMatches,setSellerMatches]=useState<SellerMatch[]>([]);
 const [buyerMatches,setBuyerMatches]=useState<BuyerMatch[]>([]);
 const [saleReports,setSaleReports]=useState<SaleReport[]>([]);
 const [campaigns,setCampaigns]=useState<Campaign[]>([]);
 const [subscriptions,setSubscriptions]=useState<Subscription[]>([]);
 const [notifications,setNotifications]=useState<UserNotification[]>([]);
 const [saleFormMatch,setSaleFormMatch]=useState<string|null>(null);
 const [saleAmount,setSaleAmount]=useState("");
 const [saleCurrency,setSaleCurrency]=useState("NGN");
 const [saleNote,setSaleNote]=useState("");
 const [matchResults,setMatchResults]=useState<Record<string,MatchOffer[]>>({});
 const [demandResults,setDemandResults]=useState<Record<string,DemandOpportunity[]>>({});
 const [demandLoading,setDemandLoading]=useState<string|null>(null);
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
 const [imageUrl,setImageUrl]=useState("");
 const [market,setMarket]=useState("Nigeria");
 const [budget,setBudget]=useState("");
 const [minimumBudget,setMinimumBudget]=useState("");
 const [requestUrgency,setRequestUrgency]=useState("flexible");
 const [fulfilmentPreference,setFulfilmentPreference]=useState("");
 const [shareRequest,setShareRequest]=useState(false);

 async function load(){
  const sb=getSupabaseBrowserClient();
  const {data:{user}}=await sb.auth.getUser();
  if(!user){router.replace("/auth");return;}
  setUserId(user.id);setEmail(user.email||"");
  const {data:profile,error:profileError}=await sb.from("profiles").select("requested_plan,country_code,referral_code").eq("id",user.id).maybeSingle();
  if(profileError)throw profileError;
  setRequestedPlan(profile?.requested_plan||"campaign_access");setCountryCode(String(profile?.country_code||"").trim().toUpperCase());setReferralCode(String(profile?.referral_code||"").trim().toUpperCase());
  const {data:referrals,error:referralError}=await sb.from("referral_attributions").select("referred_user_id,first_request_at").eq("referrer_id",user.id);
  if(referralError)throw referralError;
  setReferralCount((referrals||[]).length);setReferredBuyerCount((referrals||[]).filter(item=>!!item.first_request_at).length);
  const [l,r,m,buyerMatchRows,sellerSales,buyerSales,camps,subs,notificationsResult]=await Promise.all([
   sb.from("listings").select("id,title,category,status,price,currency,target_market,image_url,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}),
   sb.from("buyer_requests").select("id,title,category,status,market,created_at").eq("buyer_id",user.id).order("created_at",{ascending:false}),
   sb.from("matches").select("id,buyer_request_id,listing_id,buyer_id,status,created_at,buyer_requests(title,details,category,budget_min,budget_max,currency,market,urgency,status)").eq("seller_id",user.id).order("created_at",{ascending:false}),
   sb.from("matches").select("id,buyer_request_id,listing_id,seller_id,status,match_reason,created_at,listings(title,description,category,price,currency,target_market,status,checkout_url)").eq("buyer_id",user.id).order("created_at",{ascending:false}),
   sb.from("sale_reports").select("id,match_id,listing_id,seller_id,buyer_id,order_value,currency,status,seller_note,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}),
   sb.from("sale_reports").select("id,match_id,listing_id,seller_id,buyer_id,order_value,currency,status,seller_note,created_at").eq("buyer_id",user.id).order("created_at",{ascending:false}),
   sb.from("seller_campaigns").select("id,campaign_name,listing_id,objective,target_market,budget_amount,currency,fx_rate_to_usd,duration_days,status,payment_status,approval_status,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}),
   sb.from("seller_subscriptions").select("plan_code,status,current_period_end,cancel_at_period_end").eq("seller_id",user.id).order("created_at",{ascending:false}),
   sb.from("user_notifications").select("id,notification_type,title,body,href,read_at,created_at").order("created_at",{ascending:false}).limit(20)
  ]);
  if(l.error)throw l.error;if(r.error)throw r.error;if(m.error)throw m.error;if(buyerMatchRows.error)throw buyerMatchRows.error;if(sellerSales.error)throw sellerSales.error;if(buyerSales.error)throw buyerSales.error;if(camps.error)throw camps.error;if(subs.error)throw subs.error;if(notificationsResult.error)throw notificationsResult.error;
  setListings((l.data||[]) as Listing[]);setRequests((r.data||[]) as Request[]);setSellerMatches((m.data||[]) as SellerMatch[]);setBuyerMatches((buyerMatchRows.data||[]) as BuyerMatch[]);setCampaigns((camps.data||[]) as Campaign[]);setSubscriptions((subs.data||[]) as Subscription[]);setNotifications((notificationsResult.data||[]) as UserNotification[]);
  const {data:counts,error:countsError}=await sb.from("seller_checkout_click_counts").select("listing_id,checkout_clicks_30d");if(countsError)throw countsError;setClickCounts(Object.fromEntries((counts||[]).map(item=>[item.listing_id,Number(item.checkout_clicks_30d||0)])));
  const sales=[...(sellerSales.data||[]),...(buyerSales.data||[])];setSaleReports(Array.from(new Map(sales.map(s=>[s.id,s])).values()) as SaleReport[]);
 }
 useEffect(()=>{load().catch(e=>setMessage(e.message));},[]);

 async function copyBuyerInvite(){
  if(!referralCode)return;
  const url="https://channelguard-next.vercel.app/request?ref="+encodeURIComponent(referralCode);
  try{await navigator.clipboard.writeText(url);setReferralMessage("Buyer invitation link copied. Share it with people who are actively looking to buy.");}
  catch{setReferralMessage("Copy is unavailable in this browser. You can copy the invitation link from the field above.");}
 }

 async function saveCountry(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(!userId)return;setCountrySaving(true);setCountryMessage("");
  try{const normalized=countryCode.trim()?normalizeCountryTarget(countryCode):"";if(normalized==="Global")throw new Error("Enter your country name or 2-letter ISO country code.");const sb=getSupabaseBrowserClient();const {error}=await sb.from("profiles").upsert({id:userId,country_code:normalized||null});if(error)throw error;setCountryCode(normalized);setCountryMessage("Country saved. VANTORA Discovery will use it for country-targeted sponsored placements.");}
  catch(e){setCountryMessage(e instanceof Error?e.message:"Could not save your country.");}
  finally{setCountrySaving(false);}
 }

 async function create(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setMessage("");
  try{
   const sb=getSupabaseBrowserClient();
   if(tab==="listing"){
    if(imageUrl.trim()&&!/^https:\/\//i.test(imageUrl.trim()))throw new Error("Product image links must start with https://.");
    const submitter=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    const publishNow=submitter?.value==="publish";
    const {error}=await sb.from("listings").insert({seller_id:userId,title,description,category,price:price?Number(price):null,currency:price?currency:null,checkout_url:checkout||null,image_url:imageUrl.trim()||null,target_market:normalizeMarketIfCountry(market),status:publishNow?"published":"draft"});
    if(error)throw error;setMessage(publishNow?"Offer published to VANTORA discovery.":"Offer saved as a draft. You can publish it later from Your activity.");
   }else{
    const min=minimumBudget?Number(minimumBudget):null;
    const max=budget?Number(budget):null;
    if(min!==null&&max!==null&&min>max)throw new Error("Minimum budget cannot be higher than maximum budget.");
    const {error}=await sb.from("buyer_requests").insert({buyer_id:userId,title,details:description,category,budget_min:min,budget_max:max,currency:(min!==null||max!==null)?currency:null,market:normalizeMarketIfCountry(market),urgency:requestUrgency,fulfilment_preference:fulfilmentPreference||null,publicly_discoverable:shareRequest,status:"open"});
    if(error)throw error;setMessage("Buyer request submitted. You can now search published offers for a possible match.");
   }
   setTitle("");setDescription("");setPrice("");setBudget("");setMinimumBudget("");setRequestUrgency("flexible");setFulfilmentPreference("");setShareRequest(false);setCheckout("");setImageUrl("");await load();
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
 const plusActive=subscriptions.some(s=>s.plan_code==="plus"&&s.status==="active"&&(!s.current_period_end||new Date(s.current_period_end)>new Date()));
 async function findBuyerDemand(listingId:string){
  setDemandLoading(listingId);setMessage("");
  try{const sb=getSupabaseBrowserClient();const {data,error}=await sb.rpc("find_buyer_demand_matches",{p_listing_id:listingId});if(error)throw error;const opportunities=(data||[]) as DemandOpportunity[];if(plusActive){const urgencyRank:Record<string,number>={urgent:0,within_week:1,within_month:2,flexible:3};opportunities.sort((a,b)=>(urgencyRank[a.urgency]??4)-(urgencyRank[b.urgency]??4));}setDemandResults(prev=>({...prev,[listingId]:opportunities}));if(!data?.length)setMessage("No open buyer requests match this offer yet. New requests will appear as buyers join.");}
  catch(e){setMessage(e instanceof Error?e.message:"Could not load buyer opportunities.");}
  finally{setDemandLoading(null);}
 }
 async function connectToBuyer(offer:Listing,opportunity:DemandOpportunity){
  setMessage("");const sb=getSupabaseBrowserClient();
  const {error}=await sb.from("matches").insert({buyer_request_id:opportunity.buyer_request_id,listing_id:offer.id,buyer_id:opportunity.buyer_id,seller_id:userId,match_reason:opportunity.match_reason});
  if(error){setMessage(error.code==="23505"?"You have already responded to this buyer request.":error.message);return;}
  setMessage("Your offer has been introduced to this buyer. They can review the match in their workspace.");
  setDemandResults(prev=>({...prev,[offer.id]:(prev[offer.id]||[]).filter(x=>x.buyer_request_id!==opportunity.buyer_request_id)}));await load();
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
 async function markNotificationRead(id:string){
  const sb=getSupabaseBrowserClient();const {error}=await sb.from("user_notifications").update({read_at:new Date().toISOString()}).eq("id",id).is("read_at",null);
  if(error){setMessage(error.message);return;}setNotifications(items=>items.map(item=>item.id===id?{...item,read_at:new Date().toISOString()}:item));
 }
 async function signOut(){const sb=getSupabaseBrowserClient();await sb.auth.signOut();router.push("/");router.refresh();}

 return <main className="dashShell">
  <nav className="nav workspaceNav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="workspaceNavActions"><span className="userEmail">{email}</span><button className="workspaceMenuToggle" type="button" aria-expanded={sidebarOpen} aria-controls="workspace-menu" onClick={()=>setSidebarOpen(value=>!value)}>{sidebarOpen?"Close menu":"Menu"} <span aria-hidden="true">{sidebarOpen?"−":"☰"}</span></button></div></nav>
  <div id="workspace-menu" className="workspaceMenu" hidden={!sidebarOpen}>
   <a href="/dashboard" onClick={()=>setSidebarOpen(false)}>Overview</a>
   <a href="/dashboard/import" onClick={()=>setSidebarOpen(false)}>Import product catalogue</a>
   <a href="/dashboard/store-connections" onClick={()=>setSidebarOpen(false)}>Connect a store</a>
   <a href="/discover" onClick={()=>setSidebarOpen(false)}>Discover offers</a>
   <a href="/demand" onClick={()=>setSidebarOpen(false)}>Public buyer demand</a>
   <details className="workspaceMenuGroup"><summary>Subscription</summary><div><span className="workspacePlanName">{requestedPlan==="plus"?"VANTORA Plus":requestedPlan==="enterprise"?"Enterprise":"Campaign access"}</span><small>{requestedPlan==="plus"||requestedPlan==="enterprise"?"Selected plan · not active until billing opens":"Pay-as-you-go access"}</small><a href="/pricing" onClick={()=>setSidebarOpen(false)}>View plans & pricing</a></div></details>
   <a href="/dashboard#campaign-workspace" onClick={()=>setSidebarOpen(false)}>Campaign workspace</a>
   <a href="/billing" onClick={()=>setSidebarOpen(false)}>Billing & transactions</a>
   <button type="button" onClick={()=>{setSidebarOpen(false);void signOut();}}>Sign out</button>
  </div>
  <section className="dashIntro"><span className="eyebrow">YOUR WORKSPACE</span><h1>Make meaningful connections.</h1><p>Publish an offer, describe what you need, and explore relevant buyer-seller connections.</p></section>
  <section className="dashGrid">
   <div className="dashPanel">
    <h2>Your activity</h2>
    <form className="stackForm" onSubmit={saveCountry}>
     <label>Country for campaign targeting<input value={countryCode} onChange={e=>setCountryCode(e.target.value)} maxLength={80} placeholder="Enter your country, e.g. Nigeria or NG"/><small>Any country is supported. Enter its official English name or 2-letter ISO country code. Used for country-targeted VANTORA Discovery placements.</small></label>
     <button className="miniAction" disabled={countrySaving}>{countrySaving?"Saving…":"Save country"}</button>{countryMessage&&<p className="formMessage" role="status">{countryMessage}</p>}
    </form>
    <article className="activityItem">
      <span className="eyebrow">GROW THE BUYER NETWORK</span>
      <h3>Invite people who are looking to buy</h3>
      <p>Share your personal VANTORA link with friends, customers and business communities. We count a referral when someone joins through your link, and separately when they submit their first genuine buyer request.</p>
      <label>Your buyer invitation link<input readOnly value={referralCode ? "https://channelguard-next.vercel.app/request?ref="+referralCode : "Preparing your referral link…"} /></label>
      <div className="inlineActions"><button className="miniAction" type="button" onClick={()=>void copyBuyerInvite()} disabled={!referralCode}>Copy invitation link</button></div>
      <div className="inlineActions"><strong>{referralCount} referred sign-ups</strong><strong>{referredBuyerCount} with a buyer request</strong></div>
      {referralMessage&&<p className="formMessage" role="status">{referralMessage}</p>}
      <small>Share honestly; do not send unsolicited bulk messages. No cash referral rewards are currently offered.</small>
     </article>
    <h3>Notifications {notifications.some(n=>!n.read_at)&&<span className="notificationCount">{notifications.filter(n=>!n.read_at).length} new</span>}</h3>
    {notifications.length?notifications.map(n=><article className={`activityItem notificationItem ${n.read_at?"notificationRead":""}`} key={n.id}><div className="notificationHeading"><strong>{n.title}</strong><small>{new Date(n.created_at).toLocaleString()}</small></div><p>{n.body}</p><div className="inlineActions"><a className="textLink" href={n.href}>Open workspace ↗</a>{!n.read_at&&<button className="miniAction" onClick={()=>markNotificationRead(n.id)}>Mark as read</button>}</div></article>):<p className="emptyState">New buyer and seller connection updates will appear here.</p>}
    <h3 className="activityHeading">Business offers ({listings.length})</h3>
    {listings.length?listings.map(x=><article className="activityItem" key={x.id}><strong>{x.title}</strong><span>{x.category} · {x.status}</span>{x.status==="published"&&<a className="textLink" href={`/offer/${x.id}`}>Open shareable offer page ↗</a>}<small>Checkout clicks in last 30 days: {clickCounts[x.id]??0}</small>{x.status==="draft"||x.status==="paused"?<button className="miniAction" onClick={()=>setListingStatus(x.id,"published")}>Publish offer</button>:x.status==="published"?<button className="miniAction" onClick={()=>setListingStatus(x.id,"paused")}>Pause offer</button>:null}</article>):<p className="emptyState">No offers yet.</p>}
    <h3 className="activityHeading">Buyer requests ({requests.length})</h3>
    {requests.length?requests.map(x=><article className="activityItem" key={x.id}><strong>{x.title}</strong><span>{x.category} · {x.status}</span>{x.status!=="closed"&&<><button className="miniAction" disabled={matching===x.id} onClick={()=>findMatches(x.id)}>{matching===x.id?"Searching…":"Find matching offers"}</button><button className="miniAction mutedAction" onClick={()=>closeRequest(x.id)}>Close request</button></>}{matchResults[x.id]?.map(offer=><div className="matchCard" key={offer.listing_id}><strong>{offer.title}</strong><span>{offer.category} · {offer.target_market||"Market not specified"}</span><p>{offer.description}</p>{offer.price!==null&&<b>{offer.currency||""} {offer.price}</b>}<small>{offer.match_reason}</small><button className="miniAction" onClick={()=>connectToSeller(x.id,offer)}>Connect with seller</button></div>)}</article>):<p className="emptyState">No requests yet.</p>}
    <h3 className="activityHeading">Offers connected to your requests ({buyerMatches.length})</h3>
    {buyerMatches.length?buyerMatches.map(match=>{const offer=Array.isArray(match.listings)?match.listings[0]:match.listings;return <article className="activityItem leadCard" key={match.id}><span className="eyebrow">MATCHED OFFER</span><strong>{offer?.title||"A seller introduced an offer"}</strong><span>{offer?.category||"Category not specified"} · {offer?.target_market||"Market not specified"}</span>{offer?.description&&<p>{offer.description}</p>}{offer?.price!==null&&offer?.price!==undefined&&<small>{offer.currency||""} {Number(offer.price).toLocaleString()}</small>}<small>{match.match_reason||"Matched to your buyer request"} · {match.status.replaceAll("_"," ")}</small>{offer&&<a className="textLink" href={offer.status==="published"?`/offer/${match.listing_id}`:"/discover"}>Review this offer ↗</a>}</article>}):<p className="emptyState">Offers matched to your requests will appear here.</p>}
    <h3 className="activityHeading">Find buyers for your published offers</h3>
{listings.filter(item=>item.status==="published").map(offer=><article className="activityItem" key={offer.id}><strong>{offer.title}</strong><span>{offer.category} · {offer.target_market||"All markets"}</span><button className="miniAction" disabled={demandLoading===offer.id} onClick={()=>findBuyerDemand(offer.id)}>{demandLoading===offer.id?"Finding buyers…":"Find matching buyer requests"}</button>{demandResults[offer.id]?.map(opportunity=><div className="matchCard" key={opportunity.buyer_request_id}><strong>{opportunity.title}</strong><span>{opportunity.market||"Market flexible"} · {opportunity.urgency.replaceAll("_"," ")}</span><p>{opportunity.details}</p><small>{opportunity.budget_max!==null?("Budget up to "+(opportunity.currency||"")+" "+Number(opportunity.budget_max).toLocaleString()):"Budget not specified"} · {opportunity.match_reason}</small><button className="miniAction" onClick={()=>connectToBuyer(offer,opportunity)}>Introduce my offer</button></div>)}</article>)}
<h3 className="activityHeading">Buyer connections ({sellerMatches.length})</h3>
    {sellerMatches.length?sellerMatches.map(match=>{const buyerRequest=Array.isArray(match.buyer_requests)?match.buyer_requests[0]:match.buyer_requests;return <article className="activityItem leadCard" key={match.id}><span className="eyebrow">MATCHED BUYER REQUEST</span><strong>{buyerRequest?.title||"Buyer request"}</strong><span>{buyerRequest?.category||"Category not specified"} · {buyerRequest?.market||"Market not specified"}</span><p>{buyerRequest?.details||"The buyer has shared a request. Open the connection to review the details."}</p><small>{buyerRequest?.budget_max!=null?`Budget up to ${buyerRequest?.currency||""} ${Number(buyerRequest?.budget_max).toLocaleString()}`:"Buyer budget not specified"} · {buyerRequest?.urgency?.replaceAll("_"," ")||"Flexible timing"}</small><span>Connection status: {match.status}</span>{match.status==="suggested"&&<button className="miniAction" onClick={()=>updateMatchStatus(match.id,"viewed")}>Mark as viewed</button>}{match.status!=="contacted"&&match.status!=="dismissed"&&<button className="miniAction" onClick={()=>updateMatchStatus(match.id,"contacted")}>Mark as contacted</button>}{match.status!=="dismissed"&&<button className="miniAction mutedAction" onClick={()=>updateMatchStatus(match.id,"dismissed")}>Dismiss</button>}{!saleReports.some(s=>s.match_id===match.id)&&<button className="miniAction" onClick={()=>setSaleFormMatch(saleFormMatch===match.id?null:match.id)}>Report a completed order</button>}{saleFormMatch===match.id&&<form className="saleForm" onSubmit={reportSale}><label>Order amount<input type="number" min="0" step="0.01" value={saleAmount} onChange={e=>setSaleAmount(e.target.value)} required/></label><label>Currency<input maxLength={3} value={saleCurrency} onChange={e=>setSaleCurrency(e.target.value.toUpperCase().slice(0,3))} required/></label><label>Optional note<input value={saleNote} onChange={e=>setSaleNote(e.target.value)} maxLength={500}/></label><button className="miniAction" type="submit">Submit sale report</button></form>}</article>;}):<p className="emptyState">No buyer connections yet.</p>}
    <h3 className="activityHeading">Sale reports ({saleReports.length})</h3>
    {saleReports.length?saleReports.map(sale=><article className="activityItem" key={sale.id}><strong>{sale.currency} {Number(sale.order_value).toLocaleString()}</strong><span>Status: {sale.status.replace("_"," ")}</span>{sale.seller_note&&<small>{sale.seller_note}</small>}{sale.buyer_id===userId&&sale.status==="seller_reported"&&<div className="inlineActions"><button className="miniAction" onClick={()=>reviewSale(sale.id,"buyer_confirmed")}>Confirm sale</button><button className="miniAction mutedAction" onClick={()=>reviewSale(sale.id,"disputed")}>Dispute</button></div>}</article>):<p className="emptyState">No sale reports yet.</p>}
   </div>
   <div className="dashPanel">
    <div className="tabRow"><button className={tab==="listing"?"activeTab":""} onClick={()=>setTab("listing")}>Add a business offer</button><button className={tab==="request"?"activeTab":""} onClick={()=>setTab("request")}>Post what I need</button></div>
    <form className="stackForm" onSubmit={create}>
     <label>{tab==="listing"?"Product or service title":"What are you looking for?"}<input value={title} onChange={e=>setTitle(e.target.value)} required minLength={3} maxLength={140}/></label>
     <label>Details<textarea value={description} onChange={e=>setDescription(e.target.value)} required minLength={10} maxLength={5000} rows={4}/></label>
     <label>Category<input value={category} onChange={e=>setCategory(e.target.value)} required/></label>
     <label>Market / location<input value={market} onChange={e=>setMarket(e.target.value)}/></label>
     {tab==="listing"?<><label>Price (optional)<input type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label>{price&&<label>Currency<input value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase().slice(0,3))} maxLength={3}/></label>}<label>Existing checkout or store link (optional)<input type="url" placeholder="https://" value={checkout} onChange={e=>setCheckout(e.target.value)}/></label><label>Product image URL (optional)<input type="url" placeholder="https://your-image.jpg" value={imageUrl} onChange={e=>setImageUrl(e.target.value)}/><small>Use a direct HTTPS image link. Avoid private or temporary links.</small></label></>:<><div className="requestBudgetFields"><label>Minimum budget (optional)<input type="number" min="0" step="0.01" value={minimumBudget} onChange={e=>setMinimumBudget(e.target.value)}/></label><label>Maximum budget (optional)<input type="number" min="0" step="0.01" value={budget} onChange={e=>setBudget(e.target.value)}/></label></div><label>Budget currency<input value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase().slice(0,3))} maxLength={3}/></label><label>How soon do you need it?<select value={requestUrgency} onChange={e=>setRequestUrgency(e.target.value)}><option value="urgent">As soon as possible</option><option value="within_week">Within a week</option><option value="within_month">Within a month</option><option value="flexible">Flexible</option></select></label><label>Delivery or fulfilment preference (optional)<input value={fulfilmentPreference} onChange={e=>setFulfilmentPreference(e.target.value)} maxLength={500} placeholder="e.g. digital delivery, pickup, delivery to Lagos"/></label><label className="requestVisibilityChoice"><input type="checkbox" checked={shareRequest} onChange={e=>setShareRequest(e.target.checked)}/> Show a limited version of this request on VANTORA’s public buyer-demand board. Your name, contact details and full description will not be displayed.</label></>}
     {tab==="listing"?<div className="inlineActions"><button className="primaryButton" type="submit" name="offerAction" value="publish" disabled={busy}>{busy?"Saving…":"Publish offer"}</button><button className="miniAction" type="submit" name="offerAction" value="draft" disabled={busy}>Save as draft</button></div>:<button className="primaryButton" disabled={busy}>Submit buyer request</button>}
    </form>
    {message&&<p className="formMessage" role="status">{message}</p>}
   </div>
  </section>
  <CampaignWorkspace userId={userId} listings={listings} campaigns={campaigns} subscriptions={subscriptions} onRefresh={load}/>
 
 </main>;
}
