import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";import {createRequire} from "node:module";
const req=createRequire(import.meta.url);
function load(path,aliases={}){const m={exports:{}};new Function("require","module","exports",ts.transpileModule(fs.readFileSync(new URL("../"+path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(id=>aliases[id]??req(id),m,m.exports);return m.exports}
const parser=load("lib/m238-sf-intraday-source.ts"),join=load("lib/m238-intraday-join.ts"),metrics=load("lib/m238-intraday-traffic.ts");
const date="2026-12-27",now=Date.parse(date+"T16:05:00+07:00"),row=(start,end,traffic,extra={})=>[date,"M238",start,end,traffic,extra.ly??"",extra.asof??date+"T16:00:00+07:00",extra.captured??date+"T09:03:00Z",extra.status??"complete","StoreForce Statistics","2027-01-02"];
const rows=[parser.SF_HEADERS,row("10:00","12:00",110,{ly:100}),row("12:00","14:00",210,{ly:200}),row("14:00","16:00",80,{ly:80})];
const sf=parser.parseSfDay(rows,date,now),spw={date,fingerprint:"verified-1",distinctInvoices:25,amount:280800000,qty:45},read={mode:"live",date,sf,spw,warning:null},report={date,total:{invoices:25,amount:280800000,qty:45,target:620000000}};
test("SF parser accepts coherent source-confirmed complete two-hour intervals and optional verified LY",()=>{
 assert.equal(sf.buckets.length,3);assert.equal(sf.buckets.reduce((a,b)=>a+b.traffic,0),400);assert.equal(sf.buckets[1].trafficLY,200);
 const eight=parser.parseSfDay([parser.SF_HEADERS,row("08:00","10:00",0),...rows.slice(1)],date,now);
 assert.equal(eight.buckets[0].from,"08:00");assert.equal(eight.buckets.length,4);
 assert.equal(parser.parseSfDay([parser.SF_HEADERS,row("14:00","16:00",100)],date,now).buckets.length,0);
});
test("SF wrong date/store, gaps, duplicate conflict, incomplete or future buckets are never guessed",()=>{
 assert.equal(parser.parseSfDay([parser.SF_HEADERS,[...row("10:00","12:00",110).map((v,i)=>i===0?"2026-12-26":v)]],date,now).buckets.length,0);
 assert.equal(parser.parseSfDay([parser.SF_HEADERS,[...row("10:00","12:00",110).map((v,i)=>i===1?"M996":v)]],date,now).buckets.length,0);
 const gap=parser.parseSfDay([rows[0],rows[1],rows[3]],date,now);assert.equal(gap.buckets.length,1);assert.ok(gap.warning);
 assert.equal(parser.parseSfDay([...rows,row("12:00","14:00",999,{ly:200})],date,now).buckets.length,0);
 assert.equal(parser.parseSfDay([...rows,row("12:00","14:00",210,{status:"partial",ly:200})],date,now).buckets.length,0);
 assert.equal(parser.parseSfDay([rows[0],row("10:00","12:00",110,{asof:date+"T11:30:00+07:00"})],date,now).buckets.length,0);
 assert.equal(parser.parseSfDay([rows[0],row("10:00","12:00",110,{captured:date+"T12:03:00Z"})],date,now).buckets.length,0);
 const future=parser.parseSfDay([...rows,row("16:00","18:00",200)],date,now);assert.equal(future.buckets.length,3);assert.ok(future.warning);
 assert.equal(parser.parseSfDay([["wrong"],...rows.slice(1)],date,now).buckets.length,0);
});
test("explicit aligned cutoff only; changing SPW fingerprint or wrong report totals blocks CVR",()=>{
 const unconfirmed=join.snapshotForReport(report,read,null);assert.equal(metrics.evaluateIntradayTraffic({...report,intradayTraffic:unconfirmed}).cvr,null);
 const confirmation=join.confirmSpwCutoff(report,read,"14:00",now);assert.ok(confirmation);
 assert.equal(join.confirmSpwCutoff(report,read,"15:00",now),null);assert.equal(join.confirmSpwCutoff({...report,total:{...report.total,invoices:26}},read,"14:00",now),null);
 const snapshot=join.snapshotForReport(report,read,confirmation),data={...report,intradayTraffic:snapshot};
 assert.equal(snapshot.sf.traffic,400);assert.equal(snapshot.sf.trafficLY,380);assert.equal(metrics.evaluateIntradayTraffic(data).cvr,null);assert.equal(metrics.evaluateIntradayTraffic(data).invoices,25);assert.match(metrics.evaluateIntradayTraffic(data).reason,/menunggu update traffic SF/);
 const aligned=join.snapshotForReport(report,read,join.confirmSpwCutoff(report,read,"16:00",now));assert.equal(metrics.evaluateIntradayTraffic({...report,intradayTraffic:aligned}).cvr,25/400*100);const insight=metrics.intradayInsights({...report,intradayTraffic:aligned});assert.equal(insight.salesPerVisitor,702000);assert.equal(insight.gap,339200000);assert.equal(insight.remaining,3);assert.equal(insight.requiredPer2h,113066667);assert.ok(Math.abs(insight.trafficGrowth-5.2631578947)<.001);
 const changed=join.snapshotForReport(report,{...read,spw:{...spw,fingerprint:"new-file"}},confirmation);assert.equal(changed.spw.verified,false);assert.equal(metrics.evaluateIntradayTraffic({...report,intradayTraffic:changed}).cvr,null);
 assert.equal(join.snapshotForReport(report,{...read,mode:"preview"},confirmation),null);
});
test("cross-slot sales and invoice comparison uses only adjacent independently confirmed evidence",()=>{
 const first=join.confirmSpwCutoff(report,read,"14:00",now),nextSpw={...spw,fingerprint:"verified-2",amount:300800000,distinctInvoices:29,qty:52},nextReport={...report,total:{...report.total,amount:nextSpw.amount,qty:nextSpw.qty,invoices:29}},nextRead={...read,spw:nextSpw};
 const second=join.confirmSpwCutoff(nextReport,nextRead,"16:00",now),snapshot=join.snapshotForReport(nextReport,nextRead,second);
 assert.deepEqual(join.compatibleSlotChange(second,first,snapshot),{from:"14:00",to:"16:00",amount:20000000,invoices:4,traffic:80,salesPerVisitor:250000});
 assert.equal(join.compatibleSlotChange(second,null,snapshot),null);assert.equal(join.compatibleSlotChange(second,{...first,asOf:"12:00"},snapshot),null);assert.equal(join.compatibleSlotChange(second,{...first,fingerprint:second.fingerprint},snapshot),null);
});
test("active SPW evidence deduplicates eligible invoices, excludes returns/vouchers/other stores, hashes rows deterministically",()=>{
 const sanitize=load("lib/m238-sales-sanitize.ts"),spwLib=load("lib/m238-intraday-spw.ts",{"@/lib/google-sheets":{},"@/lib/exchange-detail-store":{},"@/lib/exchange-detail":{},"@/lib/m238-sales-sanitize":sanitize});
 const make=(invoice,id,amount,qty,store="M238",desc="Device")=>({date,store,invoice,id,amount,qty,description:desc,article:"A",scheme:"DEVICES",category:"IPHONE",brand:"APPLE",type:"",core:"",vendor:"",name:"QA",key:`${store}|${date}|${invoice}|A|${id}`});
 const data=[make("INV1","1",100,1),make("INV1","2",200,1),make("INV2","1",300,1),make("RET","1",-100,-1),make("GV","1",500,1,"M238","Gift Card"),make("INV3","1",999,1,"M996")];
 const v=spwLib.summarizeSpw(date,data);assert.equal(v.distinctInvoices,2);assert.equal(v.amount,500);assert.equal(v.qty,2);assert.equal(v.fingerprint,spwLib.summarizeSpw(date,[...data].reverse()).fingerprint);assert.notEqual(v.fingerprint,spwLib.summarizeSpw(date,[...data,make("INV4","1",10,1)]).fingerprint);
 assert.equal(spwLib.summarizeSpw("2026-12-25",data),null);
});
test("API is authenticated, canonical-only, private-ID scoped, preview never reads actual SF, fresh-share revalidates",()=>{
 const route=fs.readFileSync(new URL("../app/api/intraday-traffic/route.ts",import.meta.url),"utf8"),mobile=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 assert.match(route,/verifySessionToken/);assert.match(route,/M238_SF_SPREADSHEET_ID/);assert.match(route,/if\(isLoginDesignPreview\(\)\)return json/);assert.match(route,/hostname!=="m238-dashboard.vercel.app"/);assert.doesNotMatch(route,/export async function POST|appendSheet|updateSheet/);
 assert.match(mobile,/snapshotForReport\(base,trafficRead,intraday.confirmed\)/);assert.match(mobile,/fetchIntradayRead\(date\)/);
});

test("runtime API gate does not access real SF/SPW from preview, unauthenticated, noncanonical, or unconfigured requests",async()=>{
 const env={...process.env};let calls=[];let auth=true,preview=false;
 const route=load("app/api/intraday-traffic/route.ts",{"next/server":{NextResponse:{json:(data,opts)=>({data,status:opts.status,headers:opts.headers})}},"@/lib/auth-session":{SESSION_COOKIE:"session",verifySessionToken:()=>auth},"@/lib/m238-login-preview":{isLoginDesignPreview:()=>preview},"@/lib/google-sheets":{getSheetRangesFresh:async(id,ranges)=>{calls.push([id,ranges]);return [rows]}},"@/lib/m238-sf-intraday-source":parser,"@/lib/m238-intraday-spw":{readSpwIntraday:async()=>{calls.push(["SPW"]);return spw}}});
 const request=host=>({cookies:{get:()=>({value:"test"})},nextUrl:{hostname:host,searchParams:new URLSearchParams({date})}});
 try{
  process.env.VERCEL_ENV="production";delete process.env.CONTEXT;delete process.env.M238_SF_SPREADSHEET_ID;process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="test";process.env.GOOGLE_PRIVATE_KEY="test";
  const canonical=request("m238-dashboard.vercel.app");
  assert.equal((await route.GET(canonical)).data.sf,null);assert.deepEqual(calls,[["SPW"]]);calls=[];
  process.env.M238_SF_SPREADSHEET_ID="private_synthetic_test_identifier";
  auth=false;assert.equal((await route.GET(canonical)).status,401);assert.equal(calls.length,0);auth=true;
  preview=true;assert.equal((await route.GET(canonical)).data.mode,"preview");assert.equal(calls.length,0);preview=false;
  assert.equal((await route.GET(request("another-preview.vercel.app"))).status,404);assert.equal(calls.length,0);
  process.env.M238_SF_SPREADSHEET_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";assert.equal((await route.GET(canonical)).data.sf,null);assert.deepEqual(calls,[["SPW"]]);calls=[];
  process.env.M238_SF_SPREADSHEET_ID="private_synthetic_test_identifier";const live=await route.GET(canonical);assert.equal(live.status,200);assert.equal(live.data.mode,"live");assert.equal(live.data.spw.fingerprint,"verified-1");assert.deepEqual(calls[0],["private_synthetic_test_identifier",[parser.SF_RANGE]]);assert.deepEqual(calls[1],["SPW"]);assert.deepEqual(calls[2],["private_synthetic_test_identifier",[parser.SF_DAILY_RANGE]]);
 }finally{for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env)}
});

test("SPW cutoff can be confirmed independently, before SF updates; no fabricated CVR",()=>{
 const late=Date.parse(date+"T18:15:00+07:00"),withoutSf={...read,sf:null};
 assert.deepEqual(join.spwCutoffOptions(date,late),["10:00","12:00","14:00","16:00","18:00"]);
 assert.equal(join.confirmSpwCutoff(report,withoutSf,"20:00",late),null);
 const cutoff=join.confirmSpwCutoff(report,withoutSf,"18:00",late);assert.ok(cutoff);
 const missing=metrics.evaluateIntradayTraffic({...report,intradayTraffic:join.snapshotForReport(report,withoutSf,cutoff)});
 assert.equal(missing.invoices,25);assert.equal(missing.spwAsOf,"18:00");assert.equal(missing.traffic,null);assert.equal(missing.cvr,null);
 const lag=metrics.evaluateIntradayTraffic({...report,intradayTraffic:join.snapshotForReport(report,read,cutoff)});
 assert.equal(lag.traffic,400);assert.equal(lag.sfAsOf,"16:00");assert.equal(lag.cvr,null);assert.match(lag.reason,/menunggu update traffic SF/);
});

test("SF Dashboard Daily total is independent of the completed 2-hour subtotal",()=>{
 const dailyRow=[date,"M238",470,"Today through 08:00",date+"T09:04:00Z","StoreForce Dashboard Daily","authorized direct source",""];
 const daily=parser.parseSfDailyTotal([parser.SF_DAILY_HEADERS,dailyRow],date,now);assert.ok(daily);assert.equal(daily.asOf,null);
 const snapshot=join.snapshotForReport(report,{...read,sfDaily:daily},null);
 const m=metrics.evaluateIntradayTraffic({...report,intradayTraffic:snapshot});
 assert.equal(m.traffic,470);assert.equal(m.intervalTraffic,400);assert.equal(m.cvr,null);assert.equal(m.provisionalCvr,25/470*100);assert.equal(m.peakPartial,true);assert.equal(m.peak[0].traffic,210);
 const noSlots=metrics.evaluateIntradayTraffic({...report,intradayTraffic:join.snapshotForReport(report,{...read,sf:null,sfDaily:daily},null)});
 assert.equal(noSlots.traffic,470);assert.equal(noSlots.provisionalCvr,25/470*100);assert.equal(noSlots.peak.length,0);
 assert.equal(parser.parseSfDailyTotal([parser.SF_DAILY_HEADERS,dailyRow.map((x,i)=>i===1?"M999":x)],date,now),null);
 assert.equal(parser.parseSfDailyTotal([parser.SF_DAILY_HEADERS,dailyRow,dailyRow.map((x,i)=>i===2?471:x)],date,now),null);
});
