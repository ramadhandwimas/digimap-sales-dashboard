import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import React from 'react';
import {act,create} from 'react-test-renderer';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const load=(file,mocks={})=>{const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(id=>id in mocks?mocks[id]:require(id),mod,mod.exports);return mod.exports};
const lib=load('lib/m238-incentive-picture.ts');
const keys=['mac','iphone','ipad','watch','accessories','qoala'];
const row=(id,name,values)=>({id,name,incentive:{...Object.fromEntries(keys.map((k,i)=>[k,values[i]])),total:values.reduce((a,b)=>a+b,0)},qty:{}});
const source={from:'2026-12-01',to:'2026-12-25',rows:[row('1','Zero',[0,0,0,0,0,0]),row('2','Alpha & Beta',[20000,35000,15000,10000,10000,5000]),row('3','Small',[0,15000,0,0,0,0])],total:110000};
test('incentive picture reconciles each category, ranks every staff and retains zero rows',()=>{
 const result=lib.incentivePictureRows(source);assert.deepEqual(result.staff.map(x=>x.name),['Alpha & Beta','Small','Zero']);
 assert.equal(result.device,95000);assert.equal(result.totals.total,110000);assert.equal(result.earning,2);
 const summary=lib.incentivePictureSvg(source,'summary','2026-12-25T05:00:00Z',true);
 const detail=lib.incentivePictureSvg(source,'detail','2026-12-25T05:00:00Z');
 assert.match(summary.svg,/DEVICE/);assert.match(summary.svg,/Alpha &amp; Beta/);assert.match(summary.svg,/Zero/);assert.match(summary.svg,/bukan incentive yang sudah dicairkan/);
 assert.match(summary.svg,/DATA SIMULASI/);assert.doesNotMatch(detail.svg,/DATA SIMULASI/);assert.match(detail.svg,/IPHONE/);assert.match(detail.svg,/QOALA/);
 assert.throws(()=>lib.incentivePictureRows({...source,total:999}),/belum sesuai/);
 assert.throws(()=>lib.incentivePictureRows({...source,rows:[{...source.rows[0],incentive:{total:0}}]}),/belum lengkap/);
});
test('share button uses current displayed data and invalidates period/data or mode without extra requests',async()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;const oldWindow=globalThis.window;globalThis.window=new EventTarget();
 const requested=[];let complete;let rendered;
 const Share=load('components/incentive-picture-share.tsx',{'@/lib/m238-incentive-picture':{...lib,makeIncentivePicture:(data,mode)=>{requested.push({data,mode});return new Promise(resolve=>complete=resolve)}},'@/lib/m238-share-cancelled':{shareWasCancelled:()=>false}}).default;
 const textOf=x=>typeof x==='string'?x:Array.isArray(x)?x.map(textOf).join(''):x?.children?textOf(x.children):'';
 const button=(label)=>rendered.root.findAllByType('button').find(x=>textOf(x).includes(label));
 try{
  await act(async()=>{rendered=create(React.createElement(Share,{data:source}))});
  await act(async()=>button('Siapkan foto WhatsApp').props.onClick());
  assert.equal(requested[0].data,source);
  await act(async()=>button('Detail LOB').props.onClick());
  await act(async()=>complete(new Blob(['png'],{type:'image/png'})));
  assert.equal(rendered.root.findAllByType('img').length,0);
  await act(async()=>button('Siapkan foto WhatsApp').props.onClick());
  assert.equal(requested[1].mode,'detail');
  await act(async()=>complete(new Blob(['png'],{type:'image/png'})));
  assert.equal(rendered.root.findAllByType('img').length,1);
  await act(async()=>rendered.update(React.createElement(Share,{data:{...source,from:'2026-12-02'}})));
  assert.equal(rendered.root.findAllByType('img').length,0);
 }finally{if(rendered)await act(async()=>rendered.unmount());globalThis.window=oldWindow}
});
