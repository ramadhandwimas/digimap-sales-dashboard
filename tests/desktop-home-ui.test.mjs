import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const req=createRequire(import.meta.url),React=req("react"),renderer=req("react-test-renderer");
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function load(file,resolve){const mod={exports:{}};new Function("require","module","exports",ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(resolve,mod,mod.exports);return mod.exports}
const roster=load("lib/lob-monitor-roster.ts",req),day=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date()),period=day.slice(0,7);
const chart=Object.fromEntries(["CartesianGrid","Line","LineChart","ReferenceLine","ResponsiveContainer","Tooltip","XAxis","YAxis"].map(n=>[n,n]));
const panels=load("components/m238-desktop-home.tsx",name=>name==="@/lib/lob-monitor-roster"?roster:name==="recharts"?chart:name==="next/link"?"a":req(name));
const Overview=load("components/overview-main.tsx",name=>name==="@/components/m238-desktop-home"?panels:name==="@/components/overview-export-actions"?()=>null:name==="recharts"?chart:req(name)).default;
const fixture={period,summary:{amount:250,achievement:25,gap:750,device:200,accessories:30,vas:20,estimate:{},point:{},upt:1,atv:250,invoices:1,status:"On Track"},target:{amount:1000,device:800,accessories:100,vas:100},daily:[{date:day,amount:250}],staff:[],team:{avgUpt:1},lfl:null};
const plain=node=>typeof node==="string"?node:Array.isArray(node)?node.map(plain).join(""):node?.children?plain(node.children):"";
test("desktop Home loads one period and read-only closing checks; refresh and mobile stay separate",async()=>{
 const savedFetch=globalThis.fetch,savedWindow=globalThis.window;let root,fail=false;
 const requests=[],mq=new EventTarget();mq.matches=true;
 globalThis.window=Object.assign(new EventTarget(),{matchMedia:()=>mq,setInterval,clearInterval});
 globalThis.fetch=async (href,options)=>{
  assert.ok(!options?.method||options.method==="GET");requests.push(href);
  const path=new URL(href,"https://test.local").pathname;
  const data={
   "/api/overview":fixture,
   "/api/upload-status":{spw:{timestamp:"2026-12-15T13:00:00Z",rows:10}},
   "/api/lob-champion-monitor":{firstDate:day,days:{[day]:["Mac","iPad"]}},
   "/api/lob-champion-roster":{date:day,shifts:{Mac:"on",iPad:"off","Apple Watch":"on",AirPods:"on"}},
  };
  assert.ok(path in data);
  return {ok:path!=="/api/lob-champion-monitor"||!fail,json:async()=>data[path]};
 };
 try{
  await renderer.act(async()=>{root=renderer.create(React.createElement(Overview,{period,setPeriod(){}}))});
  const get=()=>plain(root.toJSON());assert.match(get(),/Ringkasan toko/);
  assert.match(get(),/Sales vs Target/);assert.match(get(),/Perlu dicek/);
  assert.match(get(),/Rp250/);assert.match(get(),/Rp1\.000/);
  assert.match(get(),/2\/4 masuk/);assert.match(get(),/Aprilia Nur Rachmawati/);
  assert.match(get(),/OFF/);assert.match(get(),/Sudah report \(toko\)/);
  assert.ok(root.root.findAllByType("a").some(a=>a.props.href==="/data-tools#cut-off"));
  assert.equal(root.root.findAllByType("select").length,1);
  fail=true;
  await renderer.act(async()=>{assert.equal(window.dispatchEvent(new Event("m238:overview-refresh",{cancelable:true})),false)});
  assert.ok(requests.some(r=>r.includes("refresh=1")));assert.match(get(),/Belum terverifikasi/);
  assert.doesNotMatch(get(),/Belom report|0\/4 masuk/);
  const prior=requests.length;
  await renderer.act(async()=>{mq.matches=false;mq.dispatchEvent(new Event("change"))});
  assert.doesNotMatch(get(),/Ringkasan toko|Perlu dicek/);
  assert.match(get(),/Store Performance/);
  assert.equal(window.dispatchEvent(new Event("m238:overview-refresh",{cancelable:true})),true);
  assert.equal(requests.length,prior);
 }finally{
  await renderer.act(async()=>root?.unmount());globalThis.fetch=savedFetch;globalThis.window=savedWindow;
 }
});
