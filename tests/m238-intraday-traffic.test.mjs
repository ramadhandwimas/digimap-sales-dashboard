import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";import {createRequire} from "node:module";
const req=createRequire(import.meta.url);
function load(file,aliases={}){const m={exports:{}};new Function("require","module","exports",ts.transpileModule(fs.readFileSync(new URL("../"+file,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(id=>aliases[id]??req(id),m,m.exports);return m.exports}
const lib=load("lib/m238-intraday-traffic.ts"),{evaluateIntradayTraffic,intradayCvr}=lib;
const sample=load("lib/m238-sales-update-demo.ts").demoDailyReport;
test("synthetic example reconciles 25 distinct SPW sales invoices and 320 SF traffic; correct 2-hour peak",()=>{
 const v=evaluateIntradayTraffic(sample);assert.equal(v.traffic,320);assert.equal(v.invoices,25);assert.equal(intradayCvr(v.cvr),"7,8%");assert.deepEqual(v.peak,[{from:"12:00",to:"14:00",traffic:210}]);assert.equal(v.intervals.length,2);assert.equal(v.reason,"");
});
test("missing, mismatched, unverified, incomplete intervals and contradictory inputs do not invent CVR",()=>{
 const s=sample.intradayTraffic,edit=(spw={},sf={})=>({...sample,intradayTraffic:{...s,spw:{...s.spw,...spw},sf:{...s.sf,...sf}}});
 for(const report of [{...sample,intradayTraffic:null},{...sample,demo:false},edit({date:"2026-12-25"}),edit({asOf:"13:00"}),edit({verified:false}),edit({distinctInvoices:24}),edit({source:"SF"}),edit({},{date:"2026-12-25"}),edit({},{verified:false}),edit({},{traffic:0}),edit({},{traffic:321}),edit({},{intervals:[]}),edit({},{intervals:[...s.sf.intervals,{from:"14:00",to:"16:00",traffic:0}]}),edit({},{intervals:[{from:"10:00",to:"12:00",traffic:110},{from:"12:00",to:"13:00",traffic:210}]}),edit({},{intervals:[{from:"10:00",to:"12:00",traffic:110},{from:"10:00",to:"12:00",traffic:210}]})]){
  assert.equal(evaluateIntradayTraffic(report).cvr,null,JSON.stringify(report.intradayTraffic));assert.equal(intradayCvr(evaluateIntradayTraffic(report).cvr),"—");
 }
 assert.equal(evaluateIntradayTraffic(edit({},{verified:false})).traffic,null);
 assert.equal(evaluateIntradayTraffic({...sample,demo:false}).traffic,null);
});
test("one expandable card renders synthetic values and peak, actual absent snapshot shows neutral missing state",async()=>{
 const React=(await import("react")).default,{act,create}=await import("react-test-renderer");globalThis.IS_REACT_ACT_ENVIRONMENT=true;const Card=load("components/intraday-traffic-card.tsx",{"@/lib/m238-intraday-traffic":lib}).default;
 const flatten=n=>typeof n==="string"?n:Array.isArray(n)?n.map(flatten).join(""):n?.children?flatten(n.children):"";
 let view;try{await act(async()=>{view=create(React.createElement(Card,{report:sample}))});const text=flatten(view.toJSON());assert.match(text,/Traffic & CVR/);assert.match(text,/7,8%/);assert.match(text,/320/);assert.match(text,/SPW data s.d. 14.00 WIB/);assert.match(text,/SF data s.d. 14.00 WIB/);assert.match(text,/Peak hour: 12–14/);assert.match(text,/210 pengunjung/);assert.equal(view.root.findAllByType("details").length,1);
 await act(async()=>{view.update(React.createElement(Card,{report:{date:sample.date,total:{invoices:25}}}))});assert.doesNotMatch(flatten(view.toJSON()),/7,8%|320|210 pengunjung/);assert.match(flatten(view.toJSON()),/25 invoice SPW/);assert.match(flatten(view.toJSON()),/CVR menunggu update traffic SF/);
 }finally{if(view)await act(async()=>view.unmount())}
 const mobile=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");assert.match(mobile,/<IntradayTrafficCard report=\{daily\} control=\{intradayControl\}/);assert.doesNotMatch(mobile,/demoIntradayTraffic/);
});

test("invoice from latest SPW report survives absent, invalid, stale and mismatched SF and cutoff evidence",()=>{
 const report={date:sample.date,total:{invoices:37,amount:1234,qty:45}};
 const snapshot={...sample.intradayTraffic,mode:"live",spw:{...sample.intradayTraffic.spw,verified:false,distinctInvoices:25}};
 for(const intradayTraffic of [null,snapshot,{...snapshot,sf:{...snapshot.sf,verified:false}},{...snapshot,spw:{...snapshot.spw,distinctInvoices:37,verified:true,asOf:"16:00"}}]) {const result=evaluateIntradayTraffic({...report,intradayTraffic});assert.equal(result.invoices,37);assert.equal(result.cvr,null);}
 assert.equal(evaluateIntradayTraffic({...report,total:{invoices:0}}).invoices,0);assert.equal(evaluateIntradayTraffic({...report,total:{invoices:-1}}).invoices,null);
});
