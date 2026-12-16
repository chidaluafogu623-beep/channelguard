"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {getSupabaseBrowserClient} from "@/lib/supabase/client";

type Tx={id:string;purpose:string;reference:string;amount_minor:number;currency:string;status:string;created_at:string};
type Sub={id:string;billing_period:string;amount_minor:number;currency:string;status:string;current_period_end:string|null;cancel_at_period_end:boolean};
type Campaign={id:string;campaign_name:string;budget_amount:number;currency:string;approval_status:string;status:string;payment_status:string};
type BillingStatus={mode:"disabled"|"test"|"live";payments_enabled:boolean;campaign_checkout_enabled:boolean;plus_checkout_enabled:boolean;campaign_pricing_ready:boolean;message:string};

export default function BillingPage(){
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState("");
 const [message,setMessage]=useState("");
 const [email,setEmail]=useState("");
 const [transactions,setTransactions]=useState<Tx[]>([]);
 const [subscriptions,setSubscriptions]=useState<Sub[]>([]);
 const [campaigns,setCampaigns]=useState<Campaign[]>([]);
 const [campaignId,setCampaignId]=useState("");
 const [billingStatus,setBillingStatus]=useState<BillingStatus>({mode:"disabled",payments_enabled:false,campaign_checkout_enabled:false,plus_checkout_enabled:false,campaign_pricing_ready:false,message:"Checking payment configuration…"});
 const sb=useMemo(()=>getSupabaseBrowserClient(),[]);

 const load=useCallback(async()=>{
  setLoading(true);
  const {data:userData,error:userError}=await sb.auth.getUser();
  if(userError||!userData.user){window.location.href="/auth?next=%2Fbilling";return;}
  setEmail(userData.user.email||"");
  const [tx,subs,camps,status]=await Promise.all([
   sb.from("billing_transactions").select("id,purpose,reference,amount_minor,currency,status,created_at").order("created_at",{ascending:false}).limit(30),
   sb.from("billing_subscriptions").select("id,billing_period,amount_minor,currency,status,current_period_end,cancel_at_period_end").order("created_at",{ascending:false}).limit(10),
   sb.from("seller_campaigns").select("id,campaign_name,budget_amount,currency,approval_status,status,payment_status").eq("status","draft").eq("payment_status","unpaid").eq("approval_status","approved").order("created_at",{ascending:false}),
   sb.functions.invoke("billing-status",{body:{}})
  ]);
  if(tx.error||subs.error||camps.error)setMessage(tx.error?.message||subs.error?.message||camps.error?.message||"Could not load billing information.");
  if(status.error||!status.data){setBillingStatus({mode:"disabled",payments_enabled:false,campaign_checkout_enabled:false,plus_checkout_enabled:false,campaign_pricing_ready:false,message:"Payment readiness could not be verified. Checkout remains disabled."});}
  else setBillingStatus(status.data as BillingStatus);
  setTransactions((tx.data||[]) as Tx[]);setSubscriptions((subs.data||[]) as Sub[]);setCampaigns((camps.data||[]) as Campaign[]);
  setCampaignId(current=>current||camps.data?.[0]?.id||"");
  setLoading(false);
 },[sb]);

 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  const reference=params.get("tx_ref") || params.get("reference");
  if(!reference)return;
  let live=true;
  async function verify(){
   setBusy("verify");setMessage("Checking payment with Paystack…");
   const {data,error}=await sb.functions.invoke("paystack-verify",{body:{reference}});
   if(!live)return;
   if(error){setMessage("Payment verification is still pending. Your account will update when Paystack confirms it.");setBusy("");return;}
   setMessage(data?.paid?"Payment verified successfully.":`Payment status: ${data?.status||"pending"}. Please wait for confirmation.`);
   setBusy("");await load();
   window.history.replaceState({}, "", "/billing");
  }
  void verify();return()=>{live=false;};
 },[load,sb]);

 async function start(body:Record<string,unknown>,key:string){
  setBusy(key);setMessage("");
  const {data,error}=await sb.functions.invoke("paystack-initialize",{body});
  if(error||!data?.authorization_url){setMessage(data?.message||data?.error||error?.message||"Checkout is not configured yet. No payment has been taken.");setBusy("");return;}
  window.location.href=data.authorization_url;
 }
 const money=(minor:number,currency:string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency,maximumFractionDigits:2}).format(Number(minor)/100);

 return <main className="pricingPage billingPage">
  <nav className="nav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="navLinks"><a href="/dashboard">Workspace</a><a href="/pricing">Plans</a><a href="/discover">Explore</a></div></nav>
  <section className="pricingHero"><span className="eyebrow">ACCOUNT & PAYMENTS</span><h1>Billing and <span>subscriptions.</span></h1><p>Manage campaign payments, VANTORA Plus and your transaction history.</p>{email&&<small>{email}</small>}</section>
  <section className="billingContent">
   <div className="billingStatus"><strong>{billingStatus.mode==="test"?"Paystack sandbox mode":billingStatus.payments_enabled?"Billing is enabled":"Billing is currently disabled"}</strong><span>{billingStatus.message} {billingStatus.mode==="live"?"Live payment processing is controlled by the adult-managed merchant account.":""}</span></div>
   <section className="billingSection"><div className="billingSectionHeading"><div><span className="eyebrow">CAMPAIGN SPEND</span><h2>Pay for an approved campaign</h2></div></div>
    {campaigns.length?<div className="billingActionRow"><label>Approved unpaid campaign<select value={campaignId} onChange={e=>setCampaignId(e.target.value)}><option value="">Choose a campaign</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.campaign_name} · {money(Number(c.budget_amount)*100,c.currency)}</option>)}</select></label><button className="primaryButton" disabled={!campaignId||!!busy||!billingStatus.campaign_checkout_enabled} onClick={()=>void start({purpose:"campaign_budget",campaign_id:campaignId},"campaign")}>{busy==="campaign"?"Preparing checkout…":billingStatus.campaign_checkout_enabled?"Continue to secure checkout":"Checkout unavailable"}</button></div>:<p className="emptyState">No approved unpaid campaign is ready for payment. Campaigns must be reviewed before checkout.</p>}
    <p className="billingFinePrint">Campaign payments are separate from VANTORA Plus. Sellers choose their campaign budget. Once billing is enabled, the full approved budget is charged; no fixed platform fee is added.</p>
   </section>
   <section className="billingSection"><div className="billingSectionHeading"><div><span className="eyebrow">VANTORA PLUS</span><h2>Choose your subscription</h2></div></div>
    <div className="billingPlanRows"><article><div><strong>Monthly</strong><p>₦20,000 every month</p></div><button className="secondaryButton" disabled={!!busy||!billingStatus.plus_checkout_enabled} onClick={()=>void start({purpose:"plus_subscription",billing_period:"monthly"},"monthly")}>{busy==="monthly"?"Preparing…":billingStatus.plus_checkout_enabled?"Subscribe monthly":"Unavailable"}</button></article><article><div><strong>Annual</strong><p>₦200,000 per year · save ₦40,000</p></div><button className="secondaryButton" disabled={!!busy||!billingStatus.plus_checkout_enabled} onClick={()=>void start({purpose:"plus_subscription",billing_period:"annual"},"annual")}>{busy==="annual"?"Preparing…":billingStatus.plus_checkout_enabled?"Subscribe annually":"Unavailable"}</button></article></div>
    <p className="billingFinePrint">Plus requires a saved Plus plan selection from the pricing page. Recurring billing uses Paystack Payment Plans and is activated only after the first payment is verified.</p>
    {subscriptions.length>0&&<div className="billingHistory"><h3>Your subscriptions</h3>{subscriptions.map(s=><article key={s.id}><div><strong>VANTORA Plus · {s.billing_period}</strong><span>{s.status.replaceAll("_"," ")} · {money(s.amount_minor,s.currency)} · {s.current_period_end?new Date(s.current_period_end).toLocaleDateString():"Period not confirmed"}</span></div>{["active","past_due"].includes(s.status)&&!s.cancel_at_period_end&&<button className="miniAction mutedAction" disabled={!!busy} onClick={async()=>{if(!window.confirm("Turn off automatic renewal? Your current paid period remains available until its end date."))return;setBusy("cancel:"+s.id);setMessage("");const {data,error}=await sb.functions.invoke("paystack-cancel-subscription",{body:{subscription_id:s.id}});setMessage(error?.message||data?.message||data?.error||"Cancellation request finished.");setBusy("");await load();}}>{busy==="cancel:"+s.id?"Cancelling…":"Turn off renewal"}</button>}{s.cancel_at_period_end&&<span>Renewal is off. Access continues until period end.</span>}</article>)}</div>}
   </section>
   <section className="billingSection"><div className="billingSectionHeading"><div><span className="eyebrow">PAYMENT RECORDS</span><h2>Transaction history</h2></div></div>
    {loading?<p className="emptyState">Loading billing records…</p>:transactions.length?<div className="billingHistory">{transactions.map(t=><article key={t.id}><div><strong>{t.purpose==="campaign_budget"?"Campaign budget":"VANTORA Plus"}</strong><span>{t.reference}</span></div><div><strong>{money(t.amount_minor,t.currency)}</strong><span>{t.status} · {new Date(t.created_at).toLocaleString()}</span></div></article>)}</div>:<p className="emptyState">No payment transactions yet.</p>}
   </section>
   {message&&<p className="formMessage" role="status">{message}</p>}
  </section>
  <footer><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><span>Where demand meets business.</span></footer>
 </main>;
}
