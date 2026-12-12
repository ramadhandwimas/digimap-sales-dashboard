"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import {
  LABELS_PER_VARIANT,
  PO_DASHBOARD_URL,
  PO_INVOICE_LABEL_URL,
  TOM_JERRY_VARIANTS,
  tomJerryProductDownload,
} from "@/lib/tom-jerry-labels";
import styles from "./tom-jerry-labels.module.css";

export default function TomJerryLabels() {
  const [selection, setSelection] = useState(TOM_JERRY_VARIANTS[0].id);
  const [month, setMonth] = useState("2026-10");
  const variant = TOM_JERRY_VARIANTS.find(item => item.id === selection);
  const all = selection === "all";
  const href = tomJerryProductDownload(selection, month);
  const [year, mm] = month.split("-");

  return <div className={styles.grid}>
    <section className={styles.card} aria-labelledby="tom-jerry-product">
      <p className={styles.eyebrow}>LABEL PRODUK</p>
      <h2 id="tom-jerry-product">Tom &amp; Jerry No.110</h2>
      <p>Pilih satu varian untuk file Word atau semua varian untuk ZIP. Setiap file berisi {LABELS_PER_VARIANT} label.</p>
      <div className={styles.fields}>
        <label>Varian produk
          <select value={selection} onChange={event => setSelection(event.target.value)}>
            <option value="all">Semua varian ({TOM_JERRY_VARIANTS.length})</option>
            {TOM_JERRY_VARIANTS.map(item =>
              <option key={item.id} value={item.id}>{item.model} · {item.storage} · {item.color}</option>,
            )}
          </select>
        </label>
        <label>Periode label
          <input type="month" min="2026-01" max="2026-12" value={month} onChange={event => setMonth(event.target.value)}/>
        </label>
      </div>
      <div className={styles.preview} aria-live="polite">
        <span className={styles.eyebrow}>PREVIEW ISI LABEL</span>
        <b>{all ? "Semua varian" : variant?.model}</b>
        <span>{all ? `${TOM_JERRY_VARIANTS.length} file Word dalam satu ZIP` : `${variant?.storage} · ${variant?.color}`}</span>
        <small>{href ? `${mm}/${year}` : "Pilih bulan di tahun 2026"}</small>
      </div>
      {href
        ? <a className={styles.button} href={href} referrerPolicy="no-referrer"><Download size={18} aria-hidden="true"/>{all ? "Unduh ZIP semua varian" : "Unduh Word"}</a>
        : <p role="status">Pilih periode yang valid untuk mengunduh label.</p>}
    </section>
    <section className={styles.card} aria-labelledby="tom-jerry-invoice">
      <p className={styles.eyebrow}>LABEL INVOICE PO</p>
      <h2 id="tom-jerry-invoice">3 Digit Terakhir Invoice</h2>
      <p>Untuk PO iPhone 18 tahun 2026 di Digimap PIM 2 (M238, termasuk M996). Jumlah label mengikuti jumlah unit di data PO.</p>
      <div className={styles.preview}><small>Contoh: invoice berakhiran 007, qty 2</small><b>007 · 007</b></div>
      <a className={styles.button} href={PO_INVOICE_LABEL_URL} referrerPolicy="no-referrer"><Download size={18} aria-hidden="true"/>Unduh label invoice M238</a>
    </section>
    <p className={styles.note}>File dibuat oleh <a href={PO_DASHBOARD_URL} target="_blank" rel="noreferrer">iPhone 18 PO</a> dengan format aslinya. Untuk cetak, ikuti ukuran kertas pada dokumen dan pilih skala 100% (Actual Size), bukan Fit to Page.</p>
  </div>;
}
