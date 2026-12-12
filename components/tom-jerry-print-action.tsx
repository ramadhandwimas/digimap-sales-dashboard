"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { LABEL_BOXES } from "@/lib/tom-jerry-preview-layout";
import styles from "./tom-jerry-labels.module.css";

const mm = (twips: number) => `${twips * 25.4 / 1440}mm`;

export default function TomJerryPrintAction({ lines, busy }: { lines: readonly [string, string, string]; busy: boolean }) {
  const target = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const reset = () => { target.current?.removeAttribute("data-print-active"); };
    window.addEventListener("afterprint", reset);
    return () => window.removeEventListener("afterprint", reset);
  }, []);

  function print() {
    if (!target.current || busy) return;
    target.current.setAttribute("data-print-active", "");
    window.print();
  }

  return <>
    <button type="button" className={styles.printButton} onClick={print} disabled={!mounted || busy}>
      <Printer size={18} aria-hidden="true"/> Print stiker
    </button>
    {mounted && createPortal(
      <div className={styles.printSurface} ref={target} aria-hidden="true">
        {LABEL_BOXES.map(({ x, y, w, h }) =>
          <div className={styles.printSticker} data-print-sticker key={`${x}:${y}`}
            style={{ left: mm(x), top: mm(y), width: mm(w), height: mm(h) }}>
            {lines.map((value, i) => <span key={i}>{value}</span>)}
          </div>,
        )}
      </div>, document.body,
    )}
  </>;
}
