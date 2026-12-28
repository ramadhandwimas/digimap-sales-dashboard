import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {stripTypeScriptTypes} from "node:module";
function load(path,mocks={}){
 let source=stripTypeScriptTypes(fs.readFileSync(new URL("../"+path,import.meta.url),"utf8"),{mode:"transform"});
 const names=[];
 source=source.replace(/^import\s*\{([^}]+)\}\s*from\s*["']([^"']+)["'];?\s*$/gm,(_,names,path)=> "const {"+names.replace(/\s+as\s+/g,":")+"}=mocks["+JSON.stringify(path)+"];");
 source=source.replace(/\bexport\s+(async\s+)?function\s+(\w+)/g,(_,a,name)=>{names.push(name);return (a||"")+"function "+name});
 return new Function("mocks",source+"\nreturn {"+names.join(",")+"};")(mocks);
}
const h=load("lib/m238-week-periods.ts");
const mockSanitize={isValidSale:r=>r.valid!==false,parseSalesRow:r=>r,productKey:()=> "iphone",saleKind:()=>"device",vasKey:()=>""};
const report=load("lib/weekly-report-source.ts",{
 "@/lib/m238-week-periods":h,
 "@/lib/weekly-staff-performance":{createWeeklyStaffPerformance:()=>({add(){},rows(){return[]}})},
 "@/lib/exchange-detail-store":{readExchangeState(){}},
 "@/lib/exchange-detail":{adjustExchangeSales(){}},
 "@/lib/google-sheets":{getSheetRanges(){}},
 "@/lib/m238-sales-sanitize":mockSanitize,
});
const old={from:"2026-12-20",to:"2026-12-26",label:"Week 13 Q1",year:"2026",id:"2026:Week 13 Q1"};
test("Q1 rolls to Q2 on Sunday 00:00 WIB even with no current sales",()=>{
 assert.equal(h.jakartaDate(new Date("2026-12-26T16:59:59Z")),"2026-12-26");
 assert.equal(h.jakartaDate(new Date("2026-12-26T17:00:00Z")),"2026-12-27");
 let p=h.resolveReportWeeks([old],new URLSearchParams(),"2026-12-27");
 assert.deepEqual([p.a.label,p.b.label,p.b.from,p.b.to],["Week 13 Q1","Week 1 Q2","2026-12-27","2027-01-02"]);
 assert.equal(h.resolveReportWeeks([old],new URLSearchParams(),"2027-01-03").b.label,"Week 2 Q2");
});
test("blank label, minus prefix, duplicate labels and December/January belong to one week",()=>{
 const w=h.buildWeekPeriods(["26-12-2026","27-12-2026","28-12-2026","2027-01-01","2027-01-03","2027-01-03"],["Week 13 Q1","","-Week 1 Q2","Week 01 Q2","", ""],["M238","M238","M238","M238","M238","M996"]);
 assert.equal(w.length,3);
 assert.deepEqual([w[1].label,w[1].from,w[1].to,w[1].year],["Week 1 Q2","2026-12-27","2027-01-02","2026"]);
 assert.equal(w[2].label,"Week 2 Q2");
});
test("live report counts current blank-label and cross-year sales exactly once",()=>{
 const items=[["2026-12-26","Week 13 Q1",100],["2026-12-27","",200],["2026-12-28","-Week 1 Q2",300],["2027-01-01","Week 01 Q2",400],["2027-01-03","",500],["2026-12-28","",600,"M996"],["2026-12-29","",700,"M238",false]];
 const rows=items.map(x=>{const r=[];r[14]=x[1];return r});
 const adjusted=items.map((x,index)=>({date:x[0],index,amount:x[2],qty:1,store:x[3]||"M238",valid:x[4],type:"Test phone"}));
 const r=report.buildWeeklyReport(new URLSearchParams("weekStart=2026-12-27"),{adjusted,rows,feedbackRows:[],configRows:[]});
 assert.equal(r.labelA,"Week 13 Q1");assert.equal(r.labelB,"Week 1 Q2");
 assert.equal(r.a.scheme.DEVICE.amount,100);assert.equal(r.b.scheme.DEVICE.amount,900);
 assert.equal(r.b.scheme.DEVICE.qty,3);assert.equal(r.weekDataStatus.lastDateB,"2027-01-01");
});
test("no sales is marked unavailable rather than borrowing the previous week",()=>{
 const r=report.buildWeeklyReport(new URLSearchParams("weekStart=2026-12-27"),{adjusted:[],rows:[],feedbackRows:[],configRows:[]});
 assert.equal(r.labelB,"Week 1 Q2");assert.equal(r.weekDataStatus.b,"not_available");
 assert.deepEqual(r.b.scheme,{});
});
test("53-week fiscal year and manually selected historical week remain supported",()=>{
 assert.equal(h.appleFiscalWeek("2022-12-25").label,"Week 14 Q1");
 const older=h.resolveReportWeeks([old],new URLSearchParams("weekStart=2026-12-20"),"2026-12-28");
 assert.equal(older.b.label,"Week 13 Q1");
});
test("route wrapper cannot override calendar and mobile changes cache key at rollover",()=>{
 const stable=fs.readFileSync(new URL("../app/api/weekly-stable/route.ts",import.meta.url),"utf8");
 assert.doesNotMatch(stable,/available\.at\(-1\)/);
 const mobile=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 assert.match(mobile,/weekly-stable\?weekStart=\$\{reportWeekStart\}/);
 assert.match(mobile,/setCalendarWeekStart\(appleFiscalWeek\(today\(\)\)\.from\)/);
 assert.match(mobile,/w\.periodB\?\.start!==reportWeekStart/);
});
test("existing Week picker fixture and recorded December/January label remain compatible",()=>{
 const w=h.buildWeekPeriods(["2026-12-07","2026-12-06","2026-12-15","2026-12-29","2027-01-01","2025-12-08"],["Week 11 Q1","week 11 q1","Week 12 Q1","-Week 01 Q2","-Week 01 Q2","Week 11 Q1"],["M238","M238","M996","M238","M238"," M238 "]);
 assert.deepEqual(w,[
  {id:"2025:Week 11 Q1",label:"Week 11 Q1",year:"2025",from:"2025-12-07",to:"2025-12-13"},
  {id:"2026:Week 11 Q1",label:"Week 11 Q1",year:"2026",from:"2026-12-06",to:"2026-12-12"},
  {id:"2026:Week 01 Q2",label:"Week 01 Q2",year:"2026",from:"2026-12-27",to:"2027-01-02"},
 ]);
});
