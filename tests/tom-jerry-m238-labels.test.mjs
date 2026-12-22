import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import ts from "typescript";

const req = createRequire(import.meta.url);
function load(path, deps = {}) {
  const source = readFileSync(new URL(`../${path}.ts`, import.meta.url), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", output)(k => deps[k] ?? req(k), module, module.exports);
  return module.exports;
}
const template = load("lib/tom-jerry-word-template");
const print = load("lib/tom-jerry-labels");
const lob = load("lib/tom-jerry-lob-catalog");
const catalog = load("lib/tom-jerry-m238-catalog", {"./tom-jerry-labels": print, "./tom-jerry-lob-catalog": lob});
const { createLocalLabelDownload } = load("lib/tom-jerry-local-labels", { "./tom-jerry-m238-catalog": catalog, "./tom-jerry-word-template": template, "./tom-jerry-labels": print });
const word = async zip => await zip.file("word/document.xml").async("string");
const modelCounts = { "17":37,"16":64,"15":30,duo:8,ipad:420,watch:194,macbook:187 };

test("Device Pricelist catalog has unique verified variants across requested families", () => {
  const counts = Object.fromEntries(catalog.LOCAL_LABEL_FAMILIES.map(f => [f,catalog.LOCAL_LABEL_VARIANTS.filter(v => v.family === f).length]));
  assert.deepEqual(counts, modelCounts);
  assert.equal(new Set(catalog.LOCAL_LABEL_VARIANTS.map(v => v.id)).size, 940);
  assert.ok(catalog.LOCAL_LABEL_VARIANTS.some(v => v.id === "iPhone 17e|256GB|SOFT PINK"));
  assert.ok(catalog.LOCAL_LABEL_VARIANTS.some(v => v.id === "iPhone 15 Plus|128GB|GREEN"));
  assert.ok(!catalog.LOCAL_LABEL_VARIANTS.some(v => v.model === "iPhone 15 Pro"));
});

test("DOCX replaces only 81 text triplets; retains original layout and page size", async () => {
  const original = await word(await JSZip.loadAsync(template.TOM_JERRY_WORD_BASE64,{base64:true}));
  for (const [family,id,name,color] of [
    ["17","iPhone 17 Pro Max|2TB|COSMIC ORANGE","iPhone 17 PRO MAX 2TB","COSMIC ORANGE"],
    ["16","iPhone 16 Pro Max|256GB|NATURAL TITANIUM","iPhone 16 PRO MAX 256","NATURAL TITANIUM"],
    ["15","iPhone 15 Plus|128GB|GREEN","iPhone 15 PLUS 128","GREEN"],
    ["duo","iPhone Duo|2TB|STAR WHITE","iPhone DUO 2TB","STAR WHITE"],
  ]) {
    const result = await createLocalLabelDownload(family,id,"2027-01");
    const doc = await word(await JSZip.loadAsync(result.bytes));
    assert.equal(doc.split(`>${name}<`).length-1,81);
    assert.equal(doc.split(`>${color}<`).length-1,81);
    assert.equal(doc.split(">01/2027<").length-1,81);
    assert.equal(doc,original.replaceAll("__LABEL_MODEL__",name).replaceAll("__LABEL_COLOR__",color).replaceAll("__LABEL_MONTH__","01/2027"));
  }
  await assert.rejects(createLocalLabelDownload("duo","iPhone 15 Plus|128GB|GREEN","2026-12"));
  await assert.rejects(createLocalLabelDownload("duo","all","2026-13"));
});

test("Family ZIP creates just one Word file per variant selected",async()=>{
 for (const [family,count] of Object.entries(modelCounts).filter(([f]) => !catalog.isExtraLabelFamily(f))) {
  const result=await createLocalLabelDownload(family,"all","2026-12");
  const files=Object.keys((await JSZip.loadAsync(result.bytes)).files);
  assert.equal(files.length,count);
  assert.ok(files.every(name=>name.startsWith(family==="duo"?"Label_iPhone_Duo_":`Label_iPhone_${family}`)&&name.endsWith(".docx")));
 }
});


test("visual preview uses the actual document page, row heights, column widths and 81 printed locations", async () => {
 const layout = load("lib/tom-jerry-preview-layout");
 const xml = await word(await JSZip.loadAsync(template.TOM_JERRY_WORD_BASE64, { base64: true }));
 assert.match(xml, new RegExp(`<w:pgSz w:w="${layout.LABEL_PAGE.width}" w:h="${layout.LABEL_PAGE.height}"`));
 assert.match(xml, new RegExp(`<w:pgMar w:top="${layout.LABEL_PAGE.top}"[^>]*w:left="${layout.LABEL_PAGE.left}"`));
 assert.deepEqual([...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(x => +x[1]), Array.from(layout.LABEL_COLUMNS));
 assert.deepEqual([...xml.matchAll(/<w:trHeight w:val="(\d+)"/g)].map(x => +x[1]), Array.from(layout.LABEL_ROW_HEIGHTS));
 const cells = xml.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g);
 const printed = cells.flatMap((row, r) => row.match(/<w:tc[ >][\s\S]*?<\/w:tc>/g).flatMap((cell,c) => cell.includes("__LABEL_MODEL__") ? [r+"-"+c] : []));
 assert.equal(layout.LABEL_BOXES.length, 81);
 assert.deepEqual(printed,layout.LABEL_ROW_INDICES.flatMap(r=>layout.LABEL_COLUMN_INDICES.map(c=>r+"-"+c)));
 const ui = readFileSync(new URL("../components/tom-jerry-labels.tsx",import.meta.url),"utf8");
 assert.doesNotMatch(ui,/PO_INVOICE_LABEL_URL|tom-jerry-invoice|Unduh label invoice/);
});

test("M238 iPad, Watch and MacBook Word exports preserve No.110 and scope ZIP to selected model", async () => {
  const original = await word(await JSZip.loadAsync(template.TOM_JERRY_WORD_BASE64,{base64:true}));
  for (const [family, pattern] of Object.entries({ipad:/iPad Pro M5 13"/,watch:/Watch S11 42mm/,macbook:/MacBook Air M5 13.6"/})) {
    const variant = catalog.LOCAL_LABEL_VARIANTS.find(v => v.family === family && pattern.test(v.model));
    assert.ok(variant);
    const output = await createLocalLabelDownload(family,variant.id,"2026-12",variant.model);
    const xml = await word(await JSZip.loadAsync(output.bytes));
    const [model,detail,period] = catalog.productLabelText(variant,"12/2026");
    const escape = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    assert.equal(xml,original.replaceAll("__LABEL_MODEL__",escape(model)).replaceAll("__LABEL_COLOR__",escape(detail)).replaceAll("__LABEL_MONTH__",period));
    assert.equal(xml.split(">"+period+"<").length-1,81);
    const options = catalog.LOCAL_LABEL_VARIANTS.filter(v => v.family === family && v.model === variant.model);
    const zip = await createLocalLabelDownload(family,"all","2026-12",variant.model);
    assert.equal(Object.keys((await JSZip.loadAsync(zip.bytes)).files).length,options.length);
    await assert.rejects(createLocalLabelDownload(family,"all","2026-12"));
    await assert.rejects(createLocalLabelDownload(family,variant.id,"2026-12","Unrelated model"));
  }
  const ui = readFileSync(new URL("../components/tom-jerry-labels.tsx",import.meta.url),"utf8");
  for (const family of ["iPad","Apple Watch","MacBook"]) assert.match(ui,new RegExp(family));
  assert.doesNotMatch(ui,/window\.print|TomJerryPrintAction/);
});
