import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";

const require=createRequire(import.meta.url);
const load=(path,mocks={})=>{
 const module={exports:{}};
 const src=readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const code=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function("require","module","exports",code)(id=>mocks[id]??require(id),module,module.exports);
 return module.exports;
};
const model=load("lib/m238-third-party-picture.ts");
const month={mode:"month",period:"2026-12",week:"",range:null};
const week={mode:"week",period:"2026-12",week:"Week 11 Q1",range:{from:"2026-12-06",to:"2026-12-12"}};
const staffPhoto={periodLabel:"Week 11 Q1 · 6–12 Desember",mode:"week",supplier:"Vendor Simulasi",rows:[{name:"Staff A",qty:3,value:825000},{name:"Staff B",qty:0,value:0},{name:"Staff C",qty:-1,value:-50000}],total:{qty:2,value:775000}};

test("don't share a different month or stale sale period, even when API falls back",()=>{
 assert.equal(model.thirdPartyPhotoPeriod(month,{mode:"month",month:"2026-11",periodLabel:"November 2026"}),null);
 assert.equal(model.thirdPartyPhotoPeriod(month,{mode:"month",month:"2026-12",periodLabel:"Desember 2026"}),"Desember 2026");
 assert.equal(model.thirdPartyPhotoPeriod(week,{mode:"range",from:"2026-12-06",to:"2026-12-11",periodLabel:"Short"}),null);
 assert.equal(model.thirdPartyPhotoPeriod(week,{mode:"range",...week.range,periodLabel:"6–12 Desember"}),staffPhoto.periodLabel);
 assert.equal(model.thirdPartyPhotoPeriod({...week,range:null},{mode:"week",week:"Week 10 Q1",periodLabel:"Week 10 Q1"}),null);
});

test("PNG layout includes period, staff with zero sales, negative returns, and source total",async()=>{
 const seen=[];const saved=globalThis.document;
 const ctx={scale(){},fillRect(){},fillText(s){seen.push(s)}};
 globalThis.document={createElement:()=>({getContext:()=>ctx,toBlob:(fn,type)=>fn(new Blob(["fixture"],{type}))})};
 try{
  assert.equal((await model.thirdPartyPicture(staffPhoto)).type,"image/png");
  for(const s of ["Penjualan Staff  •  Vendor Simulasi","Staff B","Rp0","-1","Rp-50.000","Total","Rp775.000"])assert.ok(seen.includes(s),s);
  seen.length=0;
  await model.thirdPartyPicture({...staffPhoto,supplier:undefined,mode:"month",periodLabel:"Desember 2026",rows:[{name:"Vendor Baru",qty:2,value:775000}]});
  for(const s of ["Ringkasan Semua Vendor","Bulanan  •  Desember 2026","Vendor Baru"])assert.ok(seen.includes(s),s);
 }finally{globalThis.document=saved}
});

test("previews PNG before native share; unsupported file sharing downloads and never sends",async()=>{
 const React=require("react"),renderer=require("react-test-renderer");
 const component=load("components/m238-third-party-photo.tsx",{"@/lib/m238-third-party-picture":{thirdPartyPicture:async()=>new Blob(["fixture"],{type:"image/png"})},"@/lib/m238-share-cancelled":load("lib/m238-share-cancelled.ts")}).default;
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,"navigator"),saved=globalThis.document,oldAct=globalThis.IS_REACT_ACT_ENVIRONMENT;
 const shared=[],links=[];const native={canShare:()=>true,share:async payload=>shared.push(payload)};
 Object.defineProperty(globalThis,"navigator",{configurable:true,value:native});
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 globalThis.document={createElement:()=>({click(){links.push({url:this.href,file:this.download})}})};
 let root;
 const button=(label)=>root.root.findAllByType("button").find(b=>b.children.includes(label));
 try{
  await renderer.act(async()=>{root=renderer.create(React.createElement(component,{data:staffPhoto}))});
  await renderer.act(async()=>button("Share foto staff ke WhatsApp").props.onClick());
  assert.equal(shared.length,0);
  assert.equal(root.root.findByType("img").props.alt,"Tabel penjualan staff Vendor Simulasi");
  await renderer.act(async()=>button("Bagikan ke WA").props.onClick());
  assert.match(shared[0].files[0].name,/weekly-.*vendor-simulasi\.png$/);
  assert.equal(shared[0].files[0].type,"image/png");
  native.canShare=()=>false;
  await renderer.act(async()=>button("Bagikan ke WA").props.onClick());
  assert.equal(links.length,1);assert.equal(shared.length,1);
  assert.equal(links[0].file,shared[0].files[0].name);
  await renderer.act(async()=>root.root.findAllByType("button").find(x=>x.props["aria-label"]==="Tutup preview foto").props.onClick());
  assert.equal(root.root.findAllByType("dialog").length,0);
 }finally{
  if(root)await renderer.act(async()=>root.unmount());
  globalThis.document=saved;globalThis.IS_REACT_ACT_ENVIRONMENT=oldAct;
  Object.defineProperty(globalThis,"navigator",descriptor);
 }
});
