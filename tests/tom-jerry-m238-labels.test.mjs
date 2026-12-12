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
const catalog = load("lib/tom-jerry-m238-catalog");
const template = load("lib/tom-jerry-word-template");
const { createLocalLabelDownload } = load("lib/tom-jerry-local-labels", { "./tom-jerry-m238-catalog": catalog, "./tom-jerry-word-template": template });
const word = async zip => await zip.file("word/document.xml").async("string");
const modelCounts = { "17":37,"16":64,"15":30,duo:8 };

test("Device Pricelist catalog has 139 unique verified variants across requested families", () => {
  const counts = Object.fromEntries(catalog.LOCAL_LABEL_FAMILIES.map(f => [f,catalog.LOCAL_LABEL_VARIANTS.filter(v => v.family === f).length]));
  assert.deepEqual(counts, modelCounts);
  assert.equal(new Set(catalog.LOCAL_LABEL_VARIANTS.map(v => v.id)).size, 139);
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
 for (const [family,count] of Object.entries(modelCounts)) {
  const result=await createLocalLabelDownload(family,"all","2026-12");
  const files=Object.keys((await JSZip.loadAsync(result.bytes)).files);
  assert.equal(files.length,count);
  assert.ok(files.every(name=>name.startsWith(family==="duo"?"Label_iPhone_Duo_":`Label_iPhone_${family}`)&&name.endsWith(".docx")));
 }
});
