import JSZip from "jszip";
import { TOM_JERRY_WORD_BASE64 } from "./tom-jerry-word-template";

import { LOCAL_LABEL_VARIANTS, localLabelPeriod, productLabelText, isExtraLabelFamily, type LocalLabelVariant, type LocalLabelFamily } from "./tom-jerry-m238-catalog";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const wordXml = "word/document.xml";
const safeName = (s: string) => s.replace(/[^a-z0-9]+/gi, "_").replace(/_$/, "");
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function documentFor(variant: LocalLabelVariant, period: string) {
  const doc = await JSZip.loadAsync(TOM_JERRY_WORD_BASE64, { base64: true });
  const xml = await doc.file(wordXml)?.async("string");
  if (!xml) throw Error("Format label Word tidak ditemukan.");
  const lines = productLabelText(variant, period);
  doc.file(wordXml, xml
    .replaceAll("__LABEL_MODEL__", escapeXml(lines[0]))
    .replaceAll("__LABEL_COLOR__", escapeXml(lines[1]))
    .replaceAll("__LABEL_MONTH__", lines[2]));
  return { name: `Label_${safeName([variant.model, variant.storage, variant.color].join(" "))}_TomJerry110.docx`, bytes: await doc.generateAsync({ type: "uint8array", compression: "DEFLATE" }) };
}

export async function createLocalLabelDownload(family: LocalLabelFamily, id: string, month: string, model?: string) {
  const period = localLabelPeriod(month);
  if (!period) throw Error("Pilih periode label yang valid.");
  const extra = isExtraLabelFamily(family);
  if (extra && id === "all" && !model) throw Error("Pilih model sebelum mengunduh ZIP.");
  const variants = LOCAL_LABEL_VARIANTS.filter(v => v.family === family && (!model || v.model === model) && (id === "all" || v.id === id));
  if (!variants.length) throw Error("Varian tidak ditemukan.");
  if (id !== "all") return { ...await documentFor(variants[0], period), mime: DOCX };
  const zip = new JSZip();
  for (const variant of variants) {
    const { name, bytes } = await documentFor(variant, period);
    zip.file(name, bytes);
  }
  return { name: `TomJerry110_${extra ? safeName(model ?? "") : "iPhone_" + (family === "duo" ? "Duo" : family)}_${month}.zip`, bytes: await zip.generateAsync({ type: "uint8array" }), mime: "application/zip" };
}
