"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Connection = { id:string; provider:string; store_url:string; store_name:string|null; status:string; default_currency:string; target_market:string; last_synced_at:string|null; last_sync_error:string|null };
export default function StoreConnectionsClient(){
 const router=useRouter(); const params=useSearchParams();
 const [connections,setConnections]=useState<Connection[]>([]);
 const [storeUrl,setStoreUrl]=useState("");
 const [currency,setCurrency]=useState("NGN");
 const [market,setMarket]=useState("Nigeria");
 const [busy,setBusy]=useState(false);
 const [syncing,setSyncing]=useState<string|null>(null);
 const [message,setMessage]=useState(params.get("connected")==="1"?"WooCommerce store connected. You can now sync its products.":"");
 async function load(){
  const sb=getSupabaseBrowserClient();
  const {data:{user},error:authError}=await sb.auth.getUser();
  if(authError||!user){router.replace("/auth");return;}
  const {data,error}=await sb.from("store_connections").select("id,provider,store_url,store_name,status,default_currency,target_market,last_synced_at,last_sync_error").eq("user_id",user.id).order("created_at",{ascending:false});
  if(error)throw error;setConnections((data||[]) as Connection[]);
 }
 useEffect(()=>{load().catch(e=>setMessage(e.message));},[]);
 async function connect(e:React.FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  try{
   const sb=getSupabaseBrowserClient();
   const {data,error}=await sb.functions.invoke("woocommerce-store-connector",{body:{action:"start",store_url:storeUrl,default_currency:currency,target_market:market}});
   if(error)throw error;if(!data?.authorization_url)throw new Error(data?.error||"Could not start WooCommerce authorisation.");
   window.location.assign(data.authorization_url);
  }catch(e){setMessage(e instanceof Error?e.message:"Could not connect this store.");setBusy(false);}
 }
 async function sync(connection:Connection){
  setSyncing(connection.id);setMessage("");
  try{
   const sb=getSupabaseBrowserClient();
   const {data,error}=await sb.functions.invoke("woocommerce-store-connector",{body:{action:"sync",connection_id:connection.id,default_currency:connection.default_currency||"NGN",target_market:connection.target_market||"Global"}});
   if(error)throw error;if(data?.error)throw new Error(data.error);
   setMessage(data.message||"Product sync completed.");await load();
  }catch(e){setMessage(e instanceof Error?e.message:"Product sync failed.");}
  finally{setSyncing(null);}
 }
 return <main className="dashShell">
  <nav className="nav workspaceNav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="workspaceNavActions"><a className="textLink" href="/dashboard">Back to workspace ↗</a></div></nav>
  <section className="dashIntro"><span className="eyebrow">NATIVE STORE CONNECTIONS</span><h1>Connect your store to VANTORA.</h1><p>Connect WooCommerce directly, or import a catalogue from Selar, Shopify or another store platform using a CSV file. Imported products arrive as drafts for your review.</p></section>
  <section className="dashGrid">
   <div className="dashPanel"><h2>Connect WooCommerce</h2>
    <form className="stackForm" onSubmit={connect}>
     <label>Store website URL<input type="url" required value={storeUrl} onChange={e=>setStoreUrl(e.target.value)} placeholder="https://yourstore.com"/></label>
     <div className="requestBudgetFields"><label>Product currency<input required maxLength={3} value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase().slice(0,3))}/></label><label>Target market<input required maxLength={80} value={market} onChange={e=>setMarket(e.target.value)}/></label></div>
     <p className="finePrint">VANTORA requests read-only catalogue access. It does not need permission to edit products, orders or payments. Authorisation expires after 10 minutes if you do not complete it.</p>
     <button className="primaryButton" disabled={busy}>{busy?"Opening secure authorisation…":"Connect WooCommerce"}</button>
    </form>
    <article className="activityItem"><strong>Using Selar, Shopify or another platform?</strong><p>Export your product catalogue as a CSV and import it into VANTORA. This works without sharing your store password or granting VANTORA access to edit your store.</p><a className="secondaryButton" href="/dashboard/import">Import a catalogue CSV ↗</a></article>
   </div>
   <div className="dashPanel"><h2>Your connected stores</h2>
    {!connections.length?<p className="emptyState">No native stores connected yet.</p>:connections.map(c=><article className="activityItem" key={c.id}>
     <strong>{c.store_name||c.store_url}</strong><span>{c.provider} · {c.status}</span><small>{c.default_currency} · {c.target_market}</small>
     <small>{c.last_synced_at?("Last synced "+new Date(c.last_synced_at).toLocaleString()):"Products not synced yet"}</small>
     {c.last_sync_error&&<small>{c.last_sync_error}</small>}
     {c.provider==="woocommerce"&&c.status==="connected"&&<button className="secondaryButton" type="button" disabled={syncing===c.id} onClick={()=>void sync(c)}>{syncing===c.id?"Syncing products…":"Sync products as drafts"}</button>}
    </article>)}
   </div>
  </section>
  {message&&<p className="formMessage" role="status">{message}</p>}
  <p className="finePrint">Direct store authorisation and automatic syncing are currently available for WooCommerce. Selar, Shopify and other platforms can use the CSV catalogue importer; those stores are not shown as natively connected or automatically synced.</p>
 </main>;
}
