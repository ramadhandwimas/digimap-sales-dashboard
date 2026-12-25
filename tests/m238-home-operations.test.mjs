import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {createRequire} from "node:module";
import React from "react";
import {act,create} from "react-test-renderer";
const req=createRequire(import.meta.url),src=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
function load(p,mocks={}){const m={exports:{}};new Function("require","module","exports",ts.transpileModule(src(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(id=>mocks[id]??(id.endsWith(".css")?{badge:"badge"}:req(id)),m,m.exports);return m.exports}
const model=load("lib/m238-home-operations.ts");
const now=Date.parse("2026-12-25T05:30:00Z"),day="2026-12-25",status={spwDate:day,cutoffDate:"2026-12-24",snapshotAt:new Date(now).toISOString()};
test("status dates distinguish recently read source from absent, stale and failed data; no claim of audit",()=>{
 assert.equal(model.dataStatusTone(status,day,now,false,false),"Data terbaca");
 assert.equal(model.dataStatusTone({...status,spwDate:"2026-12-24"},day,now,false,false),"Perlu dicek");
 assert.equal(model.dataStatusTone(status,day,now+400000,false,false),"Perlu dicek");
 assert.equal(model.dataStatusTone(status,day,now,true,false),"Belum terverifikasi");
 assert.equal(model.dataStatusTone(status,day,now,false,true),"Memeriksa");
 assert.equal(model.dataStatusTone({...status,snapshotAt:null},day,now,false,false),"Belum terverifikasi");
});
const staff=(id,extra={})=>({id,name:"Staff "+id,scheduledForSales:true,position:"Sales Assistant",status:"IN",amount:200,accessories:20,vas:10,targets:{amount:1000,accessories:100,vas:100},...extra});
test("daily focus includes zero sales but excludes off, supervisor, staff without target and not started; selects weakest category",()=>{
 const data={date:day,validationStatus:"MATCH",fastSource:"primary",staff:[staff("A"),staff("B",{amount:0,accessories:0,vas:0}),staff("C",{status:"OFF"}),staff("D",{position:"SPV"}),staff("E",{liveStatus:"Belum Masuk Shift"}),staff("F",{scheduledForSales:false}),staff("G",{targets:{amount:0,accessories:0,vas:0}}),staff("H",{amount:600,accessories:200,vas:60})]};
 const rows=model.dailyFocus(data,day);assert.deepEqual(rows.map(r=>r.id),["B","A","H"]);assert.equal(rows[1].label,"VAS");assert.equal(rows[1].gap,90);
 for(const s of ["CLEARED","MISMATCH","CACHE_ERROR","PENDING_CLASSIFICATION","NO_CACHE"])assert.equal(model.dailyFocus({...data,validationStatus:s},day),null);
 assert.equal(model.dailyFocus({...data,date:"2026-12-24"},day),null);
 assert.equal(model.dailyFocus({...data,scheduleSource:"Schedule weekly (not found)"},day),null);
});
test("queue aggregate keeps only operational fields, excludes cancelled and completed and finds oldest waiting",()=>{
 const q=model.queueSummary([{number:"A-003",status:"waiting",createdAt:"2026-12-25T05:25:00Z",member:"private"},{number:"A-001",status:"waiting",createdAt:"2026-12-25T05:20:00Z",member:"private"},{number:"A-002",status:"checking",createdAt:"2026-12-25T05:15:00Z"},{number:"A-004",status:"completed",createdAt:"2026-12-25T04:00:00Z"}],day,new Date(now).toISOString(),"store");
 assert.equal(q.waiting,2);assert.equal(q.checking,1);assert.equal(q.oldest.number,"A-001");assert.equal(JSON.stringify(q).includes("private"),false);
});
test("Home operations card is collapsed and only loads Daily Sales when opened; no periodic polling",async()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;let calls=0,view;
 const Component=load("components/home-operational-insights.tsx",{"@/lib/m238-home-operations":model,"@/lib/m238-client-cache":{cachedJson:async()=>{calls++;return{date:model.jakartaDay(),staff:[],validationStatus:"MATCH",fastSource:"primary"}}}}).default;
 try{await act(async()=>{view=create(React.createElement(Component,{status:{snapshotAt:new Date().toISOString(),spwDate:model.jakartaDay(),cutoffDate:model.jakartaDay()},queue:null,queueFailed:false,refreshKey:0,failed:false,refreshing:false}))});assert.equal(calls,0);
 const buttons=view.root.findAllByType("button");assert.equal(buttons.length,2);assert.equal(buttons[1].props["aria-expanded"],false);
 await act(async()=>{buttons[1].props.onClick()});assert.equal(calls,1);assert.equal(view.root.findAllByType("button")[1].props["aria-expanded"],true);
 await act(async()=>{view.root.findAllByType("button")[0].props.onClick()});assert.equal(calls,1);
 }finally{if(view)await act(async()=>view.unmount())}
});
