"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { normalizeMarketIfCountry } from "@/lib/countries";

const categories = ["Electronics", "Fashion", "Beauty & personal care", "Home & furniture", "Food & groceries", "Health & wellness", "Education", "Professional services", "Digital products", "Software & technology", "Other"];

export default function NewRequestClient() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState("");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [market, setMarket] = useState("");
  const [minimum, setMinimum] = useState("");
  const [maximum, setMaximum] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [urgency, setUrgency] = useState("flexible");
  const [fulfilment, setFulfilment] = useState("");
  const [sharePublicly, setSharePublicly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function checkSession() {
      const sb = getSupabaseBrowserClient();
      const { data, error } = await sb.auth.getUser();
      if (!active) return;
      if (error || !data.user) {
        window.location.replace("/auth?role=buyer&next=%2Frequest%2Fnew");
        return;
      }
      setUserId(data.user.id);
      setReady(true);
    }
    void checkSession();
    return () => { active = false; };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    const min = minimum.trim() ? Number(minimum) : null;
    const max = maximum.trim() ? Number(maximum) : null;
    if (min !== null && (!Number.isFinite(min) || min < 0)) { setMessage("Enter a valid minimum budget."); return; }
    if (max !== null && (!Number.isFinite(max) || max < 0)) { setMessage("Enter a valid maximum budget."); return; }
    if (min !== null && max !== null && min > max) { setMessage("Minimum budget cannot be higher than maximum budget."); return; }
    if (!market.trim()) { setMessage("Add a country, city or market so sellers know where you need the product or service."); return; }
    setBusy(true);
    setMessage("");
    try {
      const sb = getSupabaseBrowserClient();
      const { data, error } = await sb.from("buyer_requests").insert({
        buyer_id: userId,
        title: title.trim(),
        details: details.trim(),
        category,
        budget_min: min,
        budget_max: max,
        currency: min !== null || max !== null ? currency : null,
        market: normalizeMarketIfCountry(market.trim()),
        urgency,
        fulfilment_preference: fulfilment.trim() || null,
        publicly_discoverable: sharePublicly,
        status: "open",
      }).select("id").single();
      if (error) throw error;
      setMessage("Your request has been submitted. VANTORA will compare it with relevant published offers. You can manage it from your workspace.");
      setTitle(""); setDetails(""); setMinimum(""); setMaximum(""); setFulfilment("");
      if (data?.id) window.setTimeout(() => router.push("/dashboard"), 1800);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your request could not be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <main className="authShell"><section className="authCard"><span className="eyebrow">VANTORA BUYER REQUEST</span><h1>Preparing your request form</h1><p>Checking your account…</p></section></main>;

  return (
    <main className="authShell">
      <a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a>
      <section className="authCard requestFormCard">
        <span className="eyebrow">FREE BUYER REQUEST</span>
        <h1>What are you looking for?</h1>
        <p>Tell businesses what you need. Posting a request and receiving relevant offers is free.</p>
        <form className="stackForm" onSubmit={submit}>
          <label>Product or service<input value={title} onChange={e=>setTitle(e.target.value)} required minLength={3} maxLength={140} placeholder="e.g. Android phone, logo design, accounting software"/></label>
          <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(item=><option key={item} value={item}>{item}</option>)}</select></label>
          <label>Describe what you need<textarea value={details} onChange={e=>setDetails(e.target.value)} required minLength={10} maxLength={3000} rows={4} placeholder="Include important features, quantity or requirements. Do not include private contact or financial information."/></label>
          <label>Where do you need it?<input value={market} onChange={e=>setMarket(e.target.value)} required maxLength={100} placeholder="e.g. Nigeria, Lagos or worldwide"/></label>
          <div className="requestBudgetFields">
            <label>Minimum budget (optional)<input type="number" min="0" step="0.01" value={minimum} onChange={e=>setMinimum(e.target.value)} placeholder="0"/></label>
            <label>Maximum budget (optional)<input type="number" min="0" step="0.01" value={maximum} onChange={e=>setMaximum(e.target.value)} placeholder="0"/></label>
          </div>
          <label>Budget currency<select value={currency} onChange={e=>setCurrency(e.target.value)}>{["NGN","USD","GBP","EUR","CAD","AUD","GHS","KES","ZAR","INR"].map(code=><option key={code}>{code}</option>)}</select></label>
          <label>When do you need it?<select value={urgency} onChange={e=>setUrgency(e.target.value)}><option value="urgent">As soon as possible</option><option value="within_week">Within a week</option><option value="within_month">Within a month</option><option value="flexible">Flexible</option></select></label>
          <label>Delivery or fulfilment preference (optional)<input value={fulfilment} onChange={e=>setFulfilment(e.target.value)} maxLength={500} placeholder="e.g. home delivery, pickup, digital delivery"/></label>
          <label className="requestVisibilityChoice"><input type="checkbox" checked={sharePublicly} onChange={e=>setSharePublicly(e.target.checked)}/> Show a limited version of my request on VANTORA's public buyer-demand board. My name and full description will remain private.</label>
          <button className="primaryButton" type="submit" disabled={busy}>{busy?"Submitting request…":"Submit free buyer request"}</button>
        </form>
        {message&&<p className="formMessage" role="status">{message}</p>}
        <p className="finePrint">Never include passwords, bank details or other sensitive information in a buyer request. You decide whether to contact a seller or make a purchase.</p>
      </section>
    </main>
  );
}
