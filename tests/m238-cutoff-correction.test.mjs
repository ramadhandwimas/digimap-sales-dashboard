import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const req=createRequire(import.meta.url);
function load(path,overrides={}){const src=fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const m={exports:{}};new Function("require","module","exports",js)(id=>id in overrides?overrides[id]:req(id),m,m.exports);return m.exports}
const inv=load("lib/copas-invoices.ts"),{planExactCorrection}=load("lib/m238-cutoff-correction.ts",{"./copas-invoices":inv});
const row=(qty,amount=150000)=>["2026-12-02","DEMO100","Demo","DEMO-1","DEMO-SKU","Accessory","",qty,amount,"","","","","","","M238","Digimap"];
const input={date:"2026-12-02",store:"M238",staffId:"DEMO100",invoice:"DEMO-1",article:"DEMO-SKU",qty:2,amount:150000,evidence:"POS-REF-1"};
const no=()=>false;
test("qty correction accepts actual RAW quantity despite inferred SPW",()=>{const old=row(1);const p=planExactCorrection(input,[old],[row(2)],[row(1)],no);assert.equal(p.before.qty,1);assert.equal(p.after.qty,2);assert.equal(old[7],1);assert.equal(p.rowNumber,2);assert.notEqual(p.planId,planExactCorrection({...input,evidence:"POS-REF-2"},[old],[row(2)],[row(1)],no).planId)});
test("nominal correction needs both RAW and SPW equal to verified POS",()=>{assert.equal(planExactCorrection(input,[row(2,140000)],[row(2)],[row(2)],no).after.amount,150000);assert.throws(()=>planExactCorrection(input,[row(2,140000)],[row(2)],[row(1)],no),/nominal/i)});
test("ambiguity, source mismatch, archived and already correct rejected",()=>{assert.throws(()=>planExactCorrection(input,[row(1),row(1)],[row(2)],[row(1)],no));assert.throws(()=>planExactCorrection(input,[row(1)],[row(1)],[row(2)],no));assert.throws(()=>planExactCorrection(input,[row(1)],[row(2)],[row(2)],()=>true));assert.throws(()=>planExactCorrection(input,[row(2)],[row(2)],[row(2)],no))});
test("correction endpoint never writes via preview and uses one archived batch",()=>{const src=fs.readFileSync(new URL("../app/api/cutoff-correction/route.ts",import.meta.url),"utf8");assert.match(src,/if\(isLoginDesignPreview\(\)/);assert.match(src,/isStoreSpv\(session.nik/);assert.match(src,/if\(body.action==="preview"\)return json\(publicPlan\)/);assert.match(src,/appendCells/);assert.match(src,/requests.push\(unlock\(copasOwner\)\)/);assert.equal((src.match(/sheetRequestOnce\(COPAS_ID,":batchUpdate"/g)||[]).length,1);assert.match(src,/valueRenderOption=FORMULA/);assert.match(src,/VERCEL_ENV==="production"/);assert.match(src,/readExchangeState\(creds\)/);assert.match(src,/state\.details\.some/);assert.match(src,/state\.legacy\.some/);assert.ok(src.indexOf("spwOwner=\"\"}catch")<src.indexOf("await refreshDailySummaryPeriods"));assert.match(src,/if\(body.planId!==plan.planId\)/)});
