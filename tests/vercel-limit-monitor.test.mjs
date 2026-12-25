import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const load=(p,mocks={})=>{const m={exports:{}};new Function("module","exports","require",ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>mocks[id]??require(id));return m.exports};
const lib=load("lib/vercel-limit-monitor.ts");
const metrics=[
 ["deployment_storage",1.2,10,10,"1,2 GB",null],["function_storage",0.7,10,10,"0,7 GB",null],["fluid_cpu",100,14400,43200,"1m 40s",null],["cdn_requests",1000,1e6,3e6,"1.000",null],["function_invocations",2000,1e6,3e6,"2.000",null],["isr_reads",100,1e6,1e6,"100",1e7],["fluid_memory",1,360,1080,"1 GB-Hrs",null],["origin_transfer",20,10000,30000,"20 MB",null],["data_transfer",20,100000,300000,"20 MB",null],["blob_storage",0,1000,1000,"0 MB",null],["blob_simple",0,10000,10000,"0",null],["blob_advanced",0,2000,2000,"0",null],["blob_transfer",0,10000,10000,"0 MB",null],["build_time",1,100,100,"1 jam",null],["cdn_cpu",0,3600,10800,"0s",null],["isr_writes",0,200000,200000,"0",null],["function_duration",0,100,300,"0 GB-Hrs",null]
];
const row=["2026-12-25T09:00:00Z","Hobby","Last 30 Days","2027-01-17",JSON.stringify(metrics),"Vercel Usage"];
test("official snapshot requires known complete metrics; zero is valid, missing or tampered data fails",()=>{
 const snapshot=lib.parseVercelRow(row);assert.ok(snapshot);assert.equal(snapshot.metrics.length,17);
 for(const bad of [metrics.slice(1),[...metrics.slice(1),metrics[1]],metrics.map((m,i)=>i?[...m]:["unknown",1,2,2,"1",null]),metrics.map((m,i)=>i?[...m]:[m[0],-1,10,10,"bad",null])]){
  assert.equal(lib.parseVercelRow([...row.slice(0,4),JSON.stringify(bad),row[5]]),null);
 }
 assert.equal(lib.parseVercelRow([row[0],"Pro",...row.slice(2)]),null);
 assert.equal(lib.parseVercelRow(null),null);assert.equal(lib.parseVercelRow([...row.slice(0,3),"2027-02-30",...row.slice(4)]),null);
});
test("quota uses individual cap, conservative conflicting bonus and reverts at expiry",()=>{
 const snapshot=lib.parseVercelRow(row),now=new Date("2026-12-25T10:00:00Z");
 const cpu=metrics[2];assert.equal(lib.vercelMetricStatus(cpu,snapshot,now).limit,43200);
 assert.equal(lib.vercelMetricStatus(metrics[5],snapshot,now).limit,1e6);
 assert.equal(lib.vercelMetricStatus(cpu,snapshot,new Date("2027-01-16T17:00:00Z")).limit,14400);
 assert.equal(lib.vercelMetricStatus([cpu[0],43200,...cpu.slice(2)],snapshot,now).state,"limit");
 assert.equal(lib.vercelSnapshotStale(snapshot,now),false);assert.equal(lib.vercelSnapshotStale(snapshot,new Date("2026-12-25T12:00:01Z")),true);
 assert.equal(lib.formatQuota("fluid_cpu",14400),"4j");assert.equal(lib.formatQuota("origin_transfer",10000),"10 GB");
});
test("API checks SPV before access; preview panel uses read-only official snapshot",async()=>{
 let reads=0;const route=load("app/api/vercel-limit/route.ts",{
  "next/server":{NextResponse:{json:(body,opts={})=>({body,status:opts.status??200,headers:opts.headers})}},
  "@/lib/auth-session":{SESSION_COOKIE:"session",verifySessionToken:v=>v?{nik:v,isSpv:v==="SPV"}:null},
  "@/lib/google-sheets":{getSheetRanges:async(_id,ranges)=>{reads++;assert.deepEqual(ranges,["'Vercel Usage'!A2:F2"]);return [[row]]}},
  "@/lib/spv-access":{isStoreSpv:async()=>false},"@/lib/vercel-limit-monitor":lib
 });
 const prior={email:process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key:process.env.GOOGLE_PRIVATE_KEY};process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="fixture";process.env.GOOGLE_PRIVATE_KEY="fixture";
 try{const req=v=>({cookies:{get:()=>({value:v})}});assert.equal((await route.GET(req(""))).status,401);assert.equal((await route.GET(req("STAFF"))).status,403);assert.equal(reads,0);const result=await route.GET(req("SPV"));assert.equal(result.status,200);assert.equal(reads,1);assert.equal(result.body.snapshot.metrics.length,17);assert.equal(result.headers["cache-control"],"private, no-store")}
 finally{for(const [k,v] of [["GOOGLE_SERVICE_ACCOUNT_EMAIL",prior.email],["GOOGLE_PRIVATE_KEY",prior.key]])if(v===undefined)delete process.env[k];else process.env[k]=v}
 assert.match(read("components/mobile-dashboard-more.tsx"),/screen==="vercel-limit"[\s\S]*?<VercelLimitPanel\/>/);assert.match(read("components/m238-settings-enhancer.tsx"),/title="Limit Vercel"[\s\S]*?<VercelLimitPanel\/>/);
 assert.doesNotMatch(read("components/vercel-limit-panel.tsx"),/localStorage|api\.vercel\.com|NEXT_PUBLIC_.*TOKEN|<input/);
 assert.doesNotMatch(read("app/api/vercel-limit/route.ts"),/export async function POST|batchWrite|clearAndWrite/);
});
