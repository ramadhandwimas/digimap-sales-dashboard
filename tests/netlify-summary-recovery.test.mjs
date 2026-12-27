import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
function load(file,mods={}){
 const module={exports:{}},code=ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports","process",code)(n=>n in mods?mods[n]:require(n),module,module.exports,{env:{GOOGLE_SERVICE_ACCOUNT_EMAIL:"fixture",GOOGLE_PRIVATE_KEY:"fixture"}});return module.exports;
}
const response={json:(data,options={})=>new Response(JSON.stringify(data),{status:options.status||200,headers:options.headers})};
const day="2026-12-23",req=(p="")=>({nextUrl:new URL("https://example.invalid/api/daily-summary-fast?from=2026-12-01&to="+day+"&mode=monthly"+p)});
const raw=[day,"fixture","Fixture","I-1","SKU","iPhone","iPhone",2,1000,"IPHONE","APPLE","","DEVICES","","","M238"];
const sanitize=load("lib/m238-sales-sanitize.ts");
const target={dailyTargetFromConfig:()=>({amount:100})};
test("Summary skips Focus lookup; full Focus view still fetches it",async()=>{
 let focusCalls=0,reads=0;
 const route=load("app/api/daily-summary-fast/route.ts",{
  "@/lib/daily-target-plan":target,"next/server":{NextResponse:response},
  "@/lib/google-sheets":{getGoogleSheetRequestCount:()=>reads,getSheetRanges:async(_id,ranges)=>{reads++;return ranges.length>1?[[raw],[]]:[[[day,5]]]}},
  "@/lib/m238-daily-summary-focus":{getDailySummaryFocus:async()=>{focusCalls++;throw Error("429")}},
 });
 const a=await (await route.GET(req("&focus=0"))).json();
 assert.equal(focusCalls,0);assert.equal(a.summary.totalSales,1000);assert.equal(a.summary.traffic,5);
 const b=await (await route.GET(req())).json();
 assert.equal(focusCalls,1);assert.equal(b.summary.totalSales,a.summary.totalSales);assert.ok(b.focusWarning);
});
test("Adjusted summary reuses verified daily targets; stale fallback is exact-range and timestamped",async()=>{
 let configReads=0,fail=false;
 const base={from:"2026-12-01",to:day,summary:{target:300},dailyRows:[{date:day,target:100,traffic:5,totalSales:1200}],breakdown:{},generatedAt:"2026-12-23T15:00:00Z"};
 const route=load("app/api/daily-summary-fast-fixed/route.ts",{
  "next/server":{NextResponse:response},"@/lib/daily-target-plan":target,
  "@/lib/google-sheets":{getSheetRanges:async()=>{configReads++;return [[]]}},
  "@/app/api/daily-summary-fast/route":{GET:async()=>fail?response.json({error:"429"},{status:500}):response.json(base)},
  "@/lib/m238-sales-sanitize":sanitize,
  "@/lib/auth-session":{},"@/lib/m238-sf-intraday-source":{},"@/lib/m238-summary-traffic":{},
  "@/lib/m238-sales-source-cache":{getCachedSalesSource:async()=>{if(fail)throw Error("429");return {dataCopas:[sanitize.parseSalesRow(raw)]}}},
 });
 const first=await route.GET(req("&focus=0")),data=await first.json();
 assert.equal(data.summary.totalSales,1000);assert.equal(data.dailyRows[0].target,100);assert.equal(configReads,0);
 fail=true;
 const stale=await route.GET(req("&focus=0&refresh=1")),saved=await stale.json();
 assert.equal(stale.headers.get("x-m238-cache"),"STALE");assert.equal(saved.summary.totalSales,1000);assert.equal(saved.generatedAt,data.generatedAt);assert.ok(saved.staleWarning);
 const noFocusCache=await route.GET(req("&refresh=1"));assert.equal(noFocusCache.status,500);
 const anotherRange=await route.GET({nextUrl:new URL("https://example.invalid/api/daily-summary-fast?from=2026-11-01&to=2026-11-30&mode=monthly&focus=0")});assert.equal(anotherRange.status,500);
});
test("Mobile Summary waits for the server and shows only its own error",()=>{
 const src=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 assert.match(src,/scope:"summary",timeoutMs:30000,retries:0/);
 assert.match(src,/loadSummary\(false,salesMode==="lob",salesMode==="summary"\)/);
 assert.match(src,/const sequence=\+\+summaryRequest.current,isCurrent/);
 assert.match(src,/error&&\(tab==="home"\|\|tab==="team"\|\|tab==="report"\)/);
 assert.match(src,/if\(tab==="home"\|\|tab==="team"\|\|tab==="report"\)void loadOverview/);
});
