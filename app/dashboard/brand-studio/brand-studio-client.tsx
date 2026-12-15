"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Theme = "buyers" | "sellers" | "growth" | "marketplace";

export default function BrandStudioClient() {
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>("buyers");
  const [headline, setHeadline] = useState("");
  const [subheadline, setSubheadline] = useState("");
  const [cta, setCta] = useState("Explore VANTORA");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Sign in to create VANTORA campaign artwork.");
  const [pngUrl, setPngUrl] = useState("");
  const [svgUrl, setSvgUrl] = useState("");

  useEffect(() => {
    getSupabaseBrowserClient().auth.getUser().then(({ data }) => {
      if (!data.user) router.replace("/auth");
      else setMessage("Ready. Choose a campaign theme and generate its artwork.");
    }).catch(() => router.replace("/auth"));
  }, [router]);

  async function generate() {
    setBusy(true);
    setMessage("Creating branded artwork…");
    setPngUrl("");
    setSvgUrl("");
    try {
      const sb = getSupabaseBrowserClient();
      const { data: { session } } = await sb.auth.getSession();
      if (!session?.access_token) throw new Error("Your session expired. Sign in again.");

      const response = await fetch(
        process.env.NEXT_PUBLIC_SUPABASE_URL + "/functions/v1/vantora-artwork",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + session.access_token,
            "apikey": process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
          },
          body: JSON.stringify({
            theme,
            headline: headline.trim() || undefined,
            subheadline: subheadline.trim() || undefined,
            cta: cta.trim() || "Explore VANTORA"
          })
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success || !result.publicUrl) {
        throw new Error(result.error || "Artwork generation failed.");
      }
      setSvgUrl(result.publicUrl);

      const svgResponse = await fetch(result.publicUrl);
      if (!svgResponse.ok) throw new Error("Artwork was uploaded, but its preview could not be loaded.");
      const svgBlob = await svgResponse.blob();
      const objectUrl = URL.createObjectURL(svgBlob);
      try {
        const image = new Image();
        image.src = objectUrl;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 1080;
        canvas.height = 1350;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("This browser cannot prepare the PNG image.");
        context.drawImage(image, 0, 0, 1080, 1350);
        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG conversion failed.")), "image/png");
        });
        const path = "social/" + theme + "/vantora-" + crypto.randomUUID() + ".png";
        const { error: uploadError } = await sb.storage.from("vantora-media").upload(path, pngBlob, {
          contentType: "image/png",
          cacheControl: "31536000",
          upsert: false
        });
        if (uploadError) throw uploadError;
        const { data: publicData } = sb.storage.from("vantora-media").getPublicUrl(path);
        setPngUrl(publicData.publicUrl);
        setMessage("Artwork generated and uploaded as PNG. It is ready to use in Metricool.");
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#07132f", color: "#f6f8ff", padding: "36px 18px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <a href="/dashboard" style={{ color: "#a9c6ff", textDecoration: "none" }}>← Back to dashboard</a>
        <p style={{ color: "#79dcff", letterSpacing: 3, fontSize: 12, fontWeight: 700, marginTop: 34 }}>VANTORA CREATIVE TOOLS</p>
        <h1 style={{ fontSize: 34, margin: "10px 0" }}>Brand Studio</h1>
        <p style={{ color: "#bac8e8", lineHeight: 1.6 }}>Create campaign artwork in VANTORA's royal-blue visual identity. Images are stored in your existing media bucket.</p>

        <section style={{ background: "#101f45", border: "1px solid #294579", borderRadius: 20, padding: 22, marginTop: 26 }}>
          <label style={{ display: "block", fontWeight: 700, marginBottom: 8 }}>Campaign theme</label>
          <select value={theme} onChange={e => setTheme(e.target.value as Theme)} style={{ width: "100%", padding: 14, borderRadius: 10, background: "#091733", color: "white", border: "1px solid #42629a" }}>
            <option value="buyers">Buyer discovery</option>
            <option value="sellers">Seller onboarding</option>
            <option value="growth">Business growth</option>
            <option value="marketplace">Marketplace education</option>
          </select>
          <label style={{ display: "block", fontWeight: 700, margin: "18px 0 8px" }}>Headline (optional)</label>
          <input value={headline} onChange={e => setHeadline(e.target.value)} maxLength={72} placeholder="Use the theme's default headline" style={fieldStyle} />
          <label style={{ display: "block", fontWeight: 700, margin: "18px 0 8px" }}>Supporting text (optional)</label>
          <textarea value={subheadline} onChange={e => setSubheadline(e.target.value)} maxLength={140} rows={3} placeholder="Use the theme's default supporting text" style={fieldStyle} />
          <label style={{ display: "block", fontWeight: 700, margin: "18px 0 8px" }}>Button text</label>
          <input value={cta} onChange={e => setCta(e.target.value)} maxLength={32} style={fieldStyle} />
          <button onClick={generate} disabled={busy} style={{ marginTop: 22, width: "100%", padding: 16, border: 0, borderRadius: 12, color: "#06163b", background: busy ? "#8298bd" : "#7ce7ff", fontWeight: 800, fontSize: 16 }}>
            {busy ? "Generating…" : "Generate and upload artwork"}
          </button>
          <p role="status" style={{ color: "#c5d5f5", lineHeight: 1.5, marginBottom: 0 }}>{message}</p>
        </section>

        {pngUrl && <section style={{ marginTop: 26, background: "#101f45", border: "1px solid #294579", borderRadius: 20, padding: 18 }}>
          <h2 style={{ fontSize: 20 }}>Your artwork is ready</h2>
          <img src={pngUrl} alt="Generated VANTORA campaign artwork" style={{ width: "100%", maxWidth: 430, display: "block", margin: "16px auto", borderRadius: 12 }} />
          <p style={{ overflowWrap: "anywhere", color: "#a9c6ff", fontSize: 13 }}>PNG: {pngUrl}</p>
          <button onClick={() => navigator.clipboard.writeText(pngUrl)} style={{ padding: "12px 16px", borderRadius: 10, border: "1px solid #5277b8", background: "#17366f", color: "white", fontWeight: 700 }}>Copy PNG URL</button>
          {svgUrl && <p style={{ color: "#8ea6d0", fontSize: 12, overflowWrap: "anywhere" }}>Editable vector source: {svgUrl}</p>}
        </section>}
      </div>
    </main>
  );
}

const fieldStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: 14,
  borderRadius: 10,
  background: "#091733",
  color: "white",
  border: "1px solid #42629a",
  font: "inherit"
};
