import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),React=require('react'),renderer=require('react-test-renderer');globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function load(file,resolver=require){const mod={exports:{}},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;new Function('require','module','exports',code)(resolver,mod,mod.exports);return mod.exports}
const sanitize=load('lib/m238-sales-sanitize.ts'),model=load('lib/staff-achievement-report.ts',name=>name==='./m238-sales-sanitize'?sanitize:name==='./daily-target-plan'?load('lib/daily-target-plan.ts'):require(name)),person={id:'A',name:'Staff A',actual:{device:100,accessories:20,vas:10},targets:{device:200,accessories:40,vas:20}};
const makeData=query=>({mode:query.get('mode'),from:query.get('from'),to:query.get('to'),staff:[person],total:{...person,id:'TOTAL',name:'TOTAL STAFF'},warnings:[],source:'Fixture',generatedAt:'2026-11-14T09:00:00Z'});
const plain=node=>typeof node==='string'?node:Array.isArray(node)?node.map(plain).join(''):node?.children?plain(node.children):'';
test('Harian shares one selected date, MTD retains first-to-date, and changing date disables stale file downloads',async()=>{
 const originalFetch=globalThis.fetch,nav=Object.getOwnPropertyDescriptor(globalThis,'navigator'),create=URL.createObjectURL,revoke=URL.revokeObjectURL;let root,shared,copied='',resolveOld;const queries=[],pictures=[];
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{canShare:()=>true,share:async data=>{shared=data},clipboard:{writeText:async text=>{copied=text}}}});URL.createObjectURL=()=> 'blob:prepared';URL.revokeObjectURL=()=>{};
 globalThis.fetch=async url=>{const query=new URL(String(url),'https://test.local').searchParams;queries.push(query);if(query.get('to')==='2026-11-13')return new Promise(resolve=>{resolveOld=()=>resolve({ok:true,json:async()=>makeData(query)})});return{ok:true,json:async()=>makeData(query)}};
 const Component=load('components/staff-achievement-share.tsx',name=>name==='@/lib/staff-achievement-report'?model:name==='@/components/target-recovery-panel'?{__esModule:true,default:()=>null}:name==='@/lib/staff-report-picture'?{staffReportPicture:async(data,category,content)=>{pictures.push({data,category,content});return new Blob(['png'],{type:'image/png'})}}:require(name)).default;
 const button=text=>root.root.findAllByType('button').find(button=>plain(button.children)===text),shareButton=()=>root.root.findAllByType('button').find(button=>plain(button.children).startsWith('Share WhatsApp'));
 try{await renderer.act(async()=>{root=renderer.create(React.createElement(Component,{initialDate:'2026-11-14'}))});assert.equal(queries[0].get('mode'),'day');assert.equal(queries[0].get('from'),'2026-11-14');assert.equal(queries[0].get('to'),'2026-11-14');assert.ok(button('Harian'));assert.ok(button('MTD'));assert.ok(button('Mingguan'));await renderer.act(async()=>button('VAS').props.onClick());await renderer.act(async()=>shareButton().props.onClick());assert.equal(shared.files.length,1);assert.match(shared.files[0].name,/Harian-vas-2026-11-14\.png$/);assert.ok(!shared.files[0].name.includes('2026-11-01'));await renderer.act(async()=>button('Salin Teks Report').props.onClick());assert.match(copied,/Pencapaian Staff Harian/);assert.doesNotMatch(copied,/MTD|Mingguan/);
 await renderer.act(async()=>button('MTD').props.onClick());assert.equal(queries.at(-1).get('from'),'2026-11-01');assert.equal(queries.at(-1).get('mode'),'daily');await renderer.act(async()=>button('Harian').props.onClick());await renderer.act(async()=>root.root.findByType('input').props.onChange({target:{value:'2026-11-13'}}));assert.equal(shareButton().props.disabled,true);assert.equal(button('Unduh VAS'),undefined);await renderer.act(async()=>root.root.findByType('input').props.onChange({target:{value:'2026-11-14'}}));await renderer.act(async()=>resolveOld());await renderer.act(async()=>shareButton().props.onClick());assert.match(shared.files[0].name,/Harian-vas-2026-11-14\.png$/);assert.ok(pictures.some(p=>p.data.mode==='day'&&p.category==='vas'));
 }finally{await renderer.act(async()=>root?.unmount());globalThis.fetch=originalFetch;URL.createObjectURL=create;URL.revokeObjectURL=revoke;if(nav)Object.defineProperty(globalThis,'navigator',nav);else delete globalThis.navigator}
});
test('picture captions identify a single daily date without labeling it as MTD',async()=>{const document=globalThis.document,words=[],context={fillRect(){},fillText(text){words.push(text)},measureText(text){return{width:String(text).length*10}}};globalThis.document={createElement:()=>({getContext:()=>context,toBlob:callback=>callback(new Blob(['image'],{type:'image/png'}))})};try{const picture=load('lib/staff-report-picture.ts',name=>name==='./staff-achievement-report'?model:require(name)),data={mode:'day',from:'2026-11-14',to:'2026-11-14',staff:[person],total:{...person,id:'TOTAL',name:'TOTAL STAFF'},warnings:[],source:'Fixture',generatedAt:''};await picture.staffReportPicture(data,'vas','achievement');assert.ok(words.includes('2026-11-14 · Harian'));assert.ok(words.some(word=>word.includes('Target harian')));assert.ok(!words.some(word=>word.includes('MTD')))}finally{globalThis.document=document}});

