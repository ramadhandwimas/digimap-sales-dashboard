import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url),read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const source=read("components/daily-sales-alerts.tsx"),mobile=read("components/mobile-dashboard-app.tsx"),route=read("app/api/daily-fast/route.ts");
const mod={exports:{}};
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
new Function("require","module","exports",code)(id=>id==="@/lib/daily-focus-report"||id==="@/lib/m238-report-kpis"||id==="@/lib/m238-intraday-traffic"?{}:require(id),mod,mod.exports);
const {fetchDailyShare}=mod.exports,date="2026-12-10";
test("successive Share taps read the new same-day payload, never a client snapshot",async()=>{
 const original=global.fetch,urls=[];
 global.fetch=async(url,opts)=>{
  urls.push(url);assert.equal(opts.cache,"no-store");
  return Response.json({date,staff:[],total:{amount:urls.length===1?123000:456000}});
 };
 try{assert.equal((await fetchDailyShare(date)).total.amount,123000);assert.equal((await fetchDailyShare(date)).total.amount,456000)}
 finally{global.fetch=original}
 assert.deepEqual(urls,Array(2).fill("/api/daily-fast?date=2026-12-10&share=1"));
});
test("Share refuses wrong-date, invalid, unavailable and missing-roster responses",async()=>{
 const original=global.fetch;
 try{
  for(const response of [Response.json({date:"2026-12-09",staff:[],total:{amount:123}}),Response.json({date,staff:[],total:{amount:0},fastSource:"fixed-error-no-roster"}),Response.json({date,staff:[],total:{}}),new Response("Unavailable",{status:503})]){
   global.fetch=async()=>response;
   await assert.rejects(()=>fetchDailyShare(date),/terbaru/);
  }
 }finally{global.fetch=original}
});
test("all three mobile formats prepare before a separate native share tap, and preview is invalidatable",()=>{
 const build=mobile.slice(mobile.indexOf("const shareDailyKind="),mobile.indexOf("  return ",mobile.indexOf("const shareDailyKind=")));
 assert.doesNotMatch(build,/navigator\.share|cachedJson|Promise\.resolve\(daily\)/);
 assert.match(build,/reports\.fetchDailyShare\(date\)/);
 assert.match(build,/epoch!==photoEpoch\.current/);
 assert.match(mobile,/window\.addEventListener\("m238:data-activity",clearDailyPhoto\)/);
 assert.match(mobile,/dailyPhoto&&photoIsCurrent/);
 assert.match(route,/fallbackRequest=readCommitted\?liveRequest\(\):req/);
 assert.match(route,/readSnapshot=readCommitted\?getSheetRangesFresh:getSheetRanges/);
 assert.match(route,/snapshot=fresh\?null:readSnapshot\(/);
});
