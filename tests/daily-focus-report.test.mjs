import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
function load(file,mods={}){
 const module={exports:{}},code=ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function("require","module","exports",code)(id=>id in mods?mods[id]:require(id),module,module.exports);return module.exports;
}
const sanitize=load("lib/m238-sales-sanitize.ts"),third=load("lib/m238-third-party.ts"),lib=load("lib/daily-focus-report.ts",{"./m238-sales-sanitize":sanitize,"./m238-third-party":third});
const date="2026-12-08",staff="Synthetic User";
const row=(data={})=>({date,id:"fixture",name:staff,invoice:"QA",article:"SKU",description:"Aksesori",type:"",qty:1,amount:400000,category:"",brand:"",core:"",scheme:"ACCESSORIES",vendor:"",store:"M238",...data});
const report=lib.dailyFocusReport(date,[
 row({vendor:"DINO",qty:2,amount:800000}),row({vendor:"Dino",qty:-1,amount:-400000}),row({vendor:"Hastag"}),
 row({vendor:"INFINITI GLOBAL ASIA PT"}),row({vendor:"",brand:"IBacks",article:"IBS123"}),
 row({vendor:"Dino",store:"M996",amount:999}),row({vendor:"Dino",store:"",key:"M996|fixture",amount:998}),
 row({vendor:"OMEGA"}),row({vendor:"HASTAG",brand:"TORRAS"}),
 row({vendor:"Dino",description:"GIFT CARD",amount:9999}),
 row({scheme:"VAS",brand:"Qoala",description:"Qoala 24 Bulan",amount:250000}),
 row({scheme:"VAS",brand:"TSEL",description:"Paket",amount:120000}),
 row({scheme:"VAS",brand:"XL",description:"Paket",amount:90000}),row({scheme:"VAS",brand:"Indosat",description:"Paket",amount:80000}),
 row({scheme:"VAS",vendor:"",description:"Other service",amount:10000})
],[[101851,"IBacks","IBS","IBACKS"]]);
test("ACC Focus and VAS use the requested names, confirmed legal aliases, and net qty and value",()=>{
 assert.deepEqual(report.acc.map(x=>[x.label,x.qty,x.value]),[["Dino",1,400000],["Hastag",1,400000],["IGA",1,400000],["IBacks",1,400000]]);
 assert.deepEqual(report.vas.map(x=>[x.label,x.qty,x.value]),[["Qoala",1,250000],["Telkomsel",1,120000],["XL",1,90000],["Indosat",1,80000]]);
 assert.equal(report.accValue,2400000);assert.equal(report.vasValue,550000);
 assert.equal(JSON.stringify(report).includes(staff),false);
});
const alerts=load("components/daily-sales-alerts.tsx",{"@/lib/daily-focus-report":lib});
const daily={date,staff:[],total:{amount:9000000,accessories:report.accValue,vas:report.vasValue,target:10000000,accTarget:2000000,vasTarget:900000,qty:30,invoices:9,upt:3.3}};
async function capture(data,focus){
 const old=global.document,writes=[];let dimensions;
 const ctx={beginPath(){},roundRect(){},fill(){},stroke(){},strokeRect(){},fillRect(){},moveTo(){},lineTo(){},measureText:t=>({width:t.length*11}),fillText(s,x,y){writes.push({s,x,y})}};
 const canvas={width:0,height:0,getContext:()=>ctx,toBlob(cb){dimensions=[this.width,this.height];cb(new Blob(["test"],{type:"image/png"}))}};
 global.document={createElement:()=>canvas};
 try{await alerts.makeDailySalesPicture(data,focus);return{writes,dimensions}}finally{global.document=old;}
}
test("existing daily report draws both sections, headers, totals and actual date on one canvas without overflow",async()=>{
 const {writes,dimensions}=await capture(daily,report),strings=writes.map(w=>w.s);
 for(const text of ["Daily Sales Staff","ACC Fokus","VAS","Qty","Value","Dino","Hastag","IGA","IBacks","Qoala","Telkomsel","XL","Indosat","Subtotal"])assert.ok(strings.includes(text),text);
 assert.ok(strings.some(s=>s.includes("8 Desember 2026")));
 assert.ok(writes.every(x=>x.x>=0&&x.x<dimensions[0]&&x.y<dimensions[1]));
});
test("unavailable and unreconciled details never print as real zero amounts",async()=>{
 for(const focus of [null,{...report,rowCount:0},{...report,accValue:0,vasValue:0}]){
  const {writes}=await capture(daily,focus);
  assert.ok(writes.some(w=>w.s.includes("belum terverifikasi")));
  assert.equal(writes.filter(w=>w.s==="—"&&w.y>650).length,8*2);
 }
});
