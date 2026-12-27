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
const alerts=load("components/daily-sales-alerts.tsx",{"@/lib/daily-focus-report":lib,"@/lib/m238-report-kpis":load("lib/m238-report-kpis.ts"),"@/lib/m238-intraday-traffic":load("lib/m238-intraday-traffic.ts")});
const daily={date,staff:[],total:{amount:9000000,accessories:report.accValue,vas:report.vasValue,target:10000000,accTarget:2000000,vasTarget:900000,qty:30,invoices:9,upt:3.3}};
async function capture(data,focus){
 const old=global.document,writes=[];let dimensions;
 const ctx={beginPath(){},roundRect(){},fill(){},stroke(){},strokeRect(){},fillRect(){},moveTo(){},lineTo(){},measureText:t=>({width:t.length*11}),fillText(s,x,y){writes.push({s,x,y,color:this.fillStyle})}};
 const canvas={width:0,height:0,getContext:()=>ctx,toBlob(cb){dimensions=[this.width,this.height];cb(new Blob(["test"],{type:"image/png"}))}};
 global.document={createElement:()=>canvas};
 try{await alerts.makeDailySalesPicture(data,focus);return{writes,dimensions}}finally{global.document=old;}
}
test("existing daily report draws both sections, headers, totals and actual date on one canvas without overflow",async()=>{
 const {writes,dimensions}=await capture(daily,report),strings=writes.map(w=>w.s);
 for(const text of ["TRAFFIC & CONVERSION","TOTAL SALES","Daily Sales Staff","ACC Fokus","VAS","Qty","Value","Dino","Hastag","IGA","IBacks","Qoala","Telkomsel","XL","Indosat","Subtotal"])assert.ok(strings.includes(text),text);
 assert.ok(strings.some(s=>s.includes("8 Desember 2026")));
 assert.ok(writes.every(x=>x.x>=0&&x.x<dimensions[0]&&x.y<dimensions[1]));
});
test("unavailable and unreconciled details never print as real zero amounts",async()=>{
 for(const focus of [null,{...report,rowCount:0},{...report,accValue:0,vasValue:0}]){
  const {writes}=await capture(daily,focus);
  assert.ok(writes.some(w=>w.s.includes("belum terverifikasi")));
  const panelTitleY=writes.find(w=>w.s==="ACC Fokus").y;assert.equal(writes.filter(w=>w.s==="—"&&w.y>panelTitleY).length,8*2);
 }
});

test("details contain product/staff qty and value only for the requested breakdown, with no invoice identifiers",()=>{
 const rows=[
  row({vendor:"Dino",description:"Case iPhone",invoice:"HIDDEN_INV",article:"QA-A",name:"A",qty:2,amount:800000}),
  row({vendor:"DINO",description:"Case iPhone",article:"QA-A",name:"A",qty:-1,amount:-400000}),
  row({vendor:"Dino",description:"Case iPhone",article:"QA-A",name:"B",id:"fixture2"}),
  row({scheme:"VAS",brand:"Qoala",description:"Qoala 24 Bulan 5-10 Juta",name:"C",amount:550000}),
 ];
 const summary=lib.dailyFocusReport(date,rows,[]),acc=lib.dailyFocusReport(date,rows,[],"acc"),vas=lib.dailyFocusReport(date,rows,[],"vas");
 assert.deepEqual(acc.acc,summary.acc);assert.equal(summary.detail,undefined);
 assert.deepEqual(acc.detail.rows.map(({group,product,staff,qty,value})=>[group,product,staff,qty,value]),[["Dino","Case iPhone","A",1,400000],["Dino","Case iPhone","B",1,400000]]);
 assert.deepEqual(vas.detail.rows,[{group:"Qoala",product:"Qoala 24 Bulan 5-10 Juta",staff:"C",qty:1,value:550000}]);
 assert.doesNotMatch(JSON.stringify(acc),/HIDDEN_INV|fixture2|QA-A/);
});
test("portrait detail paginates without dropping rows; empty report still has a single page",()=>{
 const rows=Array.from({length:38},(_,i)=>({group:"Dino",staff:"A",product:"SKU "+i,qty:0,value:0}));
 const pages=alerts.focusDetailPages(rows);
 assert.deepEqual(pages.map(p=>p.length),[16,16,6]);assert.deepEqual(pages.flat(),rows);assert.deepEqual(alerts.focusDetailPages([]),[[]]);
});

