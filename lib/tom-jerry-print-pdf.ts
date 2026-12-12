import { LABEL_BOXES, LABEL_PAGE } from "./tom-jerry-preview-layout";
import { TOM_JERRY_VARIANTS, tomJerryLabelText, tomJerryProductDownload } from "./tom-jerry-labels";
import { LOCAL_LABEL_VARIANTS, localLabelPeriod } from "./tom-jerry-m238-catalog";

export function resolveTomJerryPrint(variantId: string, month: string) {
  const period = localLabelPeriod(month);
  const po = TOM_JERRY_VARIANTS.find(v => v.id === variantId);
  const variant = po ?? LOCAL_LABEL_VARIANTS.find(v => v.id === variantId);
  if (!period || !variant || (po && !tomJerryProductDownload(variant.id, month))) return null;
  const filename = [variant.model, variant.storage, variant.color, month].join("_").replace(/[^a-z0-9_-]/gi, "_");
  return { lines: tomJerryLabelText(variant.model, variant.storage, variant.color, period), filename: `TomJerry110_${filename}.pdf` };
}

const pt = (twips: number) => twips / 20;
const n = (value: number) => value.toFixed(3);
const pdfText = (value: string) => value.replace(/[^ -~]/g, "?").replace(/[\\()]/g, c => "\\" + c);

export function renderTomJerryPrintPdf(lines: readonly [string, string, string]): string {
  // PDF base fonts keep the print route small and avoid font/embed work on each request.
  const widths: Record<string, number> = { " ":278, I:278, J:556, L:611, M:833, T:611, W:944, F:611, r:389, i:278, l:278, m:889, w:778, t:333 };
  const extent = (line: string) => Array.from(line).reduce((sum, c) => sum + (widths[c] ?? (/\d/.test(c) ? 556 : /[a-z]/.test(c) ? 620 : 778)), 0) / 1000;
  const stream = LABEL_BOXES.map(box => lines.map((line, i) => {
    const x = pt(box.x + 139);
    const y = pt(LABEL_PAGE.height - box.y - box.h / 2) + 6.4 - i * 7.35;
    const fontSize = Math.min(6.5, pt(box.w - 278) / Math.max(extent(line), 1));
    return `BT /F1 ${n(fontSize)} Tf 1 0 0 1 ${n(x)} ${n(y)} Tm (${pdfText(line)}) Tj ET\n`;
  }).join("")).join("");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(LABEL_PAGE.width)} ${pt(LABEL_PAGE.height)}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const start = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return start;
  });
  const xref = body.length;
  body += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  return body + `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}
