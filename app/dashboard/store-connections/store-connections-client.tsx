"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Connection = { id:string; provider:string; store_url:string; store_name:string|null; status:string; default_currency:string; target_market:string; last_synced_at:string|null; last_sync_error:string|null };
export default function StoreConnectionsClient(){
 const router=useRouter(); const params=useSearchParams();
 const [connections,setConnections]=useState<Connection[]>([]);
 const [storeUrl,setStoreUrl]=useState("");
 const [apiProvider,setApiProvider]=useState("shopify");
 const [apiStoreUrl,setApiStoreUrl]=useState("");
 const [apiToken,setApiToken]=useState("");
 const [apiIdentifier,setApiIdentifier]=useState("");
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
 async function connectApi(e:React.FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  try{
   const sb=getSupabaseBrowserClient();
   const {data,error}=await sb.functions.invoke("api-store-connector",{body:{action:"connect",provider:apiProvider,store_url:apiStoreUrl,token:apiToken,identifier:apiIdentifier,default_currency:currency,target_market:market}});
   if(error)throw error;if(data?.error)throw new Error(data.error);
   setMessage(data.message||"Store connected and products imported as drafts.");setApiToken("");setApiIdentifier("");await load();
  }catch(e){setMessage(e instanceof Error?e.message:"Could not connect this store.");}
  finally{setBusy(false);}
 }
 async function sync(connection:Connection){
  setSyncing(connection.id);setMessage("");
  try{
   const sb=getSupabaseBrowserClient();
   const nativeWoo=connection.provider==="woocommerce";
   const {data,error}=await sb.functions.invoke(nativeWoo?"woocommerce-store-connector":"api-store-connector",{body:nativeWoo?{action:"sync",connection_id:connection.id,default_currency:connection.default_currency||"NGN",target_market:connection.target_market||"Global"}:{action:"sync",provider:connection.provider,connection_id:connection.id,default_currency:connection.default_currency||"NGN",target_market:connection.target_market||"Global"}});
   if(error)throw error;if(data?.error)throw new Error(data.error);
   setMessage(data.message||"Product sync completed.");await load();
  }catch(e){setMessage(e instanceof Error?e.message:"Product sync failed.");}
  finally{setSyncing(null);}
 }
 return <main className="dashShell">
  <nav className="nav workspaceNav"><a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a><div className="workspaceNavActions"><a className="textLink" href="/dashboard">Back to workspace ↗</a></div></nav>
  <section className="dashIntro"><span className="eyebrow">NATIVE STORE CONNECTIONS</span><h1>Connect your store to VANTORA.</h1><p>Connect WooCommerce with secure authorisation, or connect Shopify, BigCommerce, Wix, Squarespace, Ecwid and Magento using read-only API credentials. Selar and custom catalogues can use CSV import. Imported products arrive as drafts for your review.</p></section>
  <section className="dashGrid">
   <div className="dashPanel"><h2>Connect WooCommerce</h2>
    <form className="stackForm" onSubmit={connect}>
     <label>Store website URL<input type="url" required value={storeUrl} onChange={e=>setStoreUrl(e.target.value)} placeholder="https://yourstore.com"/></label>
     <div className="requestBudgetFields"><label>Product currency<input required maxLength={3} value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase().slice(0,3))}/></label><label>Target market<input required maxLength={80} value={market} onChange={e=>setMarket(e.target.value)}/></label></div>
     <p className="finePrint">VANTORA requests read-only catalogue access. It does not need permission to edit products, orders or payments. Authorisation expires after 10 minutes if you do not complete it.</p>
     <button className="primaryButton" disabled={busy}>{busy?"Opening secure authorisation…":"Connect WooCommerce"}</button>
    </form>
    <div className="activityItem"><strong>Connect another store platform</strong><p>Use a read-only product API token from your store platform. VANTORA checks access, encrypts the credential in its server-side vault, and imports products as drafts. Never enter your store password here.</p>
     <form className="stackForm" onSubmit={connectApi}>
      <label>Store platform<select required value={apiProvider} onChange={e=>{setApiProvider(e.target.value);setApiIdentifier("");}}><option value="shopify">Shopify</option><option value="bigcommerce">BigCommerce</option><option value="wix">Wix</option><option value="squarespace">Squarespace</option><option value="ecwid">Ecwid</option><option value="magento">Magento / Adobe Commerce</option></select></label>
      <label>Store website URL<input type="url" required value={apiStoreUrl} onChange={e=>setApiStoreUrl(e.target.value)} placeholder="https://yourstore.com"/></label>
      {(apiProvider==="bigcommerce"||apiProvider==="ecwid"||apiProvider==="wix")&&<label>{apiProvider==="bigcommerce"?"BigCommerce store hash":apiProvider==="ecwid"?"Ecwid store ID":"Wix site ID"}<input required value={apiIdentifier} onChange={e=>setApiIdentifier(e.target.value)} placeholder={apiProvider==="bigcommerce"?"Store hash":apiProvider==="ecwid"?"Store ID":"Site ID"}/></label>}
      <label>{apiProvider==="shopify"?"Shopify Admin API access token":apiProvider==="bigcommerce"?"BigCommerce access token":apiProvider==="wix"?"Wix API key":apiProvider==="squarespace"?"Squarespace API key":apiProvider==="ecwid"?"Ecwid public access token":"Magento integration access token"}<input type="password" required autoComplete="off" value={apiToken} onChange={e=>setApiToken(e.target.value)} placeholder="Read-only product access token"/></label>
      <button className="primaryButton" disabled={busy}>{busy?"Verifying and importing…":"Connect and import products"}</button>
     </form>
    </div>
    <article className="activityItem"><strong>Using Selar or a custom catalogue?</strong><p>Export your product catalogue as a CSV and import it into VANTORA. This does not require your store password.</p><a className="secondaryButton" href="/dashboard/import">Import a catalogue CSV ↗</a></article>
   </div>
   <div className="dashPanel"><h2>Your connected stores</h2>
    {!connections.length?<p className="emptyState">No native stores connected yet.</p>:connections.map(c=><article className="activityItem" key={c.id}>
     <strong>{c.store_name||c.store_url}</strong><span>{c.provider} · {c.status}</span><small>{c.default_currency} · {c.target_market}</small>
     <small>{c.last_synced_at?("Last synced "+new Date(c.last_synced_at).toLocaleString()):"Products not synced yet"}</small>
     {c.last_sync_error&&<small>{c.last_sync_error}</small>}
     {["woocommerce","shopify","bigcommerce","wix","squarespace","ecwid","magento"].includes(c.provider)&&c.status==="connected"&&<button className="secondaryButton" type="button" disabled={syncing===c.id} onClick={()=>void sync(c)}>{syncing===c.id?"Syncing products…":"Sync products as drafts"}</button>}
    </article>)}
   </div>
  </section>
  {message&&<p className="formMessage" role="status">{message}</p>}
  <p className="finePrint">WooCommerce connects through its native authorisation flow. Shopify, BigCommerce, Wix, Squarespace, Ecwid and Magento connect through their read-only product APIs. Selar and other stores without a verified catalogue API can use CSV import. VANTORA only imports products as drafts; it does not edit your source store.</p>
 </main>;
}
