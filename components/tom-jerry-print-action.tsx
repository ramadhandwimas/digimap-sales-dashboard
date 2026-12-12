"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { LABEL_BOXES, LABEL_PAGE } from "@/lib/tom-jerry-preview-layout";
import styles from "./tom-jerry-labels.module.css";

const mm = (twips: number) => `${twips * 25.4 / 1440}mm`;
// Only the first ~163 mm contain labels. Filling the entire paper in the
// print DOM can push a blank page when Safari reserves headers/footers.
const inkHeight = Math.max(...LABEL_BOXES.map(({ y, h }) => y + h));
type PrintStyle = CSSProperties & Record<`--tj-${string}`, string>;
const active = "data-tj-native-print";

export default function TomJerryPrintAction({ lines, pdfHref }: { lines: readonly [string, string, string]; pdfHref: string }) {
  const sheet = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const pageRule = useRef<HTMLStyleElement | null>(null);
  const scrollY = useRef(0);
  const [mounted, setMounted] = useState(false);
  const [inAppMode, setInAppMode] = useState(false);

  function clearPrintMode() {
    document.body.removeAttribute(active);
    pageRule.current?.remove();
    pageRule.current = null;
  }

  useEffect(() => {
    setMounted(true);
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setInAppMode(ios && (window.matchMedia("(display-mode: standalone)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true));
    return clearPrintMode;
  }, []);

  function close() {
    clearPrintMode();
    window.scrollTo(0, scrollY.current);
    trigger.current?.focus({ preventScroll: true });
  }

  function printSelected() {
    if (!sheet.current || typeof window.print !== "function") return;
    if (!document.body.hasAttribute(active)) {
      scrollY.current = window.scrollY;
      const rule = document.createElement("style");
      rule.textContent = `@page { size: ${mm(LABEL_PAGE.width)} ${mm(LABEL_PAGE.height)}; margin: 0; }`;
      document.head.appendChild(rule);
      pageRule.current = rule;
      document.body.setAttribute(active, "");
      window.scrollTo(0, 0);
    }
    back.current?.focus({ preventScroll: true });
    // Commit the printable layout before asking Safari to snapshot the top-level page.
    sheet.current.getBoundingClientRect();
    // Keep the page mounted: some iOS browsers return before the print preview is dismissed.
    try { window.print(); } catch { /* The printable screen retains the PDF fallback. */ }
  }

  return <>
    <button type="button" ref={trigger} className={styles.printButton} onClick={printSelected} disabled={!mounted}>
      <Printer size={18} aria-hidden="true"/> Print stiker
    </button>
    <a className={styles.printFallback} href={pdfHref}>Buka PDF cetak</a>
    {inAppMode && <small className={styles.printHint}>Untuk membuka Options langsung, buka halaman ini di tab Safari, bukan dari ikon Home Screen.</small>}
    {mounted && createPortal(
      <div className={styles.nativePrintSurface} aria-label="Lembar cetak Tom & Jerry">
        <div className={styles.nativePrintToolbar}>
          <button type="button" ref={back} onClick={close}>Kembali ke Tom &amp; Jerry</button>
          <button type="button" onClick={printSelected}>Coba Print lagi</button>
          <a href={pdfHref}>Buka PDF cetak</a>
          <small>Kalau layar Options tidak muncul, coba dari tab Safari biasa atau gunakan PDF cetak.</small>
        </div>
        <div className={styles.nativePrintSheet} ref={sheet} role="img" aria-label={`${LABEL_BOXES.length} stiker: ${lines.join(", ")}`}
          style={{
            aspectRatio: `${LABEL_PAGE.width} / ${LABEL_PAGE.height}`,
            "--tj-print-width": mm(LABEL_PAGE.width),
            "--tj-ink-height": mm(inkHeight),
          } as PrintStyle}>
          {LABEL_BOXES.map(({ x, y, w, h }) =>
            <div className={styles.nativePrintSticker} data-native-sticker aria-hidden="true" key={`${x}:${y}`} style={{
              left: `${x / LABEL_PAGE.width * 100}%`, top: `${y / LABEL_PAGE.height * 100}%`,
              width: `${w / LABEL_PAGE.width * 100}%`, height: `${h / LABEL_PAGE.height * 100}%`,
              "--tj-print-top": mm(y), "--tj-print-label-height": mm(h),
            } as PrintStyle}>{lines.map((value, i) => <span key={i}>{value}</span>)}</div>,
          )}
        </div>
      </div>, document.body,
    )}
  </>;
}
