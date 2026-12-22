"use client";

import { useState } from "react";
import { LABEL_BOXES, LABEL_PAGE } from "@/lib/tom-jerry-preview-layout";
import styles from "./tom-jerry-labels.module.css";

type Props = { lines: readonly [string, string, string] };

export default function TomJerryPrintPreview({ lines }: Props) {
  const [wholeSheet, setWholeSheet] = useState(false);
  const { width, height } = LABEL_PAGE;
  return <figure className={styles.labelFigure}>
    <figcaption className={styles.figureHeader}>
      <div><b>Preview cetak No.110</b><small>{LABEL_BOXES.length} stiker per lembar · garis bantu hanya di preview</small></div>
      <button type="button" className={styles.viewToggle} aria-expanded={wholeSheet} onClick={() => setWholeSheet(value => !value)}>
        {wholeSheet ? "Lihat satu stiker" : "Lihat satu lembar"}
      </button>
    </figcaption>
    {wholeSheet ? (
      <div className={styles.paper} role="img" aria-label={`Lembar No.110, ${LABEL_BOXES.length} stiker: ${lines.join(", ")}`} style={{ aspectRatio: `${width} / ${height}` }}>
        {LABEL_BOXES.map(({ x, y, w, h }) => <div key={`${x}:${y}`} className={styles.paperLabel} data-preview-sticker aria-hidden="true" style={{
          left: `${x / width * 100}%`, top: `${y / height * 100}%`, width: `${w / width * 100}%`, height: `${h / height * 100}%`,
        }}>{lines.map((line, index) => <span key={index}>{line}</span>)}</div>)}
      </div>
    ) : <div className={styles.sampleMat}>
      <div className={styles.sampleLabel} aria-label="Contoh satu stiker yang diperbesar" data-preview-sticker>
        {lines.map((line, index) => <span key={index}>{line}</span>)}
      </div>
    </div>}
  </figure>;
}
