import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {createRequire} from "node:module";
const req=createRequire(import.meta.url);
function load(file,mods={}){
 const module={exports:{}},code=ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports",code)(name=>name in mods?mods[name]:req(name),module,module.exports);return module.exports;
}
const sanitize=load("lib/m238-sales-sanitize.ts"),exchange=load("lib/exchange-detail.ts",{"./copas-invoices":{}});
const state={legacy:["V-1"],history:[],details:[]};
const date="2026-12-08";
const sale=(date,inv,store="M238",amount=300)=>[date,"123456","Fixture",inv,"SKU","iPhone","","2",amount,"iPhone","Apple","","DEVICES","","",store];
const calls=[];
const read=async(_id,[range],_email,_key,col)=>{
 calls.push([range,Boolean(col)]);
 if(range.includes("SALES DASHBOARD DATA"))return col?[[["2026-12-07",date]]]:[[sale(date,"A-2","M238",750)]];
 if(col)return [[["2026-11-30","2026-12-06","2026-12-07",date,"2026-12-09"]]];
 return [[sale("2026-12-06","C-1"),sale("2026-12-07","V-1"),sale(date,"C-3","M996")]];
};
const source=load("lib/m238-daily-recovery-source.ts",{"@/lib/google-sheets":{getSheetRanges:read,getSheetRangesFresh:read},"./m238-sales-sanitize":sanitize,"./exchange-detail":exchange});
test("Sales recovery reads only the month/date slice and applies identical voucher/store/exchange rules",async()=>{
 const rows=await source.loadDailyRecoveryRows("qa","k",date,Promise.resolve(state));
 assert.deepEqual(rows.map(r=>r.invoice),["C-1"]);
 assert.deepEqual(calls.splice(0),[["'Data Copas'!A2:A50000",true],["'Data Copas'!A3:S5",false]]);
});
test("Daily fallback reads just the date from normalized SPW when present, preserving its authority",async()=>{
 const rows=await source.loadCurrentDayRows("qa","k",date,Promise.resolve(state));
 assert.equal(rows[0].amount,750);assert.deepEqual(calls.splice(0),[["'SALES DASHBOARD DATA'!A2:A65537",true],["'SALES DASHBOARD DATA'!A3:Q3",false]]);
});
test("Daily fallback can skip old invoices but not replace normalized SPW with old Copas",async()=>{
 const raw=sale(date,"V-1"), read=async(_id,[range],_e,_k,cols)=>cols?[[[date]]]:[[raw]];
 const lib=load("lib/m238-daily-recovery-source.ts",{"@/lib/google-sheets":{getSheetRanges:read},"./m238-sales-sanitize":sanitize,"./exchange-detail":exchange});
 assert.deepEqual(await lib.loadCurrentDayRows("qa","k",date,Promise.resolve(state)),[]);
});
test("Mobile Sales has an independent loading/error state with retry instead of the Home skeleton",()=>{
 const ui=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 assert.match(ui,/loading&&!overview&&\(tab==="home"\|\|tab==="team"\)/);
 assert.match(ui,/scope:"daily",timeoutMs:12000,retries:0/);
 assert.match(ui,/loadError\?<Card[\s\S]{0,420}Coba lagi/);
});
