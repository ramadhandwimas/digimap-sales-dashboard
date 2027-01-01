import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const cache=new Map();
function load(path){if(cache.has(path))return cache.get(path);const m={exports:{}};const js=ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function("require","module","exports",js)(id=>load("lib/"+id.replace(/^\.\//,"")+".ts"),m,m.exports);cache.set(path,m.exports);return m.exports}
const {staffComparisonRows,staffComparisonSize,paintStaffComparison,fetchStaffComparison}=load("lib/m238-staff-target-comparison-picture.ts");
const v=(a,d,c,s)=>({amount:a,device:d,accessories:c,vas:s});
const r={period:"2026-12",mode:"monthly",from:"2026-12-01",to:"2026-12-31",asOf:"2026-12-24",missingDates:[],live:true,shareTotal:1,store:{name:"TOTAL TOKO",target:v(5000,3000,1000,1000),actual:v(7000,5000,1000,1000)},staff:[
 {name:"B",target:v(1000,700,200,100),actual:v(0,0,0,0)},
 {name:"A",target:v(1000,700,200,100),actual:v(900,800,50,50)},
 {name:"C",target:v(null,null,null,null),actual:v(100,80,10,10),targetExempt:true}
]};
test("all configured staff remain, including zero sales and MT without target; allocated sum is not store sales",()=>{
 const {staff,total}=staffComparisonRows(r);assert.deepEqual(staff.map(x=>x.name),["A","B","C"]);assert.equal(total.target.amount,2000);assert.equal(total.actual.amount,1000);assert.equal(total.target.device,1400);assert.equal(total.actual.device,880);
});
test("unavailable target and actual remain null, not invented zero",()=>{
 const {total}=staffComparisonRows({...r,staff:[{name:"A",target:v(null,null,null,null),actual:v(null,null,null,null)}]});assert.equal(total.actual.amount,null);assert.equal(total.target.amount,null);
});
test("combined and each single category print staff and all comparison metrics",()=>{
 for(const mode of ["combined","amount","device","accessories","vas"]){
  const strings=[];const ctx={fillRect(){},measureText(s){return{width:s.length*10}},fillText(s){strings.push(s)}};
  paintStaffComparison(ctx,r,mode,"2026-12-24T16:35:00Z");
  for(const part of ["COMPARISON TARGET STAFF","TOTAL ALOKASI STAFF","A","B","Tanpa target"])assert.ok(strings.some(s=>s.includes(part)),part);
  if(mode==="combined"){for(const x of ["STAFF","TARGET TOTAL","AKTUAL TOTAL","ACH TOTAL","DEVICE","ACC","VAS","90%"])assert.ok(strings.includes(x),x)}
  else for(const x of ["STAFF","TARGET","AKTUAL","ACH","GAP"])assert.ok(strings.includes(x),x);
  assert.ok(staffComparisonSize(r,mode).height>0);
 }
});
test("fresh monthly data follows selected month, comparison only in share sheet",async()=>{
 const original=global.fetch;
 try{global.fetch=async(url,options)=>{assert.equal(url,"/api/report-target-progress?period=2026-12&mode=monthly");assert.equal(options.cache,"no-store");return Response.json(r)};assert.equal((await fetchStaffComparison("2026-12")).period,"2026-12")}
 finally{global.fetch=original}
 const mobile=read("components/mobile-dashboard-app.tsx");assert.doesNotMatch(mobile,/snap\?<StaffTargetComparisonShare/);assert.match(mobile,/setSheet\("staff-comparison-share"\)/);assert.equal((mobile.match(/<StaffTargetComparisonShare /g)||[]).length,1);
 const ui=read("components/staff-target-comparison-share.tsx");assert.match(ui,/navigator.share\(\{files/);assert.match(ui,/m238:data-activity/);assert.match(ui,/download=\{photo.file.name\}/);
});

test("combined table puts target before actual in headers and cells",()=>{const calls=[];const ctx={fillRect(){},measureText(s){return{width:s.length*10}},fillText(s,x,y){calls.push({s,x,y})}};paintStaffComparison(ctx,r,"combined","2026-12-24T16:35:00Z");const header=calls.filter(x=>x.y===278);assert.ok(header.find(x=>x.s==="TARGET TOTAL").x<header.find(x=>x.s==="AKTUAL TOTAL").x);const target=calls.find(x=>x.s==="Rp 1.000"&&x.y>380);const actual=calls.find(x=>x.s==="Rp 900"&&x.y>380);assert.equal(target.y,actual.y);assert.ok(target.x<actual.x)});
