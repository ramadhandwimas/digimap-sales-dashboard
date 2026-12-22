import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const require=createRequire(import.meta.url);
function load(path,deps={}){
 const code=ts.transpileModule(fs.readFileSync(new URL("../"+path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};new Function("require","module","exports",code)(x=>deps[x]??require(x),m,m.exports);return m.exports;
}
const model=load("lib/m238-sales-sanitize.ts"), report=load("lib/m238-daily-acc-vendors.ts",{"./m238-sales-sanitize":model});
const date="2026-12-12";
const row=(vendor,fields={})=>({date,id:"1",store:"M238",invoice:"0001",article:"SKU1",description:"Case",brand:"BRAND",core:"",category:"CASE",type:"Case",scheme:"ACCESSORIES",qty:1,amount:100,vendor,...fields});
test("ACC report matches the dashboard ACC total and keeps exact vendor aliases together",()=>{
 const input=[row("IGA"),row("INFiniTi GLOBAL ASIA PT",{store:"M996",qty:2,amount:200}),row("HASTAG"),row("N/A",{amount:25}),row("",{amount:50}),row("DINO",{amount:-20,qty:-1}),row("AIR",{article:"VOUCHER"}),row("DINO",{scheme:"VAS",amount:500}),row("APPLE",{description:"AirPods",scheme:"DEVICES",amount:800}),row("DINO",{date:"2026-12-13",amount:800})];
 const x=report.dailyAccVendors(date,input);
 assert.equal(x.total.value,model.aggregateSales(input.filter(r=>r.date===date)).accessories);
 assert.equal(x.vendors.find(v=>v.vendor==="IGA").qty,3);
 assert.equal(x.vendors.find(v=>v.vendor==="Dino").value,-20);
 assert.equal(x.vendors.at(-1).unassigned,true);
 assert.equal(x.vendors.at(-1).value,75);
});
test("vendor never falls back to brand or guesses from the item name",()=>{
 assert.equal(report.dailyAccVendors(date,[row("",{brand:"APPLE"})]).vendors[0].vendor,"Vendor belum terisi");
 assert.deepEqual(report.dailyAccVendors(date,[]).total,{qty:0,value:0});
});
test("mobile ACC lazily mounts the vendor section but keeps the existing summary and categories",()=>{
 const src=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 assert.match(src,/dailyCard==="accessories"\?<MobileDailyAccVendors date=\{daily.date\}/);
 assert.match(src,/ACC Today/);assert.match(src,/Breakdown Hari Ini/);
});
test("vendor API uses indexed day rows, validates dates, and reports unavailable exchange instead of zero",async()=>{
 const old={email:process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key:process.env.GOOGLE_PRIVATE_KEY};process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="fixture";process.env.GOOGLE_PRIVATE_KEY="fixture";
 try{
  let error=false,reads=0;
  const routes=load("app/api/daily-acc-vendors/route.ts",{
   "next/server":{NextResponse:{json:(body,o={})=>({body,status:o.status??200})}},
   "@/lib/m238-daily-recovery-source":{loadCurrentDayRows:async()=>{reads++;return[row("HASTAG")]}},
   "@/lib/m238-sales-source-cache":{getCachedSalesSource:()=>{throw Error("unnecessary fallback")}},
   "@/lib/exchange-detail-store":{readExchangeState:()=>error?Promise.reject(Error("unknown exchange")):Promise.resolve({})},
   "@/lib/m238-daily-acc-vendors":report,
  });
  const call=date=>routes.GET({nextUrl:new URL("https://fixture.invalid/?date="+date)});
  assert.equal((await call("2026-02-31")).status,400);assert.equal(reads,0);
  assert.equal((await call(date)).body.total.value,100);
  error=true;assert.equal((await call(date)).status,503);
 }finally{for(const [env,value] of [["GOOGLE_SERVICE_ACCOUNT_EMAIL",old.email],["GOOGLE_PRIVATE_KEY",old.key]]){if(value===undefined)delete process.env[env];else process.env[env]=value}}
});

test("ACC and vendor seller lists respect scope, exclude returns-only, and use schedule-marked people",()=>{
 const result=report.dailyAccVendors(date,[row("IGA",{id:"01"}),row("INFINITI GLOBAL ASIA PT",{id:"02"}),row("DINO",{id:"03"}),row("DINO",{id:"05",qty:-1,amount:-20}),row("",{id:"06"}),row("DINO",{id:"07",date:"2026-12-11"}),row("DINO",{id:"08",scheme:"VAS"})]);
 const people=["01","02","03","04","05","06","07","08","09"].map(id=>({id,name:"Staf "+id,scheduledForSales:!["07","08","09"].includes(id)}));
 assert.deepEqual(result.soldStaffIds,["01","02","03","06"]);
 assert.deepEqual(report.unsoldDailyAccStaff(people,result.soldStaffIds).map(x=>x.id),["04","05"]);
 assert.deepEqual(report.unsoldDailyAccStaff(people,result.vendors.find(x=>x.vendor==="IGA").soldStaffIds).map(x=>x.id),["03","04","05","06"]);
 assert.deepEqual(report.unsoldDailyAccStaff([{id:"1",name:"Roster lama belum terverifikasi"}],[]),[]);
});

test("both daily fast roster paths explicitly mark scheduled sales staff, not extra sellers or MT in SPV training",()=>{
 const src=fs.readFileSync(new URL("../app/api/daily-fast/route.ts",import.meta.url),"utf8");
 assert.match(src,/scheduledForSales:!off.*!mtWithoutSalesTarget/);
 assert.match(src,/scheduledForSales:!unavailable\(p.status\)&&!withoutTarget\(p\)/);
 assert.match(src,/extraStaff.map\(p=>\(\{\.\.\.make\(p\),scheduledForSales:false\}\)\)/);
});
