import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {act,create} from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(path,mocks={}){const code=ts.transpileModule(fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,loaded={exports:{}};new Function('require','module','exports',code)(id=>mocks[id]??require(id),loaded,loaded.exports);return loaded.exports}
const SpwStoreSelect=load('components/spw-store-select.tsx');
const {DailySalesDataActions:Daily,SohDataActions:Soh}=load('components/m238-data-actions.tsx',{'@/components/cutoff-differences':load('components/cutoff-differences.tsx',{'@/components/cutoff-correction':load('components/cutoff-correction.tsx')}),'@/components/exchange-invoice-input':{default:()=>null},'@/components/copas-invoice-check':{default:()=>null},'@/components/spw-store-select':SpwStoreSelect});
const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node?.children?text(node.children):'';
const button=(view,label)=>view.root.findAllByType('button').find(node=>text(node).includes(label));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const response=body=>({ok:true,json:async()=>body});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;

test('embedded Cut Off uses a reviewed plan, locks inputs, and clears the plan when its date changes',async()=>{
 const originalFetch=globalThis.fetch,originalWindow=globalThis.window,calls=[],busy=[];let view,finish,changed=0;
 globalThis.window={dispatchEvent:()=>true};
 globalThis.fetch=async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,body});if(body.dryRun){await new Promise(resolve=>{finish=resolve});return response({planId:'plan',newCount:1,isBalanced:true,bulkSales:[],bulkSalesCount:0})}return response({rows:1})};
 try{
  await act(async()=>{view=create(React.createElement(Daily,{tool:'cutoff',onChanged:()=>{changed++},onBusyChange:v=>busy.push(v)}))});
  assert.equal(view.root.findAllByProps({role:'dialog'}).length,0);assert.equal(button(view,'Kelola Data'),undefined);
  await act(async()=>{button(view,'Cek Data Terlebih Dahulu').props.onClick();button(view,'Cek Data Terlebih Dahulu').props.onClick();await tick()});
  assert.equal(calls.length,1);assert.equal(view.root.findByProps({'aria-label':'Tanggal atau bulan Cut Off'}).props.disabled,true);
  await act(async()=>{finish();await tick()});assert.equal(button(view,'Konfirmasi Cut Off').props.disabled,false);
  await act(async()=>view.root.findByProps({'aria-label':'Tanggal atau bulan Cut Off'}).props.onChange({target:{value:'2026-10-01'}}));assert.equal(button(view,'Konfirmasi Cut Off'),undefined);
  await act(async()=>{button(view,'Cek Data Terlebih Dahulu').props.onClick();await tick()});await act(async()=>{finish();await tick()});
  await act(async()=>{button(view,'Konfirmasi Cut Off').props.onClick();await tick()});
  assert.deepEqual(calls.at(-1),{url:'/api/data-upload-ops',body:{action:'cutoff',mode:'date',value:'2026-10-01',planId:'plan'}});assert.equal(changed,1);assert.equal(busy[0],false);assert.equal(busy.at(-1),false);assert.ok(busy.includes(true));
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch;globalThis.window=originalWindow}
});

for(const [Component,tool] of [[Daily,'spw-clear'],[Soh,'soh-clear']])test(`${tool} remains inline, requires confirmation and role-authorized endpoint, and submits once`,async()=>{
 const originalFetch=globalThis.fetch,originalConfirm=globalThis.confirm,originalWindow=globalThis.window,calls=[];let view,approved=false,finish;
 globalThis.window={dispatchEvent:()=>true};globalThis.confirm=()=>approved;globalThis.fetch=async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});await new Promise(resolve=>{finish=resolve});return response({message:'Selesai'})};
 try{
  await act(async()=>{view=create(React.createElement(Component,{tool,onChanged:()=>{}}))});
  assert.equal(view.root.findAllByProps({role:'dialog'}).length,0);assert.equal(button(view,'Ya, Clear').props.disabled,false);
  assert.equal(view.root.findAllByProps({'aria-label':'Passcode Admin'}).length,0);
  await act(async()=>button(view,'Ya, Clear').props.onClick());assert.equal(calls.length,0);
  approved=true;await act(async()=>{button(view,'Ya, Clear').props.onClick();button(view,'Ya, Clear').props.onClick();await tick()});
  assert.deepEqual(calls,[{url:'/api/data-tools',body:{action:tool==='spw-clear'?'clear-spw':'clear-soh'}}]);assert.equal(button(view,'Memproses...').props.disabled,true);
  await act(async()=>{finish();await tick()});assert.ok(text(view.toJSON()).includes('Selesai'));
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch;globalThis.confirm=originalConfirm;globalThis.window=originalWindow}
});

