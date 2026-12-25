import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import React from "react";
import renderer,{act} from "react-test-renderer";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const Icon=()=>null;
const keys=["amount","device","accessories","vas"];
const labels={amount:"Total Value",device:"Device",accessories:"ACC",vas:"VAS"};
const staff=(name,amount=100)=>({name,target:{amount,device:80,accessories:10,vas:10},actual:{amount:50,device:40,accessories:5,vas:5}});
const weeks=[{from:"2026-12-13",to:"2026-12-19",label:"Week 12 Q1"},{from:"2026-12-20",to:"2026-12-26",label:"Week 13 Q1"}];
function fixture(){
 const mod={exports:{}},deps={
  "react":React,"lucide-react":{FileDown:Icon,Share2:Icon,Target:Icon,X:Icon,ChevronRight:Icon},
  "@/lib/m238-target-progress":{TARGET_LABELS:labels,targetProgressMetric:(r,k)=>({target:r.target[k],actual:r.actual[k],gap:r.target[k]-r.actual[k],ach:50})},
  "@/lib/m238-week-periods":{appleWeeksInMonth:()=>weeks,appleWeekOption:w=>w.label},
  "@/lib/m238-team-monthly-targets":{TEAM_TARGET_KEYS:keys},
  "@/lib/m238-target-progress-picture":{targetDate:d=>d,targetMoney:v=>String(v),targetPercent:v=>v+"%"},
  "@/lib/m238-share-cancelled":{shareWasCancelled:()=>false},
 };
 const code=ts.transpileModule(read("components/m238-weekly-target-report.tsx"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 new Function("require","module","exports",code)(n=>deps[n]||require(n),mod,mod.exports);
 return mod.exports.default;
}
const down={pointerId:1,clientX:30,clientY:50};
const moved={pointerId:1,clientX:32,clientY:90};
function click(button,detail=1){button.props.onClick({detail})}
test("no global content-card scale is applied by touch-active theme rules",()=>{
 for(const path of ["app/mobile-dashboard.css","components/mobile-dashboard-styles.ts"]){
  const css=read(path);
  assert.doesNotMatch(css,/\.m238m-card:active\s*\{/);
  assert.doesNotMatch(css,/\.m238m-click-card:active\s*>\s*\.m238m-card\s*\{/);
  assert.doesNotMatch(css,/\.m238m-hero-button\s+\.m238m-card:active/);
 }
 const css=read("app/mobile-dashboard.css");
 assert.match(css,/\.m238m-target-progress\{[^}]*transform:none!important;animation:none!important/);
 assert.match(css,/\.m238m-target-staff-toggle:active\{transform:none!important\}/);
});
test("scrolling cannot open target or staff rows; tap and keyboard work, period changes reset expansion",async()=>{
 const previous={fetch:globalThis.fetch,window:globalThis.window,act:globalThis.IS_REACT_ACT_ENVIRONMENT};
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 globalThis.window={scrollY:0};
 let roster=[staff("Alpha"),staff("Beta")],calls=0;
 globalThis.fetch=async()=>{calls++;return Response.json({mode:"weekly",from:weeks[0].from,to:weeks[0].to,asOf:weeks[0].to,missingDates:[],missingTargetMonths:[],shareTotal:1,staff:roster,store:staff("Store")})};
 let tree;
 try{
  const C=fixture();
  await act(async()=>{tree=renderer.create(React.createElement(C,{period:"2026-12",selected:weeks[0].from,weekPeriods:weeks}))});
  const opener=()=>tree.root.findByProps({className:"m238m-target-progress-opener",type:"button"});
  const rowButtons=()=>tree.root.findAll(n=>n.type==="button"&&n.props.className==="m238m-target-staff-toggle");
  assert.equal(opener().props["aria-expanded"],false);
  await act(async()=>{const b=opener();b.props.onPointerDown(down);b.props.onPointerMove(moved);b.props.onPointerUp(moved);click(b)});
  assert.equal(opener().props["aria-expanded"],false);assert.equal(calls,0);
  await act(async()=>{const b=opener();b.props.onPointerDown(down);b.props.onPointerUp(down);click(b)});
  assert.equal(opener().props["aria-expanded"],true);assert.equal(calls,1);
  assert.equal(rowButtons().length,2);assert.ok(rowButtons().every(b=>!b.props["aria-expanded"]));
  await act(async()=>{const b=rowButtons()[0];b.props.onPointerDown(down);globalThis.window.scrollY=40;b.props.onPointerCancel(down);click(b)});
  assert.equal(rowButtons()[0].props["aria-expanded"],false);
  globalThis.window.scrollY=0;
  await act(async()=>{const b=rowButtons()[0];b.props.onPointerDown(down);b.props.onPointerUp(down);click(b)});
  assert.equal(rowButtons()[0].props["aria-expanded"],true);assert.equal(rowButtons()[1].props["aria-expanded"],false);
  await act(async()=>{click(rowButtons()[1],0)});assert.equal(rowButtons()[1].props["aria-expanded"],true);
  await act(async()=>{click(rowButtons()[1],0)});assert.equal(rowButtons()[1].props["aria-expanded"],false);
  roster=[staff("Beta"),staff("Alpha")];
  await act(async()=>{tree.root.findAllByType("button").find(b=>b.props.children==="Update aktual").props.onClick()});
  assert.equal(rowButtons()[0].props["aria-expanded"],false);assert.equal(rowButtons()[1].props["aria-expanded"],true);
  await act(async()=>{tree.root.findByProps({"aria-label":"Week target"}).props.onChange({target:{value:weeks[1].from}})});
  assert.ok(rowButtons().every(b=>!b.props["aria-expanded"]));
 }finally{if(tree)await act(async()=>tree.unmount());globalThis.fetch=previous.fetch;globalThis.window=previous.window;globalThis.IS_REACT_ACT_ENVIRONMENT=previous.act}
});
