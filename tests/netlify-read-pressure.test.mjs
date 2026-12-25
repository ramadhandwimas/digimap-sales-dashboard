import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
function load(path,deps={},env={NETLIFY:"true",GOOGLE_SERVICE_ACCOUNT_EMAIL:"fixture",GOOGLE_PRIVATE_KEY:"AA=="},extra={}){
 const mod={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(new URL("../"+path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const keys=Object.keys(extra);
 new Function("require","module","exports","process",...keys,code)(n=>n in deps?deps[n]:require(n),mod,mod.exports,{env},...keys.map(k=>extra[k]));
 return mod.exports;
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const oauth=()=>Response.json({access_token:"test"}),values=v=>Response.json({valueRanges:[{values:[[v]]}]});
const fakeCrypto={subtle:{importKey:async()=>({}),sign:async()=>new Uint8Array([1,2,3]).buffer}};
test("12 concurrent Netlify range reads make one Sheets request; real writes invalidate and strict reads remain independent",async()=>{
 let getCalls=0,writeCalls=0;const gate=deferred(),start=deferred();
 const sheets=load("lib/google-sheets.ts",{},undefined,{crypto:fakeCrypto,fetch:async(input,init)=>{
  if(String(input).includes("oauth2"))return oauth();
  if(init?.method==="POST"){writeCalls++;return Response.json({ok:true})}
  if(++getCalls===1){start.resolve();await gate.promise;return values(1)}
  return values(2);
 }});
 const tasks=Array.from({length:12},()=>sheets.getSheetRanges("source",["A1:A1"],"fixture","AA=="));
 await start.promise;gate.resolve();const replies=await Promise.all(tasks);
 assert.equal(getCalls,1);assert.ok(replies.every(r=>r[0][0][0]===1));
 await sheets.sheetRequestOnce("source",":batchUpdate","fixture","AA==",{method:"POST",body:"{}"});
 assert.deepEqual(await sheets.getSheetRanges("source",["A1:A1"],"fixture","AA=="),[[[2]]]);
 assert.equal(writeCalls,1);assert.equal(getCalls,2);
 await Promise.all([sheets.getSheetRangesFresh("source",["A1:A1"],"fixture","AA=="),sheets.getSheetRangesFresh("source",["A1:A1"],"fixture","AA==")]);
 assert.equal(getCalls,4);
});
test("429 read backoff stops repeated requests and a strict consumer never turns stale data into new live values",async()=>{
 let clock=100000,reads=0,failure=false;
 const sheets=load("lib/google-sheets.ts",{},undefined,{crypto:fakeCrypto,Date:{now:()=>clock},setTimeout:fn=>{queueMicrotask(fn);return 0},fetch:async input=>{
  if(String(input).includes("oauth2"))return oauth();
  reads++;return failure?new Response("",{status:429}):values(17);
 }});
 assert.deepEqual(await sheets.getSheetRanges("source",["A1"],"fixture","AA=="),[[[17]]]);
 failure=true;clock+=25000;
 await assert.rejects(sheets.getSheetRanges("source",["A1"],"fixture","AA==",false,true),/429/);
 const after=reads;
 await assert.rejects(sheets.getSheetRanges("source",["A1"],"fixture","AA==",false,true),/429/);
 assert.equal(reads,after);
 assert.deepEqual(await sheets.getSheetRanges("source",["A1"],"fixture","AA=="),[[[17]]]);
 assert.equal(reads,after);
 failure=false;clock+=13000;
 assert.deepEqual(await sheets.getSheetRanges("source",["A1"],"fixture","AA==",false,true),[[[17]]]);
 assert.equal(reads,after+1);
});
test("exchange report combines verified archive and details, shares a warm snapshot, never uses it for mutation",async()=>{
 let metadata=0,batches=0,generation=0,deny=false;
 class SourceError extends Error{}
 const store=load("lib/exchange-detail-store.ts",{
  "./google-sheets":{canShareNetlifyReads:()=>true,getSheetReadGeneration:()=>generation,getSheetRangesFresh:async(_id,ranges)=>{batches++;assert.equal(ranges.length,3);return [[["LEGACY"]],[["DETAIL"],["D"]],[["ARCHIVE"],["H"]]]}},
  "./copas-invoice-store":{COPAS_ID:"source",CopasInvoiceError:SourceError},
  "./exchange-archive-store":{EXCHANGE_ARCHIVE:"Archive",EXCHANGE_HEADERS:["ARCHIVE"],readExchangeSheetMetadata:async()=>{metadata++;if(deny)throw new Error("Google Sheets 429");const archive={title:"Archive",gridProperties:{rowCount:100}};return{sheets:[{title:"Detail",gridProperties:{rowCount:100}},{title:"RAW SalesPerson",gridProperties:{rowCount:100}},archive],archive}}},
  "./exchange-detail":{DETAIL_SHEET:"Detail",DETAIL_HEADERS:["DETAIL"]},"./copas-invoices":{},
 });
 const c={email:"fixture",key:"key"};
 const replies=await Promise.all(Array.from({length:12},()=>store.readExchangeState(c,{report:true})));
 assert.deepEqual(replies[0],{history:[["H"]],details:[["D"]],legacy:["LEGACY"]});
 assert.equal(metadata,1);assert.equal(batches,1);
 await store.readExchangeState(c);assert.equal(metadata,2);
 generation++;await store.readExchangeState(c,{report:true});assert.equal(metadata,3);
 generation++;deny=true;await assert.rejects(store.readExchangeState(c,{report:true}),/429/);
 await assert.rejects(store.readExchangeState(c,{report:true}),/429/);assert.equal(metadata,4);
 await assert.rejects(store.readExchangeState(c),/429/);assert.equal(metadata,5);
});
test("Netlify sales source coalesces requests across reports, and a new revision cannot reuse the old snapshot",async()=>{
 let generation=0,exchange=0,reads=0;
 const model=load("lib/m238-sales-source-cache.ts",{
  "./exchange-detail-store":{readExchangeState:async()=>{exchange++;return{}}},
  "./exchange-detail":{adjustExchangeSales:rows=>rows,GROSS_SHEET:"Gross"},
  "@/lib/google-sheets":{canShareNetlifyReads:()=>true,getSheetReadGeneration:()=>generation,getSheetRanges:async()=>{reads++;return [[{date:"2026-12-25"}],[]]}},
  "@/lib/m238-sales-sanitize":{isValidSale:()=>true,parseSalesRow:x=>x},
 });
 const results=await Promise.all(Array.from({length:12},()=>model.getCachedSalesSource("fixture","key")));
 assert.ok(results.every(x=>x===results[0]));assert.equal(exchange,1);assert.equal(reads,2);
 generation++;assert.notEqual(await model.getCachedSalesSource("fixture","key"),results[0]);assert.equal(exchange,2);
 model.clearCachedSalesSource();await model.getCachedSalesSource("fixture","key");assert.equal(exchange,3);
});
test("mobile post-write refresh is lazy and desktop retains only the matching period/mode",()=>{
 const mobile=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 assert.doesNotMatch(mobile,/Promise\.allSettled\(\[loadDaily\(true\),loadOverview\(true\),loadSummary\(true\)/);
 assert.match(mobile,/dirtyViews.current=\{daily:true,overview:true,summary:true\}/);
 const desktop=fs.readFileSync(new URL("../components/daily-summary-page.tsx",import.meta.url),"utf8");
 assert.match(desktop,/sameMode&&previous\?\.from===from&&previous\?\.to===to/);
 assert.match(desktop,/setError\(json.staleWarning/);
});

test("simultaneous Summary callers receive independent response bodies and the same verified snapshot",async()=>{
 const day="2026-12-25",raw=[day,"fixture","Fixture","I-1","SKU","iPhone","iPhone",2,1000,"IPHONE","APPLE","","DEVICES","","","M238"];
 const sanitize=load("lib/m238-sales-sanitize.ts"),response={json:(data,options={})=>new Response(JSON.stringify(data),{status:options.status||200,headers:options.headers})};
 let baseCalls=0,sourceCalls=0,generation=0,fail=false;
 const route=load("app/api/daily-summary-fast-fixed/route.ts",{
  "next/server":{NextResponse:response},"@/lib/daily-target-plan":{dailyTargetFromConfig:()=>({amount:100})},
  "@/lib/google-sheets":{canShareNetlifyReads:()=>true,getSheetReadGeneration:()=>generation,getSheetRanges:async()=>[[]]},
  "@/app/api/daily-summary-fast/route":{GET:async()=>{baseCalls++;return fail?response.json({error:"429"},{status:503}):response.json({from:"2026-12-01",to:day,summary:{target:300},dailyRows:[{date:day,target:100,traffic:5,totalSales:1200}],breakdown:{}})}},
  "@/lib/m238-sales-sanitize":sanitize,
  "@/lib/m238-sales-source-cache":{getCachedSalesSource:async()=>{sourceCalls++;return{dataCopas:[sanitize.parseSalesRow(raw)]}}},
 });
 const req=(query="")=>({nextUrl:new URL("https://fixture.invalid/api/daily-summary-fast?from=2026-12-01&to="+day+"&mode=monthly&focus=0"+query)});
 const responses=await Promise.all(Array.from({length:12},()=>route.GET(req())));
 const data=await Promise.all(responses.map(r=>r.json()));
 assert.equal(baseCalls,1);assert.equal(sourceCalls,1);assert.ok(data.every(d=>d.summary.totalSales===1000));
 fail=true;const stale=await (await route.GET(req("&refresh=1"))).json();assert.ok(stale.staleWarning);
 generation++;assert.equal((await route.GET(req("&refresh=1"))).status,503);
});