test('AR ACC/VAS report opens one image in either Daily or MTD with no additional API request',async()=>{
 const originalFetch=globalThis.fetch,nav=Object.getOwnPropertyDescriptor(globalThis,'navigator'),create=URL.createObjectURL,revoke=URL.revokeObjectURL;let root,shared;const queries=[],pictures=[];
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{canShare:()=>true,share:async data=>{shared=data},clipboard:{writeText:async()=>{}}}});URL.createObjectURL=()=> 'blob:prepared';URL.revokeObjectURL=()=>{};
 globalThis.fetch=async url=>{const query=new URL(String(url),'https://test.local').searchParams;queries.push(query);return{ok:true,json:async()=>makeData(query)}};
 const Component=load('components/staff-achievement-share.tsx',name=>name==='@/lib/staff-achievement-report'?model:name==='@/components/target-recovery-panel'?{__esModule:true,default:()=>null}:name==='@/lib/staff-report-picture'?{staffReportPicture:async(data,category,content)=>{pictures.push({data,category,content});return new Blob(['png'],{type:'image/png'})}}:require(name)).default;
 const button=text=>root.root.findAllByType('button').find(b=>plain(b.children)===text),share=()=>root.root.findAllByType('button').find(b=>plain(b.children).startsWith('Share WhatsApp'));
 try{
  await renderer.act(async()=>{root=renderer.create(React.createElement(Component,{initialDate:'2026-11-14'}))});
  await renderer.act(async()=>button('AR ACC & VAS').props.onClick());
  assert.equal(queries.length,1);assert.equal(plain(share().children),'Share WhatsApp · 1 Gambar');
  await renderer.act(async()=>share().props.onClick());assert.equal(shared.files.length,1);assert.match(shared.files[0].name,/ar-Harian-ar-2026-11-14\.png$/);
  await renderer.act(async()=>button('MTD').props.onClick());assert.equal(queries.at(-1).get('from'),'2026-11-01');
  await renderer.act(async()=>share().props.onClick());assert.match(shared.files[0].name,/ar-MTD-ar-2026-11-01-2026-11-14\.png$/);
  assert.ok(pictures.some(p=>p.content==='ar'&&p.data.mode==='daily'));
 }finally{await renderer.act(async()=>root?.unmount());globalThis.fetch=originalFetch;URL.createObjectURL=create;URL.revokeObjectURL=revoke;if(nav)Object.defineProperty(globalThis,'navigator',nav);else delete globalThis.navigator}
});

test('combined AR image prints both actual targets and correct weighted percentage',async()=>{
 const prior=globalThis.document,words=[],ctx={fillRect(){},fillText(value,x,y){words.push({value, x,y,tone:this.fillStyle})},measureText(value){return{width:String(value).length*10}}};
 let size;globalThis.document={createElement:()=>({getContext:()=>ctx,toBlob(cb){size=[this.width,this.height];cb(new Blob(["image"],{type:"image/png"}))}})};
 try{const {staffARPicture}=load("lib/staff-ar-picture.ts",name=>name==="./staff-achievement-report"?model:require(name));
 const p={id:"1",name:"Demo",actual:{device:85_000_000,accessories:10_000_000,vas:5_000_000},targets:{device:0,accessories:0,vas:0}};
 const data={mode:"day",from:"2026-12-26",to:"2026-12-26",staff:[p],total:{...p,id:"TOTAL",name:"TOTAL STAFF"},warnings:[],source:"PREVIEW · Fixture",generatedAt:""};
 await staffARPicture(data);assert.ok(words.some(w=>w.value==="AR ACC"));assert.ok(words.some(w=>w.value==="AR VAS"));assert.ok(words.some(w=>w.value==="10%"&&w.tone==="#087443"));assert.ok(words.some(w=>w.value==="5%"&&w.tone==="#087443"));assert.ok(words.some(w=>w.value.startsWith("Target")&&w.value.includes("10.000.000")));assert.ok(words.every(w=>w.x>=0&&w.x<size[0]&&w.y<size[1]));
 }finally{globalThis.document=prior}
});
