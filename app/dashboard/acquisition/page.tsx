"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Organization = { id: string; name: string; website_url: string | null; slug: string };
type Prospect = { id: string; business_name: string; website_url: string | null; country: string | null; industry: string | null; contact_email: string | null; source_url: string | null; fit_reason: string | null; fit_score: number | null; status: string; created_at: string };
type Campaign = { id: string; name: string; status: string; target_markets: string[]; target_segments: string[] };
type Partner = { id: string; partner_name: string; partner_type: string; website_url: string | null; status: string };
type QueueItem = { id: string; recipient: string | null; subject: string | null; status: string; channel: string; created_at: string };

const statusLabels: Record<string, string> = {
  discovered: "Discovered", verified: "Verified", approved: "Approved", contacted: "Contacted",
  replied: "Replied", interested: "Interested", registered: "Registered", customer: "Customer",
  bounced: "Bounced", opted_out: "Opted out", disqualified: "Disqualified"
};

export default function AcquisitionDepartmentPage() {
  const router = useRouter();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ business_name: "", website_url: "", country: "", industry: "", contact_email: "", source_url: "", fit_reason: "" });

  const load = useCallback(async () => {
    const sb = getSupabaseBrowserClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { router.replace("/auth"); return; }
    const { data: orgs, error: orgError } = await sb.from("acq_organizations").select("id,name,website_url,slug").order("created_at", { ascending: true });
    if (orgError) throw orgError;
    const org = (orgs || [])[0] as Organization | undefined;
    if (!org) { setOrganization(null); setLoading(false); return; }
    setOrganization(org);
    const [p, c, a, q] = await Promise.all([
      sb.from("acq_prospects").select("id,business_name,website_url,country,industry,contact_email,source_url,fit_reason,fit_score,status,created_at").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(100),
      sb.from("acq_campaigns").select("id,name,status,target_markets,target_segments").eq("organization_id", org.id).order("created_at", { ascending: false }),
      sb.from("acq_partners").select("id,partner_name,partner_type,website_url,status").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(50),
      sb.from("acq_outreach_queue").select("id,recipient,subject,status,channel,created_at").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(30)
    ]);
    if (p.error) throw p.error;
    if (c.error) throw c.error;
    if (a.error) throw a.error;
    if (q.error) throw q.error;
    setProspects((p.data || []) as Prospect[]);
    setCampaigns((c.data || []) as Campaign[]);
    setPartners((a.data || []) as Partner[]);
    setQueue((q.data || []) as QueueItem[]);
    setLoading(false);
  }, [router]);

  useEffect(() => { load().catch((error) => { setMessage(error.message || "Unable to load the acquisition workspace."); setLoading(false); }); }, [load]);

  const counts = useMemo(() => {
    const count = (status: string) => prospects.filter((p) => p.status === status).length;
    return [
      ["Prospects", prospects.length], ["Verified", count("verified") + count("approved")],
      ["Contacted", count("contacted")], ["Interested", count("interested")],
      ["Registered", count("registered")], ["Customers", count("customer")]
    ];
  }, [prospects]);

  async function addProspect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organization) return;
    setSaving(true); setMessage("");
    try {
      const sb = getSupabaseBrowserClient();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { router.replace("/auth"); return; }
      const { error } = await sb.from("acq_prospects").insert({
        organization_id: organization.id,
        business_name: form.business_name.trim(),
        website_url: form.website_url.trim() || null,
        country: form.country.trim() || null,
        industry: form.industry.trim() || null,
        contact_email: form.contact_email.trim().toLowerCase() || null,
        source_url: form.source_url.trim() || null,
        fit_reason: form.fit_reason.trim() || null,
        status: "discovered",
        created_by: user.id
      });
      if (error) throw error;
      setForm({ business_name: "", website_url: "", country: "", industry: "", contact_email: "", source_url: "", fit_reason: "" });
      setShowForm(false); setMessage("Prospect saved as discovered. Verify its details before outreach.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save this prospect.");
    } finally { setSaving(false); }
  }

  async function markVerified(prospect: Prospect) {
    const sb = getSupabaseBrowserClient();
    const { error } = await sb.from("acq_prospects").update({ status: "verified", last_verified_at: new Date().toISOString() }).eq("id", prospect.id);
    if (error) { setMessage(error.message); return; }
    setMessage("Prospect marked verified. Keep its public source details on record.");
    await load();
  }

  async function saveOutreachDraft(prospect: Prospect) {
    const sb = getSupabaseBrowserClient();
    const subject = `A relevant opportunity for ${prospect.business_name}`;
    const body = `Hello,\n\nI’m reaching out because ${prospect.business_name} appears relevant to VANTORA’s early business network. VANTORA is building a way for businesses to connect with genuine buyer demand and make outcomes more measurable.\n\nWe are still early-stage, and paid campaign activation is not yet live. If this is relevant to your work, I’d be glad to share more information.\n\nKind regards\nVANTORA Team`;
    const { error } = await sb.from("acq_outreach_queue").insert({
      organization_id: organization?.id,
      prospect_id: prospect.id,
      channel: "email",
      recipient: prospect.contact_email,
      subject,
      message_body: body,
      status: "draft",
      approval_required: true
    });
    if (error) { setMessage(error.message); return; }
    setMessage("Outreach draft saved. It has not been sent.");
    await load();
  }

  return (
    <main className="dashShell">
      <nav className="nav">
        <a className="brand" href="/dashboard">VANTORA<span className="brandMark">.</span></a>
        <div className="navLinks"><a href="/dashboard">Main dashboard</a><a className="navCta" href="/dashboard/acquisition">Acquisition</a></div>
      </nav>
      <header className="dashIntro">
        <span className="eyebrow">GROWTH OPERATIONS · MULTI-BUSINESS</span>
        <h1>Acquisition department</h1>
        <p>One operating workspace for prospect research, partnerships, outreach approvals and measurable customer growth. VANTORA is the first client.</p>
        {organization && <p className="userEmail">Workspace: <strong>{organization.name}</strong> · {organization.website_url}</p>}
        {message && <p className="formMessage" role="status">{message}</p>}
      </header>
      {loading ? <div className="dashPanel" style={{ maxWidth: 1100, margin: "0 auto 40px" }}>Loading acquisition workspace…</div> :
        !organization ? <div className="dashPanel" style={{ maxWidth: 1100, margin: "0 auto 40px" }}>No client workspace is assigned to this account yet.</div> :
        <>
          <section className="dashGrid" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
            {counts.map(([label, value]) => <article className="dashPanel" key={label}><span className="eyebrow">{label}</span><h2 style={{ fontSize: 32, margin: "12px 0 0" }}>{value}</h2></article>)}
          </section>
          <section className="dashGrid">
            <article className="dashPanel">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <h2 style={{ marginBottom: 12 }}>Prospect pipeline</h2>
                <button className="primaryButton" type="button" onClick={() => setShowForm(!showForm)}>{showForm ? "Close form" : "Add prospect"}</button>
              </div>
              {showForm && <form className="stackForm" onSubmit={addProspect}>
                <label>Business name<input required minLength={2} value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} /></label>
                <label>Website<input type="url" placeholder="https://" value={form.website_url} onChange={(e) => setForm({ ...form, website_url: e.target.value })} /></label>
                <label>Country<input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></label>
                <label>Industry<input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} /></label>
                <label>Public business email<input type="email" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} /></label>
                <label>Source URL<input type="url" placeholder="Public page verifying the business/contact" value={form.source_url} onChange={(e) => setForm({ ...form, source_url: e.target.value })} /></label>
                <label>Why it fits<textarea rows={3} value={form.fit_reason} onChange={(e) => setForm({ ...form, fit_reason: e.target.value })} /></label>
                <button className="primaryButton" type="submit" disabled={saving}>{saving ? "Saving…" : "Save prospect"}</button>
              </form>}
              {prospects.length === 0 ? <p className="emptyState">No prospects recorded yet. Add verified research as it is completed.</p> :
                prospects.map((p) => <div className="activityItem" key={p.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                    <strong>{p.business_name}</strong><span className="comingSoon">{statusLabels[p.status] || p.status}</span>
                  </div>
                  <span>{[p.industry, p.country, p.contact_email].filter(Boolean).join(" · ") || "Business prospect"}</span>
                  {p.fit_reason && <span>{p.fit_reason}</span>}
                  {p.source_url && <a href={p.source_url} target="_blank" rel="noreferrer" className="textLink">Verify source</a>}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {p.status === "discovered" && <button className="miniAction" onClick={() => markVerified(p)}>Mark verified</button>}
                    {p.status === "verified" && p.contact_email && <button className="miniAction" onClick={() => saveOutreachDraft(p)}>Prepare email draft</button>}
                  </div>
                </div>)}
            </article>
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <article className="dashPanel">
                <h2>Acquisition campaigns</h2>
                {campaigns.length === 0 ? <p className="emptyState">No campaigns configured.</p> : campaigns.map((c) => <div className="activityItem" key={c.id}><strong>{c.name}</strong><span>Status: {c.status}</span><span>{[...(c.target_segments || []), ...(c.target_markets || [])].join(" · ")}</span></div>)}
              </article>
              <article className="dashPanel">
                <h2>Partnership pipeline</h2>
                {partners.length === 0 ? <p className="emptyState">No partner opportunities recorded yet.</p> : partners.map((p) => <div className="activityItem" key={p.id}><strong>{p.partner_name}</strong><span>{p.partner_type} · {p.status}</span>{p.website_url && <a className="textLink" href={p.website_url} target="_blank" rel="noreferrer">Website</a>}</div>)}
              </article>
              <article className="dashPanel">
                <h2>Outreach queue</h2>
                {queue.length === 0 ? <p className="emptyState">No outreach drafts yet.</p> : queue.map((q) => <div className="activityItem" key={q.id}><strong>{q.subject || q.recipient || "Outreach item"}</strong><span>{q.channel} · {q.status} · {new Date(q.created_at).toLocaleDateString()}</span></div>)}
                <p className="fieldHint">Drafts are not sent automatically. Sending requires an approved workflow.</p>
              </article>
            </div>
          </section>
          <p className="pilotNote">This workspace records research and outcomes; it does not itself send campaigns or guarantee registrations. Do not record a prospect as a customer without verified evidence. Bounced and opted-out contacts must be suppressed.</p>
        </>}
    </main>
  );
}
