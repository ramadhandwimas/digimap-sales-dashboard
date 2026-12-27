import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {act,create} from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const source=fs.readFileSync(new URL('../components/promo-board-v9.tsx',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,module={exports:{}};
const mocks={'@/lib/promo-board-demo':{},'@/lib/promo-board-accessory-client':{activeAccessory:async()=>null},'@/lib/promo-board-insights':{activePromoPrice:p=>p.promotionPrice},'@/lib/promo-board-catalog':{buildPromoCatalog:()=>[],mergeFirstPartyAccessoryProducts:products=>products},'@/components/promo-board-promo-list':{default:()=>null},'@/components/promo-board-accessories':{default:()=>null}};
const cacheModule={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(new URL('../lib/promo-board-client.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(cacheModule,cacheModule.exports);
mocks['@/lib/promo-board-client']=cacheModule.exports;
mocks['@/components/qoala-bundle-quote']={default:()=>null};
mocks['next/dynamic']={default:()=>()=>null};
test.beforeEach(()=>cacheModule.exports.clearPromoCache());
new Function('require','module','exports',code)(id=>mocks[id]?{__esModule:true,...mocks[id]}:require(id),module,module.exports);const Board=module.exports.default;
const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node?.children?text(node.children):'';
const button=(view,label)=>view.root.findAllByType('button').find(node=>text(node).includes(label));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const response=(body,ok=true,status=200)=>({ok,status,json:async()=>body});
const preview={fileName:'device.xlsx',products:[],issues:[],blockingErrors:0,totalSku:8,totalRows:8,priceListDate:'2026-10-23',warnings:[]};
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.window={setTimeout,clearTimeout};
async function openUpload(view){await act(async()=>view.root.findByProps({'aria-label':'Manage Pricelist'}).props.onClick());await act(async()=>button(view,'Update Device Pricelist').props.onClick())}

test('Device update uses a visible native file input, sends one preview then activates the same file',async()=>{
 const originalFetch=globalThis.fetch,calls=[];let view,finish,active=null;
 globalThis.fetch=async(url,options={})=>{
  if(!options.method)return response(url==='/api/promo-board'?{active,history:[]}:{rows:[]});
  const mode=options.body.get('mode');calls.push({url,mode,file:options.body.get('file').name});
  if(mode==='preview'){await new Promise(resolve=>{finish=resolve});return response({preview,identicalToActive:false})}
  active=preview;return response({active,message:'Pricelist berhasil diaktifkan.'});
 };
 try{
  await act(async()=>{view=create(React.createElement(Board));await tick()});await openUpload(view);
  const input=view.root.findByProps({'aria-label':'Pilih file pricelist Device'});assert.notEqual(input.props.className,'hidden');
  const file=new File(['fake'],'device.xlsx');
  await act(async()=>{input.props.onChange({target:{files:[file]}});input.props.onChange({target:{files:[file]}});await tick()});
  assert.equal(calls.length,1);assert.ok(text(view.toJSON()).includes('Membaca dan memeriksa pricelist'));assert.equal(view.root.findAllByProps({role:'dialog'}).length,0);
  await act(async()=>{finish();await tick()});
  await act(async()=>{button(view,'Aktifkan').props.onClick();button(view,'Aktifkan').props.onClick();await tick()});
  assert.deepEqual(calls,[{url:'/api/promo-board',mode:'preview',file:'device.xlsx'},{url:'/api/promo-board',mode:'activate',file:'device.xlsx'}]);assert.ok(text(view.toJSON()).includes('Pricelist berhasil diaktifkan.'));
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});

test('blocking upload preview exposes the SAP, row and exact reason instead of an unexplained disabled activate button',async()=>{
 const originalFetch=globalThis.fetch;let view;
 const blocked={...preview,blockingErrors:1,issues:[{severity:'BLOCKING',row:178,sapArticle:'APPDUO',productName:'iPhone Duo',reason:'SAP Article memiliki harga berbeda.',value:'Baris 178 berbeda dengan 179'}]};
 globalThis.fetch=async(url,options={})=>response(options.method?{preview:blocked}:{rows:[],active:null,history:[]});
 try{
  await act(async()=>{view=create(React.createElement(Board));await tick()});await openUpload(view);
  await act(async()=>{view.root.findByProps({'aria-label':'Pilih file pricelist Device'}).props.onChange({target:{files:[new File(['x'],'device.xlsx')]}});await tick()});
  assert.equal(button(view,'Periksa Data').props.disabled,true);assert.ok(text(view.toJSON()).includes('Baris 178 · APPDUO'));assert.ok(text(view.toJSON()).includes('SAP Article memiliki harga berbeda.'));
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});

test('failed preview retains its selected file for retry and explains a non-JSON server error',async()=>{
 const originalFetch=globalThis.fetch;let view,posts=0;
 globalThis.fetch=async(url,options={})=>{if(!options.method)return response({active:null,history:[],rows:[]});posts++;return{ok:false,status:413,json:async()=>{throw new Error('HTML body')}}};
 try{
  await act(async()=>{view=create(React.createElement(Board));await tick()});await openUpload(view);
  await act(async()=>{view.root.findByProps({'aria-label':'Pilih file pricelist Device'}).props.onChange({target:{files:[new File(['x'],'retry.xlsx')]}});await tick()});
  assert.ok(text(view.toJSON()).includes('File terlalu besar. Maksimal 8 MB.'));assert.ok(text(view.toJSON()).includes('retry.xlsx'));
  await act(async()=>{button(view,'Coba periksa lagi').props.onClick();await tick()});assert.equal(posts,2);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});

test('device prices finish loading before a slow stock response and accessories are deferred',async()=>{
 const originalFetch=globalThis.fetch,calls=[];let view,finishStock;
 globalThis.fetch=async(url)=>{calls.push(url);if(url==='/api/promo-board-soh'){await new Promise(resolve=>{finishStock=resolve});return response({rows:[]})}return response({active:preview})};
 try{
  await act(async()=>{view=create(React.createElement(Board));await tick()});
  assert.ok(!text(view.toJSON()).includes('Memuat pricelist...'));
  assert.ok(calls.includes('/api/promo-board?view=catalog'));
  assert.ok(!calls.some(url=>url.includes('accessories')));
  assert.ok(!calls.includes('/api/promo-board'));
  await new Promise(resolve=>setTimeout(resolve,160));
  assert.equal(typeof finishStock,"function");
  await act(async()=>{finishStock();await tick()});
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});

test('compact Qoala layout is shipped from the global promo stylesheet',()=>{
 const css=fs.readFileSync(new URL('../app/promo-board-refined.css',import.meta.url),'utf8');
 const page=fs.readFileSync(new URL('../app/promo-board/page.tsx',import.meta.url),'utf8');
 for(const selector of ['.pb-page .pb-stock-total','.pb-page .pb-package','.pb-page .pb-breakdown>div','.pb-page .pb-quote-total>strong','.pb-page .pb-installments']){
  assert.ok(css.includes(selector),`missing ${selector}`);
 }
 assert.ok(!page.includes('promo-board-soft.module.css'));
 assert.ok(source.includes('Total Stok Type'));
 assert.ok(source.includes('totalStock.value'));
});

test('Device lists blocking issues before nonblocking New Article notes',async()=>{
 const originalFetch=globalThis.fetch;let view;
 const blocked={...preview,blockingErrors:1,issues:[{severity:'WARNING',row:253,sapArticle:'TEST-NOTE',reason:'New Article'},{severity:'BLOCKING',row:802,sapArticle:'TEST-PROMO',reason:'Tanggal mulai promo melewati tanggal berakhir.',value:'Promo 29 November 2026 - 13 Januari 2026'}]};
 globalThis.fetch=async(url,options={})=>response(options.method?{preview:blocked}:{rows:[],active:null,history:[]});
 try{
  await act(async()=>{view=create(React.createElement(Board));await tick()});await openUpload(view);
  await act(async()=>{view.root.findByProps({'aria-label':'Pilih file pricelist Device'}).props.onChange({target:{files:[new File(['x'],'fixture.xlsx')]}});await tick()});
  assert.match(text(view.toJSON()),/Baris 802 · TEST-PROMO/);
  assert.doesNotMatch(text(view.toJSON()),/TEST-NOTE/);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});

test('Accessories reserves a scan control in the only sticky header, not inside the scrollable filters',async()=>{
 const originalFetch=globalThis.fetch;let view;
 globalThis.fetch=async()=>response({active:null,rows:[]});
 const slot={fixture:"sticky scan slot"};
 try{
  await act(async()=>{view=create(React.createElement(Board),{createNodeMock:node=>node.props["data-acc-scan-slot"]===true?slot:null});await tick()});
  assert.equal(view.root.findAllByProps({"data-acc-scan-slot":true}).length,0);
  await act(async()=>button(view,"Accessories").props.onClick());
  const header=view.root.findByType("header");
  assert.match(header.props.className,/sticky top-0/);
  assert.equal(header.findAllByProps({"data-acc-scan-slot":true}).length,1);
  await act(async()=>button(view,"Promo").props.onClick());
  assert.equal(header.findAllByProps({"data-acc-scan-slot":true}).length,0);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});

test('repeat year typo shows verified correction before activation and leaves historical warning in details',async()=>{
 const originalFetch=globalThis.fetch;let view;const calls=[];
 const corrected={...preview,issues:[{severity:'WARNING',code:'CONFIRMED_PERIOD_CORRECTION',row:1215,sapArticle:'APPMJRP4ID/A',productName:'iPhone 18 Pro Black',reason:'Tahun akhir promo dikoreksi berdasarkan periode terverifikasi.',value:'13 Januari 2026 → 13 Januari 2027'}]};
 globalThis.fetch=async(url,options={})=>{
  if(!options.method)return response({active:{...preview,warnings:['1109 SKU valid diproses; 16 SKU bermasalah tetap memakai data lama; 0 SKU baru belum ditambahkan.']},rows:[]});
  calls.push([options.body.get('mode'), options.body.get('correctionBaseId')]);
  return response(options.body.get('mode')==='preview'?{preview:corrected,correctedCount:1,correctionBaseId:'base'}:{active:corrected,noChange:true,message:'Aktif'});
 };
 try{
  await act(async()=>{view=create(React.createElement(Board));await tick()});
  assert.ok(button(view,'Catatan upload terakhir'));assert.equal(text(view.toJSON()).includes('16 SKU bermasalah'),false);
  await openUpload(view);
  await act(async()=>{view.root.findByProps({'aria-label':'Pilih file pricelist Device'}).props.onChange({target:{files:[new File(['x'],'device.xlsx')]}});await tick()});
  assert.ok(text(view.toJSON()).includes('13 Januari 2026 → 13 Januari 2027'));
  await act(async()=>{button(view,'Aktifkan dengan koreksi').props.onClick();await tick()});
  assert.deepEqual(calls,[['preview',null],['activate','base']]);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});

test("Upload Data returns to Kasir from its overview and to Upload Data from nested history/changes",async()=>{
 const originalFetch=globalThis.fetch;let view;
 globalThis.fetch=async()=>response({active:preview,history:[],comparison:null});
 try{
  await act(async()=>{view=create(React.createElement(Board,{surface:"upload",backHref:"/?section=kasir"}));await tick()});
  assert.equal(view.root.findByProps({"aria-label":"Kembali ke Kasir"}).props.href,"/?section=kasir");
  await act(async()=>button(view,"Perubahan Harga").props.onClick());
  assert.equal(view.root.findAllByProps({"aria-label":"Kembali ke Kasir"}).length,0);
  await act(async()=>view.root.findByProps({"aria-label":"Kembali ke Upload Data"}).props.onClick());
  assert.equal(view.root.findByProps({"aria-label":"Kembali ke Kasir"}).props.href,"/?section=kasir");
  await act(async()=>button(view,"Riwayat Upload").props.onClick());
  await act(async()=>view.root.findByProps({"aria-label":"Kembali ke Upload Data"}).props.onClick());
  await act(async()=>button(view,"Upload Pricelist Device").props.onClick());
  assert.ok(view.root.findByProps({"aria-label":"Pilih file pricelist Device"}));
  await act(async()=>view.root.findByProps({"aria-label":"Tutup upload"}).props.onClick());
  assert.equal(view.root.findByProps({"aria-label":"Kembali ke Kasir"}).props.href,"/?section=kasir");
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=originalFetch}
});
