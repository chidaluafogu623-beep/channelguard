"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type ImportedRow = {
  rowNumber: number;
  title: string;
  description: string;
  category: string;
  price: number | null;
  currency: string;
  target_market: string;
  checkout_url: string | null;
  image_url: string | null;
  error: string | null;
};

function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell.trim()); cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim()); cell = "";
      if (row.some(value => value !== "")) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell.trim());
  if (row.some(value => value !== "")) rows.push(row);
  if (quoted) throw new Error("The CSV has an unfinished quoted field. Check the file and try again.");
  return rows;
}

function headerKey(value: string) {
  return value.toLowerCase().trim().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "");
}

const aliases: Record<string, string[]> = {
  title: ["title", "name", "product_name", "product", "item_name"],
  description: ["description", "body", "body_html", "details", "product_description"],
  category: ["category", "type", "product_type", "collection"],
  price: ["price", "variant_price", "regular_price", "amount"],
  currency: ["currency", "currency_code"],
  target_market: ["target_market", "market", "country", "location"],
  checkout_url: ["checkout_url", "product_url", "url", "link", "permalink", "handle_url"],
  image_url: ["image_url", "image", "image_src", "image_link", "featured_image"]
};

export default function ImportClient() {
  const router = useRouter();
  const [csv, setCsv] = useState("");
  const [market, setMarket] = useState("Global");
  const [defaultCurrency, setDefaultCurrency] = useState("NGN");
  const [userId, setUserId] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");

  useEffect(() => {
    getSupabaseBrowserClient().auth.getUser().then(({ data }) => {
      if (!data.user) router.replace("/auth");
      else setUserId(data.user.id);
    }).catch(() => router.replace("/auth"));
  }, [router]);

  const rows = useMemo<ImportedRow[]>(() => {
    if (!csv.trim()) return [];
    try {
      const matrix = parseCsv(csv);
      if (matrix.length < 2) return [];
      if (matrix.length > 101) throw new Error("This importer accepts up to 100 product rows at a time. Split the CSV into smaller files so no products are silently skipped.");
      const headers = matrix[0].map(headerKey);
      const indexFor = (field: string) => headers.findIndex(header => aliases[field].includes(header));
      const indexes = Object.fromEntries(Object.keys(aliases).map(field => [field, indexFor(field)])) as Record<string, number>;
      if (indexes.title < 0) throw new Error("A title or product-name column is required.");
      return matrix.slice(1).map((cells, i) => {
        const get = (field: string) => indexes[field] >= 0 ? (cells[indexes[field]] || "").trim() : "";
        const title = get("title");
        const description = get("description");
        const rawPrice = get("price").replace(/[,\s]/g, "").replace(/[^0-9.\-]/g, "");
        const price = rawPrice ? Number(rawPrice) : null;
        const currency = (get("currency") || defaultCurrency).toUpperCase().slice(0, 3);
        const checkout = get("checkout_url");
        const image = get("image_url");
        let error: string | null = null;
        if (!title || title.length < 3) error = "Add a product title.";
        else if (!description || description.length < 10) error = "Add a description of at least 10 characters.";
        else if (rawPrice && (!Number.isFinite(price) || (price as number) < 0)) error = "Price must be a valid non-negative number.";
        else if (checkout && !/^https?:\/\//i.test(checkout)) error = "Checkout link must start with http:// or https://.";
        else if (image && !/^https:\/\//i.test(image)) error = "Image link must start with https://.";
        return {
          rowNumber: i + 2, title, description, category: get("category") || "General",
          price, currency, target_market: get("target_market") || market,
          checkout_url: checkout || null, image_url: image || null, error
        };
      });
    } catch (error) {
      return [{ rowNumber: 0, title: "", description: "", category: "", price: null, currency: defaultCurrency, target_market: market, checkout_url: null, image_url: null, error: error instanceof Error ? error.message : "Could not read this CSV." }];
    }
  }, [csv, market, defaultCurrency]);

  const validRows = rows.filter(row => row.rowNumber > 0 && !row.error);
  const invalidRows = rows.filter(row => row.rowNumber > 0 && row.error);
  const parseError = rows.find(row => row.rowNumber === 0)?.error;

  async function readFile(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setMessage("Choose a .csv file."); return;
    }
    if (file.size > 1_000_000) { setMessage("Keep the CSV under 1 MB for this import."); return; }
    setLoading(true); setMessage("");
    try { setCsv(await file.text()); setFileName(file.name); }
    catch { setMessage("Could not read that file. Try saving it as a standard CSV."); }
    finally { setLoading(false); }
  }

  async function importRows() {
    if (!userId || !validRows.length) return;
    setBusy(true); setMessage("");
    try {
      const payload = validRows.map(row => ({
        seller_id: userId, title: row.title, description: row.description,
        category: row.category, price: row.price, currency: row.price === null ? null : row.currency,
        target_market: row.target_market, checkout_url: row.checkout_url,
        image_url: row.image_url, status: "draft"
      }));
      const { error } = await getSupabaseBrowserClient().from("listings").insert(payload);
      if (error) throw error;
      setMessage(`${payload.length} offers imported as drafts. Review and publish them from your workspace.`);
      setCsv(""); setFileName("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The import could not be completed.");
    } finally { setBusy(false); }
  }

  return <main className="dashShell">
    <nav className="nav workspaceNav">
      <a className="brand" href="/">VANTORA<span className="brandMark">✦</span></a>
      <div className="workspaceNavActions"><a className="textLink" href="/dashboard">Back to workspace ↗</a></div>
    </nav>
    <section className="dashIntro">
      <span className="eyebrow">CATALOGUE IMPORT</span>
      <h1>Bring your products into VANTORA.</h1>
      <p>Import a CSV exported from Shopify, WooCommerce, or another store platform. You can also prepare a simple CSV for Selar or any website catalogue.</p>
    </section>
    <section className="dashGrid">
      <div className="dashPanel">
        <h2>Upload or paste a CSV</h2>
        <p className="finePrint">Your products are imported as drafts. Nothing is published until you review and publish it.</p>
        <label className="stackForm">Choose CSV file
          <input type="file" accept=".csv,text/csv" disabled={loading || busy} onChange={event => void readFile(event.target.files?.[0])}/>
        </label>
        {fileName && <p className="finePrint">Selected: {fileName}</p>}
        <label className="stackForm">Or paste CSV content
          <textarea rows={9} value={csv} onChange={event => { setCsv(event.target.value); setFileName(""); }} placeholder="title,description,category,price,currency,target_market,checkout_url,image_url&#10;Example product,Describe what it is...,Accessories,25,USD,Global,https://your-store.com/product,https://your-store.com/image.jpg"/>
        </label>
        <div className="requestBudgetFields">
          <label>Default market<input value={market} onChange={event => setMarket(event.target.value)} maxLength={80}/></label>
          <label>Default currency<input value={defaultCurrency} onChange={event => setDefaultCurrency(event.target.value.toUpperCase().slice(0,3))} maxLength={3}/></label>
        </div>
        <p className="finePrint">Required columns: title and description. Optional columns: category, price, currency, target_market, checkout_url and image_url. Header names such as product_name, body_html, product_type and product_url are also recognised.</p>
        {parseError && <p className="formMessage" role="alert">{parseError}</p>}
        {csv.trim() && !parseError && <p className="formMessage" role="status">{validRows.length} ready to import · {invalidRows.length} need attention · maximum 100 rows per import.</p>}
        {invalidRows.slice(0,5).map(row=><p className="finePrint" key={row.rowNumber}>Row {row.rowNumber}: {row.error}</p>)}
        {message && <p className="formMessage" role="status">{message}</p>}
        <button className="primaryButton" type="button" disabled={busy || !validRows.length || !!parseError || !userId} onClick={() => void importRows()}>{busy ? "Importing…" : `Import ${validRows.length} draft offers`}</button>
      </div>
      <div className="dashPanel">
        <h2>Preview</h2>
        {!validRows.length && !invalidRows.length ? <p className="emptyState">Your product preview will appear here.</p> :
          <div className="activityItem">
            {rows.filter(row => row.rowNumber > 0).slice(0,8).map(row=><article key={row.rowNumber} className="activityItem">
              <strong>{row.title || `CSV row ${row.rowNumber}`}</strong>
              <span>{row.category || "General"} · {row.target_market}</span>
              {row.price !== null && <small>{row.currency} {row.price.toLocaleString()}</small>}
              {row.error ? <small>{row.error}</small> : <small>Ready as draft</small>}
            </article>)}
            {rows.length > 8 && <p className="finePrint">Showing the first 8 rows.</p>}
          </div>}
      </div>
    </section>
  </main>;
}
