import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const file=name=>fs.readFileSync(new URL("../"+name,import.meta.url),"utf8");
const compiled=ts.transpileModule(file("lib/m238-sales-source-cache.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture(states){
 const m={exports:{}};let calls=0;
 const deps={
  "./exchange-detail-store":{readExchangeState:()=>states[calls++]()},
  "./exchange-detail":{adjustExchangeSales:rows=>rows,GROSS_SHEET:"Gross"},
  "@/lib/google-sheets":{getSheetRanges:async(_id,r)=>r.length===2?[[],[{date:"2026-11-09"}]]:[[]]},
  "@/lib/m238-sales-sanitize":{isValidSale:()=>true,parseSalesRow:x=>x},
 };
 new Function("require","module","exports",compiled)(id=>deps[id],m,m.exports);return {...m.exports,calls:()=>calls};
}
test("November can load while a cancelled December request never settles",async()=>{
 const f=fixture([()=>new Promise(()=>{}),async()=>({})]);
 void f.getCachedSalesSource("fixture","fixture");
 const next=await Promise.race([f.getCachedSalesSource("fixture","fixture"),new Promise((_,reject)=>setTimeout(()=>reject(new Error("wrongly joined abandoned request")),100))]);
 assert.deepEqual(next.activeDates,["2026-11-09"]);
 assert.equal(await f.getCachedSalesSource("fixture","fixture"),next);
 assert.equal(f.calls(),2);
});
test("invalidate keeps an old request from publishing stale results",async()=>{
 let settle;const f=fixture([()=>new Promise(r=>{settle=r}),async()=>({})]);
 const old=f.getCachedSalesSource("fixture","fixture");
 f.clearCachedSalesSource();
 const current=await f.getCachedSalesSource("fixture","fixture");
 settle({});await old;
 assert.equal(await f.getCachedSalesSource("fixture","fixture"),current);
});
test("mobile guards previous period results, hides previous Team numbers, and does not display the raw error",()=>{
 const mobile=file("components/mobile-dashboard-app.tsx");
 assert.match(mobile,/overviewResult\?\.url===overviewUrl\?overviewResult\.data:null/);
 assert.match(mobile,/if\(isCurrent\(\)\)\{hasMatchingData=true;setOverviewResult/);
 assert.match(mobile,/tab==="team"&&overview\?<TeamScreen/);
 assert.doesNotMatch(mobile,/loadOverview\(\)\.catch\(e=>\{if\(!cancelled\)setError\(e/);
});
