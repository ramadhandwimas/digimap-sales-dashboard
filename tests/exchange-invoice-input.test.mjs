import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {act,create} from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(path,mocks={}){const code=ts.transpileModule(fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;const loaded={exports:{}};new Function('require','module','exports',code)(id=>mocks[id]??require(id),loaded,loaded.exports);return loaded.exports}
const detail=load('components/exchange-detail-input.tsx');
const shared=load('components/exchange-invoice-input.tsx',{'./exchange-detail-input':detail,'./copas-invoice-check':{__esModule:true,default:()=>React.createElement('p',null,'Cek Data Copas')}}),Input=shared.default;
const stub={default:()=>null};
const mocks={'@/components/cutoff-differences':load('components/cutoff-differences.tsx',{'@/components/cutoff-correction':load('components/cutoff-correction.tsx')}),'@/components/exchange-invoice-input':shared,'@/components/spw-store-select':{SpwStoreSelect:()=>null},'@/components/copas-invoice-check':stub,'react-dom':{createPortal:children=>children}};
const Desktop=load('components/m238-data-actions.tsx',mocks).DailySalesDataActions;
const DataPage=load('app/data-tools/page.tsx',mocks).default;
const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node?.children?text(node.children):'';
const button=(view,label)=>view.root.findAllByType('button').find(node=>text(node).includes(label));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
for(const [name,Component] of [['Daily Sales modal',Desktop],['Data Upload page',DataPage]]){
 test(`${name} saves a pending exchange invoice from one input with no invoice search request`,async()=>{
  const originalFetch=globalThis.fetch,originalDocument=globalThis.document,originalWindow=globalThis.window,calls=[];let view;
  globalThis.document={body:{}};globalThis.window={dispatchEvent:()=>true};
  globalThis.fetch=async(url,options)=>{calls.push({url,method:options.method,body:JSON.parse(options.body)});return{ok:true,json:async()=>({ok:true,verified:true,added:true,noExchange:'100051953',message:'Nomor berhasil disimpan.'})}};
  try{
   await act(async()=>{view=create(React.createElement(Component,{onChanged:()=>{}}))});
   if(name==='Daily Sales modal'){await act(async()=>button(view,'Kelola Data').props.onClick());await act(async()=>button(view,'No Exchange Invoice').props.onClick())}
   const field=()=>view.root.findByProps({'aria-label':'Nomor invoice detail exchange'});
   assert.equal(view.root.findAllByType('input').length,1);
   await act(async()=>field().props.onChange({target:{value:'100051953'}}));
   await act(async()=>button(view,'Simpan Exchange Penuh / Pending').props.onClick());
   assert.equal(calls.length,0);
   await act(async()=>{await button(view,'Ya, Simpan').props.onClick();await tick()});
   assert.deepEqual(calls,[{url:'/api/data-upload-ops',method:'POST',body:{action:'exchange',noExchange:'100051953'}}]);
   assert.equal(field().props.value,'');
   assert.ok(text(view.toJSON()).includes('Tersimpan & terverifikasi'));
   assert.ok(text(view.toJSON()).includes('Nomor berhasil disimpan.'));
  }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch;globalThis.document=originalDocument;globalThis.window=originalWindow}
 });
}

test('failed save keeps the pending invoice and double tapping submits only once',async()=>{
 const originalFetch=globalThis.fetch,busy=[];let view,finish,calls=0;
 globalThis.fetch=()=>{calls++;return new Promise(resolve=>{finish=resolve})};
 try{
  await act(async()=>{view=create(React.createElement(Input,{onBusyChange:value=>busy.push(value)}))});
  const field=()=>view.root.findByProps({'aria-label':'Nomor invoice detail exchange'});
  assert.equal(button(view,'Simpan Exchange Penuh / Pending').props.disabled,true);
  await act(async()=>field().props.onChange({target:{value:'00100051953'}}));
  await act(async()=>button(view,'Simpan Exchange Penuh / Pending').props.onClick());
  assert.equal(calls,0);
  await act(async()=>{const click=button(view,'Ya, Simpan').props.onClick;click();click();await tick()});
  assert.equal(calls,1);assert.equal(field().props.disabled,true);
  await act(async()=>{finish({ok:false,json:async()=>({error:'Koneksi gagal.'})});await tick()});
  assert.equal(field().props.value,'00100051953');assert.equal(button(view,'Simpan Exchange Penuh / Pending').props.disabled,false);assert.deepEqual(busy,[true,false]);
  assert.ok(text(view.toJSON()).includes('Koneksi gagal.'));
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});

test("Exchange provides one input, searchable history, and Data Copas check in one screen",async()=>{
 let view; const old=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({period:'2026-12',rows:[],pending:['100051953']})}};
 try{await act(async()=>{view=create(React.createElement(Input))});
 const tabs=view.root.findByProps({"aria-label":"Menu Exchange"});
 assert.equal(tabs.findAllByType('button').length,3);
 await act(async()=>button(view,"Riwayat").props.onClick());
 assert.match(text(view.toJSON()),/100051953/);assert.equal(calls.length,1);assert.equal(calls[0].options.method,undefined);
 await act(async()=>view.root.findByProps({"aria-label":"Cari invoice riwayat"}).props.onChange({target:{value:'99999'}}));
 assert.doesNotMatch(text(view.toJSON()),/100051953/);
 await act(async()=>button(view,"Cek / Cancel").props.onClick());assert.match(text(view.toJSON()),/Cek Data Copas/);
 await act(async()=>button(view,"Input").props.onClick());assert.equal(view.root.findAllByType('input').length,1);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=old}
});

test("an unverified 200 response preserves invoice and never shows verified success",async()=>{
 let view;const old=globalThis.fetch;globalThis.fetch=async()=>({ok:true,json:async()=>({ok:true,added:true,noExchange:'100051953'})});
 try{await act(async()=>{view=create(React.createElement(Input))});
 const field=()=>view.root.findByProps({'aria-label':'Nomor invoice detail exchange'});
 await act(async()=>field().props.onChange({target:{value:'100051953'}}));
 await act(async()=>button(view,'Simpan Exchange Penuh / Pending').props.onClick());
 await act(async()=>{await button(view,'Ya, Simpan').props.onClick();await tick()});
 assert.equal(field().props.value,'100051953');assert.doesNotMatch(text(view.toJSON()),/Tersimpan & terverifikasi/);assert.match(text(view.toJSON()),/belum terverifikasi/);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=old}
});
