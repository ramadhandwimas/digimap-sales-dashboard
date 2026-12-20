import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React, {useState} from 'react';
import {act, create} from 'react-test-renderer';
import ts from 'typescript';

const require=createRequire(import.meta.url);
const load=(path,mocks)=>{
 const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};
 new Function('require','module','exports',code)(name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),module,module.exports);
 return module.exports;
};
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const icon=new Proxy({},{get:()=>()=>null});
const metrics={a:{sales:100,traffic:50,transactions:4,qty:8,upt:2,period:{start:"2026-12-06",end:"2026-12-12"}},b:{sales:200,traffic:80,transactions:8,qty:16,upt:2,period:{start:"2026-12-13",end:"2026-12-19"}},products:[]};
const w11='Week 11 Q1',w12='Week 12 Q1';
const weekly=(to=w12)=>({labelA:w11,labelB:to,availableWeeks:[w11,w12],a:{lob:{}},b:{lob:{}},analysis:{},feedbackSummary:''});
const label=node=>typeof node==='string'?node:(node.children??[]).map(label).join('');
const find=(view,type,text)=>view.root.findAllByType(type).find(node=>label(node)===text);

test('Report → Weekly Reason loads the existing report only after tapping the tab',async()=>{
 const Report=load('components/mobile-dashboard-report.tsx',{
  'next/dynamic':loader=>props=>React.createElement(loader.toString().includes('weekly-reason-live-page')?'weekly-reason-fixture':'wrong-view',props),
  'lucide-react':icon,'./m238-weekly-target-report':()=>null,'@/lib/dashboard-export':{},
 }).default;
 function Harness(){const [mode,setMode]=useState('weekly');return React.createElement(Report,{mode,setMode,staff:[],period:'2026-12'});}
 let view;
 try{
  await act(async()=>{view=create(React.createElement(Harness));});
  assert.equal(view.root.findAllByType('weekly-reason-fixture').length,0);
  const reason=find(view,'button','Weekly Reason');
  assert.equal(reason.props['aria-pressed'],false);
  await act(async()=>reason.props.onClick());
  assert.equal(find(view,'button','Weekly Reason').props['aria-pressed'],true);
  assert.equal(view.root.findByType('weekly-reason-fixture').props.mobile,true);
  await act(async()=>find(view,'button','Weekly').props.onClick());
  assert.equal(view.root.findAllByType('weekly-reason-fixture').length,0);
 }finally{if(view)await act(async()=>view.unmount());}
});

test('mobile reads current and historical Weekly Reason and refreshes without writing a snapshot',async()=>{
 const events=new EventTarget(),calls=[],old={fetch:globalThis.fetch,window:globalThis.window,document:globalThis.document};
 globalThis.window=events;globalThis.document=new EventTarget();
 globalThis.fetch=async (raw,options={})=>{
  const url=new URL(raw,'https://fixture.invalid');calls.push([url,options.method??'GET']);
  const data=url.pathname==='/api/weekly-reason-metrics'?metrics:url.pathname==='/api/weekly-reason-context'?{byLob:{},feedbackCount:0}:url.pathname==='/api/weekly-reason-snapshot'?{snapshot:{data:weekly(w11)}}:weekly(url.searchParams.get('to')??w12);
  return Response.json(data);
 };
 const Reason=load('components/weekly-reason-live-page-v2.tsx',{'@/lib/dashboard-export':{},'@/lib/m238-client-cache':{cachedJson:async()=>({weeks:[{label:w11},{label:w12}]})}}).default;
 let view;
 try{
  await act(async()=>{view=create(React.createElement(Reason,{mobile:true}));});
  assert.ok(find(view,'h3',w12));
  assert.equal(calls.filter(([u])=>u.pathname==='/api/weekly').length,1);
  assert.ok(calls.some(([u])=>u.pathname==='/api/weekly'&&u.searchParams.get('from')===w11&&u.searchParams.get('to')===w12));
  assert.ok(find(view,'button','Unduh PDF'));
  assert.ok(find(view,'button','Share WhatsApp'));
  await act(async()=>view.root.findByType('select').props.onChange({target:{value:w11}}));
  assert.ok(find(view,'h3',w11));
  assert.ok(calls.some(([u])=>u.pathname==='/api/weekly-reason-snapshot'&&u.searchParams.get('readOnly')==='1'));
  const before=calls.length;
  await act(async()=>window.dispatchEvent(new Event('m238:weekly-reason-refresh')));
  assert.ok(calls.slice(before).some(([u])=>u.pathname==='/api/weekly'&&u.searchParams.get('to')===w11));
  assert.ok(calls.every(([,method])=>method==='GET'));
 }finally{
  if(view)await act(async()=>view.unmount());
  Object.assign(globalThis,old);
 }
});

test('429 on the initial period and exchange reads can both be retried without losing the selected Week',async()=>{
 const events=new EventTarget(),old={fetch:globalThis.fetch,window:globalThis.window},calls=[];
 let periodsBlocked=true,exchangeBlocked=true,metricsBlocked=false;
 globalThis.window=events;
 globalThis.fetch=async (raw,options={})=>{
  const u=new URL(raw,'https://fixture.invalid');calls.push([u,options.method??'GET']);
  if(u.pathname==='/api/weekly'&&exchangeBlocked)return Response.json({error:'Sumber data exchange sedang sibuk. (Google Sheets 429)'},{status:503});
  const data=u.pathname==='/api/weekly-reason-metrics'?(metricsBlocked?{...metrics,a:{...metrics.a,period:{start:''}},b:{...metrics.b,period:{start:''}}}:metrics):u.pathname==='/api/weekly-reason-context'?{byLob:{},feedbackCount:0}:weekly(u.searchParams.get('to')??w12);
  return Response.json(data);
 };
 const Reason=load('components/weekly-reason-live-page-v2.tsx',{'@/lib/dashboard-export':{},'@/lib/m238-client-cache':{cachedJson:async()=>{
  if(periodsBlocked)throw new Error('Daftar Week gagal dimuat');
  return {weeks:[{label:w11},{label:w12},{label:'Week 13 Q1'}]};
 }}}).default;
 let view;
 try{
  await act(async()=>{view=create(React.createElement(Reason,{mobile:true,preferredWeek:w12}));});
  const retry=()=>find(view,'button','Coba lagi');
  assert.ok(retry()&&!retry().props.disabled);
  assert.equal(calls.length,0);
  periodsBlocked=false;await act(async()=>retry().props.onClick());
  assert.equal(view.root.findByType('select').props.value,w12);
  assert.equal(view.root.findByType('select').props.disabled,false);
  assert.ok(retry()&&!retry().props.disabled);
  assert.ok(view.root.findByProps({role:'alert'}).children.join('').includes('429'));
  exchangeBlocked=false;await act(async()=>retry().props.onClick());
  assert.ok(find(view,'h3',w12));
  metricsBlocked=true;await act(async()=>find(view,'button','Perbarui Reason').props.onClick());
  assert.equal(find(view,'h3',w12),undefined);
  assert.ok(view.root.findByProps({role:'alert'}).children.join('').includes('belum bisa diverifikasi'));
  assert.ok(calls.every(([,method])=>method==='GET'));
 }finally{if(view)await act(async()=>view.unmount());Object.assign(globalThis,old);}
});
