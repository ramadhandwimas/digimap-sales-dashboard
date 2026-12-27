import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";import {createRequire} from "node:module";
const req=createRequire(import.meta.url);
function load(path,aliases={},env={}){const m={exports:{}};new Function("require","module","exports","process",ts.transpileModule(fs.readFileSync(new URL("../"+path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>aliases[id]??req(id),m,m.exports,{env});return m.exports}
const parser=load("lib/m238-sf-intraday-source.ts"),lib=load("lib/m238-summary-traffic.ts",{"./m238-sf-intraday-source":parser});
const date="2025-06-10",date2="2025-06-11",date3="2025-06-12",now=Date.parse("2025-06-13T03:00:00Z");
const make=(d,traffic,store="M238",period="Today through 11:30")=>[d,store,traffic,period,d+"T09:04:00Z","StoreForce Dashboard Daily","authorized direct source",""];
const inputs=[parser.SF_DAILY_HEADERS,make(date,420),make(date2,12,"M999"),make(date3,0)];
const data={summary:{traffic:100,cvr:5,invoice:55,totalSales:123},dailyRows:[{date,traffic:0,cvr:0,invoice:30,totalSales:100,target:200},{date:date2,traffic:100,cvr:20,invoice:20},{date:date3,traffic:0,cvr:0,invoice:5}]};
test("Daily totals replace old summary traffic by date, retain sales and legacy history, don't invent a cutoff",()=>{
 const map=lib.dailyTotalsForRange(inputs,date,date3,now),out=lib.mergeSummarySfTraffic(data,map);
 assert.equal(map.size,2);assert.equal(out.dailyRows[0].traffic,420);assert.equal(out.dailyRows[0].cvr,30/420*100);assert.equal(out.dailyRows[0].cvrProvisional,true);assert.equal(out.dailyRows[0].totalSales,100);assert.equal(out.dailyRows[0].target,200);
 assert.equal(out.dailyRows[1].traffic,100);assert.equal(out.dailyRows[1].trafficSource,"master");assert.equal(out.dailyRows[2].trafficAvailable,true);assert.equal(out.dailyRows[2].cvrAvailable,false);
 assert.equal(out.summary.traffic,520);assert.equal(out.summary.cvr,50/520*100);assert.equal(out.summary.invoice,55);assert.equal(out.summary.totalSales,123);assert.equal(out.summary.cvrCoveredDays,2);assert.equal(data.dailyRows[0].traffic,0);
});
test("No SF and zero legacy means unknown, not a confirmed zero or invented CVR",()=>{
 const out=lib.mergeSummarySfTraffic(data,new Map());assert.equal(out.dailyRows[0].trafficAvailable,false);assert.equal(out.dailyRows[0].cvrAvailable,false);assert.equal(out.summary.trafficCoveredDays,1);assert.equal(out.summary.cvr,20);
});

test("Canonical authenticated summary re-reads Daily traffic even when sales response is cached; previews and unauthenticated never read it",async()=>{
 let reads=0,salesReads=0,auth=true,traffic=420;
 const env={VERCEL_ENV:"production",M238_SF_SPREADSHEET_ID:"private_fixture_identifier__",GOOGLE_SERVICE_ACCOUNT_EMAIL:"fixture",GOOGLE_PRIVATE_KEY:"fixture"};
 const response={json:(value,options={})=>new Response(JSON.stringify(value),{status:options.status||200,headers:options.headers})};
 const route=load("app/api/daily-summary-fast-fixed/route.ts",{
  "next/server":{NextResponse:response},"@/lib/daily-target-plan":{},"@/lib/google-sheets":{getSheetRangesFresh:async()=>{reads++;return [[parser.SF_DAILY_HEADERS,make(date,traffic)]]}},
  "@/app/api/daily-summary-fast/route":{GET:async()=>{salesReads++;return response.json(data)}},"@/lib/m238-sales-sanitize":{},"@/lib/m238-sales-source-cache":{},
  "@/lib/auth-session":{SESSION_COOKIE:"fixture",verifySessionToken:()=>auth},"@/lib/m238-sf-intraday-source":parser,"@/lib/m238-summary-traffic":lib
 },env);
 const call=host=>({nextUrl:new URL("https://"+host+"/api/daily-summary-fast?from="+date+"&to="+date3+"&focus=0"),cookies:{get:()=>({value:"fixture"})}});
 const canonical=call("m238-dashboard.vercel.app");
 assert.equal((await (await route.GET(canonical)).json()).dailyRows[0].traffic,420);
 traffic=430;assert.equal((await (await route.GET(canonical)).json()).dailyRows[0].traffic,430);assert.equal(salesReads,1);assert.equal(reads,2);
 assert.equal((await (await route.GET(call("preview.example"))).json()).dailyRows[0].traffic,0);assert.equal(reads,2);
 auth=false;assert.equal((await route.GET(canonical)).status,401);assert.equal(reads,2);
});
