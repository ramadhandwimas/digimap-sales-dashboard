import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const mod={exports:{}},source=readFileSync(new URL("../lib/presentation-compare-client.ts",import.meta.url),"utf8");
new Function("module","exports",ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {fetchPresentationCompare,matchesPresentationWeeks}=mod.exports;
const a={year:"2026",label:"Week 11 Q1",firstDate:"2026-12-06"},b={year:"2026",label:"Week 12 Q1",firstDate:"2026-12-13"};
const side={scheme:{},lob:{},vas:{}};
const report={yearA:a.year,yearB:b.year,labelA:a.label,labelB:b.label,a:side,b:side,availableWeekEntries:[a,b],periodA:{start:a.firstDate,end:"2026-12-12"},periodB:{start:b.firstDate,end:"2026-12-19"}};
const cmp=(fetcher,signal=new AbortController().signal)=>fetchPresentationCompare("/api/weekly-stable",signal,fetcher);
test("good compare and exact week/year reuse",async()=>{const data=await cmp(async()=>Response.json(report));assert.deepEqual(data,report);assert.equal(matchesPresentationWeeks(data,a,b),true);assert.equal(matchesPresentationWeeks(data,{...a,year:"2025"},b),false);assert.equal(matchesPresentationWeeks(data,b,a),false)});
test("HTML 503 then good JSON recovers without another tap",async()=>{let n=0;assert.deepEqual(await cmp(async()=>++n===1?new Response("<html>unavailable</html>",{status:503,headers:{"content-type":"text/html"}}):Response.json(report)),report);assert.equal(n,2)});
test("malformed JSON is retried once and never exposes WebKit's parser text",async()=>{let n=0;await assert.rejects(cmp(async()=>{n++;return new Response("{",{headers:{"content-type":"application/json"}})}),/server belum mengirim data/i);assert.equal(n,2)});
test("network failures recover once, aborted and expired requests do not loop",async()=>{let n=0;assert.deepEqual(await cmp(async()=>{if(!n++)throw new TypeError("The string did not match the expected pattern.");return Response.json(report)}),report);assert.equal(n,2);n=0;await assert.rejects(cmp(async()=>{n++;return new Response("",{status:401})}),/Sesi dashboard habis/);assert.equal(n,1);n=0;await assert.rejects(cmp(async()=>{n++;throw new DOMException("aborted","AbortError")}),{name:"AbortError"});assert.equal(n,1)});
test("rejects unexpected response instead of fabricating sales",async()=>{await assert.rejects(cmp(async()=>Response.json({...report,a:null})),/belum mengirim data/);});
test("presentation panel uses the first matching response, then refreshes explicitly",async()=>{
 const React=await import("react"),{act,create}=await import("react-test-renderer");
 const original=globalThis.IS_REACT_ACT_ENVIRONMENT;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const compile=(path,resolve)=>{
  const out={exports:{}},src=readFileSync(new URL(path,import.meta.url),"utf8");
  const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function("require","module","exports",js)(resolve,out,out.exports);return out.exports;
 };
 const {createRequire}=await import("node:module"),req=createRequire(import.meta.url);
 const select=compile("../lib/presentation-selection.ts",req);
 let calls=[],exported=[];
 const Component=compile("../components/spv-presentation.tsx",name=>{
  if(name==="@/lib/presentation-selection")return select;
  if(name==="@/lib/presentation-compare-client")return {...mod.exports,fetchPresentationCompare:(url,signal)=>fetchPresentationCompare(url,signal,async input=>{calls.push(input);return Response.json(report)})};
  if(name==="@/lib/weekly-presentation-client")return {prepareWeeklyPresentation:async(data,filename)=>{exported.push(data.labelB);return new File(["test"],filename+".pptx")}};
  return req(name);
 }).default;
 let view;
 try{
  await act(async()=>{view=create(React.createElement(Component))});
  assert.deepEqual(calls,["/api/weekly-stable"]);
  assert.ok(view.root.findByProps({className:"spv-comparison"}));
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,630))});
  assert.equal(view.root.findByType("a").props.download.endsWith(".pptx"),true);
  assert.deepEqual(exported,["Week 12 Q1"]);
  await act(async()=>{view.root.findByProps({"aria-label":"Perbarui compare"}).props.onClick()});
  assert.equal(calls.length,2);
  assert.match(calls[1],/from=Week\+11\+Q1&to=Week\+12\+Q1/);
 } finally {if(view)await act(async()=>view.unmount());globalThis.IS_REACT_ACT_ENVIRONMENT=original}
});