test("daily update keeps all original values and colors AR and UPT against selling targets",async()=>{
 const payload={...daily,total:{...daily.total,amount:10000000,accessories:990000,vas:500000,qty:19,invoices:10,upt:1.9}};
 const {writes}=await capture(payload,null);
 for(const [value,color] of [["9,90%","#be123c"],["5,00%","#08785a"],["1,9","#be123c"],["Target ≥ 10%","#be123c"],["Target ≥ 5%","#08785a"]])assert.ok(writes.some(w=>w.s===value&&w.color===color),value);
});
test("daily staff retains zero UPT and marks it red if there are no transactions",async()=>{
 const {writes}=await capture({...daily,total:{...daily.total,qty:0,invoices:0,upt:0}},null);
 assert.ok(writes.some(w=>w.s==="0,0"&&w.color==="#be123c"));
});

test("daily share image keeps original KPI layout and adds verified SF/SPW traffic and CVR",async()=>{
 const demo=load("lib/m238-sales-update-demo.ts").demoDailyReport;
 const good=await capture(demo,null);
 for(const text of ["TRAFFIC & CONVERSION","320","25 invoice SPW","7,8%","SPW data s.d. 14.00 WIB · SF data s.d. 14.00 WIB","Peak 12–14","210 pengunjung","Rp280.800.000","Target Rp620.000.000","45,3%","10,29%","4,95%","1,8","Daily Sales Staff","ACC Fokus","VAS"])assert.ok(good.writes.some(w=>w.s===text),text);
 const bad=await capture({...demo,intradayTraffic:{...demo.intradayTraffic,sf:{...demo.intradayTraffic.sf,asOf:"16:00"}}},null);
 assert.ok(bad.writes.some(w=>w.s==="—"&&w.y===311));assert.ok(!bad.writes.some(w=>w.s==="7,8%"));assert.ok(bad.writes.some(w=>w.s==="25 invoice SPW"));
 const provisional=await capture({...demo,intradayTraffic:{...demo.intradayTraffic,spw:{...demo.intradayTraffic.spw,verified:false,asOf:""}}},null);
 assert.ok(provisional.writes.some(w=>w.s==="7,8%"));assert.ok(provisional.writes.some(w=>w.s==="25 invoice SPW · CVR sementara"));assert.ok(provisional.writes.some(w=>w.s==="Periode belum sinkron"));
});

test("clean photo preserves all staff fields, wraps long names and status and retains full nominal without ellipsis",async()=>{
 const demo=load("lib/m238-sales-update-demo.ts").demoDailyReport;
 const longName="Nama Staff Sangat Panjang Dengan Beberapa Bagian Tambahan",longStatus="TRAINING SHIFT AKHIR";
 const staff={...demo.staff[0],name:longName,status:longStatus,position:"Senior Advisor dengan posisi tambahan",amount:12345678901,accessories:1234567890,vas:987654321,targets:{...demo.staff[0].targets,amount:98765432109},atv:123456789};
 const baseline=await capture({...demo,staff:[demo.staff[0]]},null),actual=await capture({...demo,staff:[staff]},null);
 const staffName=actual.writes.filter(w=>w.x===74&&w.y>808&&w.y<1000&&w.color==="#13213a").map(w=>w.s).filter(t=>t!=="TOTAL").join(" ");
 assert.equal(staffName,longName);assert.ok(actual.dimensions[1]>baseline.dimensions[1]);
 for(const text of ["Nama","Status","Target","ACC / AR","VAS / AR","Achievement","%","UPT","ATV","Rp12.345.678.901","Rp98.765.432.109","Rp1.234.567.890","Rp987.654.321","Rp123.456.789","100%"])if(text!=="100%")assert.ok(actual.writes.some(w=>w.s===text),text);
 assert.ok(actual.writes.every(w=>!String(w.s).includes("…")));
});
