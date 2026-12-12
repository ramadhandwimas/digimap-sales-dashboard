"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import {
  LABELS_PER_VARIANT,
  PO_DASHBOARD_URL,
  TOM_JERRY_VARIANTS,
  tomJerryProductDownload,
} from "@/lib/tom-jerry-labels";
import { LOCAL_LABEL_VARIANTS, localLabelPeriod, productLabelText, isExtraLabelFamily, type LocalLabelFamily } from "@/lib/tom-jerry-m238-catalog";
import TomJerryPrintPreview from "./tom-jerry-print-preview";
import styles from "./tom-jerry-labels.module.css";

type Family = "18" | LocalLabelFamily;
const phoneFamilies = ["18", "17", "16", "15", "duo"] as const;
const productKinds = [
  { value: "iphone", name: "iPhone" },
  { value: "ipad", name: "iPad" },
  { value: "watch", name: "Apple Watch" },
  { value: "macbook", name: "MacBook" },
] as const;
type PhoneFamily = typeof phoneFamilies[number];
type ProductKind = typeof productKinds[number]["value"];
const familyName = (family: Family) => ({ ipad: "iPad", watch: "Apple Watch", macbook: "MacBook", duo: "iPhone Duo" } as Partial<Record<Family, string>>)[family] ?? `iPhone ${family} Series`;
const optionText = (item: {model: string; storage: string; color: string}, includeModel: boolean) =>
  [includeModel ? item.model : "", item.storage, item.color].filter(Boolean).join(" · ");

export default function TomJerryLabels() {
  const [family, setFamily] = useState<Family>("18");
  const [lastPhone, setLastPhone] = useState<PhoneFamily>("18");
  const [model, setModel] = useState("");
  const [selection, setSelection] = useState(TOM_JERRY_VARIANTS[0].id);
  const [sampleId, setSampleId] = useState("");
  const [month, setMonth] = useState("2026-10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  const extra = isExtraLabelFamily(family);
  const familyVariants = family === "18" ? TOM_JERRY_VARIANTS : LOCAL_LABEL_VARIANTS.filter(v => v.family === family);
  const models = extra ? [...new Set(familyVariants.map(v => v.model))] : [];
  const variants = model ? familyVariants.filter(v => v.model === model) : familyVariants;
  const variant = variants.find(item => item.id === selection);
  const all = selection === "all";
  const sample = all ? (variants.find(item => item.id === sampleId) ?? variants[0]) : variant;
  const href = family === "18" ? tomJerryProductDownload(selection, month) : null;
  const period = family === "18" && !href ? null : localLabelPeriod(month);

  function changeFamily(next: Family) {
    setFamily(next);
    if (!isExtraLabelFamily(next)) setLastPhone(next);
    setSampleId("");
    const first = next === "18" ? TOM_JERRY_VARIANTS[0] : LOCAL_LABEL_VARIANTS.find(v => v.family === next);
    setModel(isExtraLabelFamily(next) ? first?.model ?? "" : "");
    setSelection(first?.id ?? "");
    setMonth(next === "18" ? "2026-10" : new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(new Date()));
    setFile(null);
    setError("");
  }

  function changeModel(next: string) {
    setModel(next);
    setSampleId("");
    setSelection(familyVariants.find(v => v.model === next)?.id ?? "");
    setFile(null);
    setError("");
  }

  async function prepareDownload() {
    if (family === "18" || !period || busy) return;
    setBusy(true);
    setError("");
    try {
      const { createLocalLabelDownload } = await import("@/lib/tom-jerry-local-labels");
      const { bytes, name, mime } = await createLocalLabelDownload(family, selection, month, model || undefined);
      const blob = new Blob([Uint8Array.from(bytes)], { type: mime });
      setFile({ url: URL.createObjectURL(blob), name });
    } catch {
      setError("File belum berhasil dibuat. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return <div className={styles.grid}>
    <section className={styles.card} aria-labelledby="tom-jerry-product">
      <p className={styles.eyebrow}>LABEL PRODUK</p>
      <h2 id="tom-jerry-product">Tom &amp; Jerry No.110</h2>
      <p>Pilih satu varian untuk Word atau semua varian dalam pilihan untuk ZIP. Setiap file berisi {LABELS_PER_VARIANT} label.</p>
      <div className={styles.fields}>
        <label>Jenis produk
          <select value={extra ? family : "iphone"} disabled={busy} onChange={event => {
            const kind = event.target.value as ProductKind;
            changeFamily(kind === "iphone" ? lastPhone : kind);
          }}>
            {productKinds.map(item => <option key={item.value} value={item.value}>{item.name}</option>)}
          </select>
        </label>
        {!extra && <label>Seri iPhone
          <select value={family} disabled={busy} onChange={event => changeFamily(event.target.value as PhoneFamily)}>
            {phoneFamilies.map(item => <option key={item} value={item}>{familyName(item)}</option>)}
          </select>
        </label>}
        {extra && <label>Model
          <select value={model} disabled={busy} onChange={event => changeModel(event.target.value)}>
            {models.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>}
        <label>Varian produk
          <select value={selection} disabled={busy} onChange={event => {setSelection(event.target.value); setFile(null); setError("");}}>
            <option value="all">Semua varian ({variants.length})</option>
            {variants.map(item =>
              <option key={item.id} value={item.id}>{optionText(item, !extra)}</option>,
            )}
          </select>
        </label>
        <label>Periode label
          <input type="month" min={family === "18" ? "2026-01" : "2000-01"} max={family === "18" ? "2026-12" : "2099-12"} value={month} disabled={busy} onChange={event => {setMonth(event.target.value); setFile(null); setError("");}}/>
        </label>
      </div>
      {all && <div className={styles.fields}>
        <p>ZIP berisi {variants.length} file Word. Preview menampilkan satu varian per lembar.</p>
        <label>Varian untuk preview
          <select value={sample?.id ?? ""} onChange={event => setSampleId(event.target.value)}>
            {variants.map(item => <option key={item.id} value={item.id}>{optionText(item, !extra)}</option>)}
          </select>
        </label>
      </div>}
      {sample && period && <TomJerryPrintPreview lines={productLabelText(sample, period)}/>}
      {error && <p role="alert">{error}</p>}
      {file ? <a className={styles.button} href={file.url} download={file.name}><Download size={18} aria-hidden="true"/>{all ? "Unduh ZIP semua varian" : "Unduh Word"}</a>
        : href ? <a className={styles.button} href={href} referrerPolicy="no-referrer"><Download size={18} aria-hidden="true"/>{all ? "Unduh ZIP semua varian" : "Unduh Word"}</a>
          : family !== "18" && period ? <button className={styles.button} type="button" onClick={() => void prepareDownload()} disabled={busy} aria-busy={busy}><Download size={18} aria-hidden="true"/>{busy ? "Menyiapkan file…" : all ? "Siapkan ZIP semua varian" : "Siapkan Word"}</button>
            : <p role="status">Pilih periode yang valid untuk mengunduh label.</p>}
    </section>
    <p className={styles.note}>Label iPhone 18 memakai file dari <a href={PO_DASHBOARD_URL} target="_blank" rel="noreferrer">iPhone 18 PO</a>; varian lain memakai format No.110 yang sama. Untuk cetak, ikuti ukuran kertas pada dokumen dan pilih skala 100% (Actual Size), bukan Fit to Page.</p>
  </div>;
}