test('embedded SPW upload retains M238/M996 choices and sends the selected source store',async()=>{
 const originalFetch=globalThis.fetch,originalWindow=globalThis.window,calls=[];let view;
 globalThis.window={setTimeout,dispatchEvent:()=>true};globalThis.fetch=async(url,options)=>{calls.push({url,store:options.body.get('store'),file:options.body.get('file').name});return response({fast:{ok:true},combinedAmount:50,sources:[]})};
 const fileInput={files:[new File(['mock'],'m996.xlsx')],value:'m996.xlsx'};
 try{
  await act(async()=>{view=create(React.createElement(Daily,{tool:'spw-upload',onChanged:()=>{}}),{createNodeMock:element=>element.type==='input'?fileInput:null})});
  assert.deepEqual(view.root.findAllByType('option').map(node=>node.props.value),['M238','M996']);
  await act(async()=>view.root.findByType('select').props.onChange({target:{value:'M996'}}));
  await act(async()=>{button(view,'Upload SPW M996').props.onClick();await tick()});
  assert.deepEqual(calls,[{url:'/api/upload-spw',store:'M996',file:'m996.xlsx'}]);assert.equal(fileInput.value,'');
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch;globalThis.window=originalWindow}
});

test('SPW conflict stops pending status, preserves the file and does not refresh or retry',async()=>{
 const originalFetch=globalThis.fetch,originalWindow=globalThis.window;let view,finish,calls=0,refreshed=0;
 globalThis.window={dispatchEvent:()=>true};
 globalThis.fetch=async()=>{calls++;return new Promise(resolve=>{finish=()=>resolve({ok:false,status:409,json:async()=>({error:'Kunci SPW belum terverifikasi.'})})})};
 const fileInput={files:[new File(['mock'],'spw.xls')],value:'spw.xls'};
 try{
  await act(async()=>{view=create(React.createElement(Daily,{tool:'spw-upload',onChanged:()=>{refreshed++}}),{createNodeMock:e=>e.type==='input'?fileInput:null})});
  const upload=button(view,'Upload SPW M238').props.onClick;
  await act(async()=>{void upload();void upload();await tick()});
  assert.equal(button(view,'Menunggu konfirmasi simpan…').props.disabled,true);
  await act(async()=>{finish();await tick()});
  assert.equal(button(view,'Upload SPW M238').props.disabled,false);
  assert.match(text(view.toJSON()),/Kunci SPW belum terverifikasi/);
  assert.doesNotMatch(text(view.toJSON()),/Processing Sales|Menunggu konfirmasi simpan/);
  assert.equal(fileInput.value,'spw.xls');assert.equal(calls,1);assert.equal(refreshed,0);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch;globalThis.window=originalWindow}
});

test('SPW save stays confirmed if the report refresh fails',async()=>{
 const originalFetch=globalThis.fetch,originalWindow=globalThis.window;let view,refreshed=0;
 globalThis.window={dispatchEvent:()=>true};
 globalThis.fetch=async()=>response({fast:{ok:true},dailySummaryCache:{ok:false},combinedAmount:50,processedRows:1});
 const fileInput={files:[new File(['mock'],'spw.xls')],value:'spw.xls'};
 try{
  await act(async()=>{view=create(React.createElement(Daily,{tool:'spw-upload',onChanged:()=>{refreshed++;throw new Error('refresh failed')}}),{createNodeMock:e=>e.type==='input'?fileInput:null})});
  await act(async()=>{await button(view,'Upload SPW M238').props.onClick()});
  assert.match(text(view.toJSON()),/SPW M238 tersimpan/);
  assert.match(text(view.toJSON()),/Ringkasan belum berhasil diperbarui. Jangan upload ulang/);
  assert.doesNotMatch(text(view.toJSON()),/Status simpan SPW belum terkonfirmasi/);
  assert.equal(fileInput.value,'');assert.equal(refreshed,1);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch;globalThis.window=originalWindow}
});

test("Cut Off shows date and both totals for a voucher-excluded conflict without allowing confirmation",async()=>{
 const previousFetch=globalThis.fetch,previousWindow=globalThis.window;let view;
 const t=(qty)=>({count:1,qty,amount:3325000});
 globalThis.window={dispatchEvent:()=>true};globalThis.fetch=async()=>({ok:false,status:409,json:async()=>({error:"Cek rincian",voucherExcluded:{count:2,amount:7000000,storedCount:2,storedAmount:7000000},differences:[{date:"2026-12-02",store:"M238",spw:t(1),copas:t(2),raw:t(2),deltaAmount:0,spwOnly:t(1),copasOnly:t(2),rawOnly:t(2)}]})});
 try{await act(async()=>{view=create(React.createElement(Daily,{tool:"cutoff",onChanged:()=>{}}))});await act(async()=>{await button(view,"Cek Data Terlebih Dahulu").props.onClick()});
 const rendered=text(view.toJSON());assert.match(rendered,/2 Des 2026/);assert.match(rendered,/Rp0 · Detail berbeda/);assert.match(rendered,/3\.325\.000/);assert.match(rendered,/7\.000\.000/);assert.match(rendered,/1 qty/);assert.match(rendered,/2 qty/);assert.equal(button(view,"Konfirmasi Cut Off"),undefined);
 await act(async()=>view.root.findByProps({"aria-label":"Tanggal atau bulan Cut Off"}).props.onChange({target:{value:"2026-12-03"}}));assert.equal(view.root.findAllByProps({"aria-label":"Rincian selisih Cut Off"}).length,0);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=previousFetch;globalThis.window=previousWindow}
});
