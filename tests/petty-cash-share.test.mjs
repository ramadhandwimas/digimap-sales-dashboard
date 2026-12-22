import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import React from 'react';
import {act,create} from 'react-test-renderer';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
function load(file,mocks={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(id=>id in mocks?mocks[id]:require(id),m,m.exports);return m.exports}
const {sharePettyCashFile,pettyCashFilename}=load('lib/petty-cash-share.ts');
test('sharing passes the named PDF file synchronously within the original tap',async()=>{
 const file=new File(['%PDF-test'],'PC M238 Oktober 2026.pdf',{type:'application/pdf'}),calls=[];
 const pending=sharePettyCashFile(file,{canShare:({files})=>{assert.equal(files[0],file);calls.push('canShare');return true},share:async data=>{assert.equal(data.files[0],file);assert.equal(data.title,file.name);calls.push('share')}});
 assert.deepEqual(calls,['canShare','share']);assert.equal(await pending,'shared');
});
test('cancel and unsupported browsers preserve the file for another save attempt',async()=>{
 const file=new File(['pdf'],'PC.pdf',{type:'application/pdf'});
 assert.equal(await sharePettyCashFile(file,{canShare:()=>false,share:()=>{throw Error('Should not share')}}),'unsupported');
 assert.equal(await sharePettyCashFile(file,{canShare:()=>true,share:async()=>{throw new DOMException('Cancelled','AbortError')}}),'cancelled');
});
test('PDF generation stays on the form and only shares after a separate explicit tap',async()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 let exported=0,shared=0;
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{canShare:()=>true,share:async data=>{shared++;assert.equal(data.files[0].type,'application/pdf');assert.equal(data.files[0].name,'PC M238 Oktober 2026.pdf')}}});
 const pettyCash=load('lib/petty-cash.ts');
 const ocr=load('lib/petty-cash-ocr.ts',{'./petty-cash':pettyCash});
 const Panel=load('components/petty-cash-receipts.tsx',{'@/lib/petty-cash-pdf':{exportPettyCashPdf:async()=>new Blob(['%PDF-test'],{type:'application/pdf'})},'@/lib/petty-cash-import':{MAX_RECEIPT_PAGES:24},'@/lib/petty-cash':pettyCash,'@/lib/petty-cash-ocr':ocr,'@/lib/petty-cash-share':{sharePettyCashFile,pettyCashFilename}}).default;
 let view;await act(async()=>{view=create(React.createElement(Panel,{data:{pcrs:'11',date:'2026-11-08'},photos:[],onChange:()=>{},onExported:()=>exported++,onBusy:()=>{}}))});
 const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node?.children?text(node.children):'';
 const button=label=>view.root.findAllByType('button').find(node=>text(node).includes(label));
 await act(async()=>{button('Buat PDF Gabungan').props.onClick()});
 assert.equal(shared,0);assert.equal(exported,0);assert.ok(button('Bagikan / Simpan PDF'));const link=view.root.findByType('a');assert.equal(link.props.download,'PC M238 Oktober 2026.pdf');assert.equal(link.props.target,'_blank');
 await act(async()=>{button('Bagikan / Simpan PDF').props.onClick()});assert.equal(shared,1);assert.equal(exported,1);
 await act(async()=>view.unmount());
});

test('file period follows previous submission month including January and Jakarta midnight',()=>{
 assert.equal(pettyCashFilename('2026-11-08'),'PC M238 Oktober 2026.pdf');
 assert.equal(pettyCashFilename('2027-01-01'),'PC M238 Desember 2026.pdf');
 assert.equal(pettyCashFilename('2026-09-15'),'PC M238 Agustus 2026.pdf');
 assert.equal(pettyCashFilename('',new Date('2026-10-31T18:00:00Z')),'PC M238 Oktober 2026.pdf');
});

test('upload photos makes a review and only the corrected preview can populate a row',async()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const cash=load('lib/petty-cash.ts'),ocr=load('lib/petty-cash-ocr.ts',{'./petty-cash':cash}),applied=[];
 const {default:Panel}=load('components/petty-cash-receipts.tsx',{
  '@/lib/petty-cash-pdf':{},'@/lib/petty-cash-share':{},'@/lib/petty-cash':cash,'@/lib/petty-cash-ocr':ocr,
  '@/lib/petty-cash-import':{MAX_RECEIPT_PAGES:24,prepareReceiptFile:async file=>[{name:file.name,blob:file}]},
  '@/lib/petty-cash-ocr-browser':{openReceiptReader:()=>({read:async()=>ocr.readReceiptText('Tanggal 11 November 2026\nDeskripsi: Print\nTotal Rp42.000'),close(){}})},
 });
 function Harness(){const [photos,setPhotos]=React.useState([]);const data=React.useMemo(()=>cash.emptyPettyCash(),[]);return React.createElement(Panel,{data,photos,onChange:setPhotos,onApply:r=>applied.push(r),onExported:()=>{},onBusy:()=>{}})}
 let view;await act(async()=>{view=create(React.createElement(Harness))});
 const file=new File(['synthetic'],'receipt.png',{type:'image/png'});
 const input=(label)=>view.root.findByProps({'aria-label':label});
 await act(async()=>{input('Upload foto atau PDF bukti pembelian').props.onChange({target:{files:[file],value:'mock'}});await new Promise(r=>setTimeout(r,5))});
 assert.deepEqual(applied,[]);assert.equal(input('Nominal bukti 1').props.value,'42000');
 await act(async()=>{input('Nominal bukti 1').props.onChange({target:{value:'45000'}});input('PCV hasil baca bukti 1').props.onChange({target:{value:'2'}})});
 const button=view.root.findAllByType('button').find(x=>x.children.includes('Masukkan ke Tabel'));
 await act(async()=>button.props.onClick());assert.equal(applied.length,1);assert.equal(applied[0].amount,'45000');assert.equal(applied[0].pcv,'2');assert.equal(input('PCV foto 1').props.value,'2');
 await act(async()=>view.unmount());
});
