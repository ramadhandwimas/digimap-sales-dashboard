import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";import {createRequire} from "node:module";
const req=createRequire(import.meta.url),source=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"),modules=new Map();
let sheet=[],writes=0,reads=0,revisionId="official-v1",failWrite=false,allowRead=true,livePriceReads=0;
const mocks={
 "@/lib/promo-board-store":{readActivePromoCatalog(){throw Error("Unused")}},
 "@netlify/blobs":{getStore(){throw Error("Legacy catalog must not be consulted")}},
 "@/lib/m238-shared-blob-store":{sharedStorageEnabled(){throw Error("Legacy catalog must not be consulted")}},
 "@/lib/promo-board-catalog":{parsePromoSku(){throw Error("Not used by isolated test")}},
 "@/lib/price-ticket-pricelist":{async loadTicketPrices(templates){const list=(templates??load("lib/price-ticket.ts").PRICE_TICKETS);livePriceReads++;return {source:{id:revisionId,fileName:"Synthetic official fixture",priceListDate:"2026-12-27",uploadedAt:"2026-12-27T00:00:00Z"},tickets:list.map(template=>({...template,status:"CURRENT",changedCount:0,warningCount:0,slots:template.slots.map(s=>({...s,status:"CURRENT",currentFullPrice:s.oldFullPrice,articles:["SYNTHETIC"]}))}))}}},
 "@/lib/google-sheets":{async getSheetRangesFresh(id){reads++;assert.equal(id,"private-price-ticket-synthetic-test");if(!allowRead)throw Error("read unavailable");return [sheet.map(r=>[...r])]},async appendSheetValues(id,range,values,email,key,mode){assert.equal(id,"private-price-ticket-synthetic-test");assert.equal(mode,"RAW");if(failWrite)throw Error("write failed");writes++;sheet.push(...values.map(r=>[...r]))}}
};
function load(file){if(modules.has(file))return modules.get(file).exports;const m={exports:{}};modules.set(file,m);new Function("require","module","exports",ts.transpileModule(source(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(id=>mocks[id]??(id.startsWith("@/")?(id.endsWith(".json")?JSON.parse(source(id.slice(2))):load(id.slice(2)+".ts")):req(id)),m,m.exports);return m.exports}
const audit=load("lib/price-ticket-fixed-audit.ts"),core=load("lib/price-ticket-fixed.ts"),{PDFDocument}=req("pdf-lib");
const spv={nik:"QA-001",name:"Synthetic SPV",isSpv:true},preview={preview:true,hostname:"preview.example"},live={preview:false,hostname:"m238-dashboard.vercel.app",actor:spv};
const inputFor=(record,field,price,action="SET")=>({fieldId:field.id,revision:record.revision,fingerprint:field.fingerprint,action,price,reason:"Synthetic correction"});
const sync=async(scope)=>{const res=await core.fixedResponse(["sync"],new URLSearchParams(),scope);assert.equal(res.status,200);return res.json()};
const get=(t,kind,scope,extra={})=>core.fixedResponse([t.id,kind],new URLSearchParams({v:t.version,...extra}),scope);
const configure=()=>{process.env.VERCEL_ENV="production";delete process.env.CONTEXT;process.env.M238_PRICE_TICKET_OVERRIDE_SPREADSHEET_ID="private-price-ticket-synthetic-test";process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="test";process.env.GOOGLE_PRIVATE_KEY="test";sheet=[[...audit.OVERRIDE_HEADERS]];reads=writes=0;revisionId="official-v1";allowRead=true;failWrite=false};
const restore=env=>{for(const key of Object.keys(process.env))if(!(key in env))delete process.env[key];Object.assign(process.env,env)};
test("19 permanent preview masters do not consult any legacy manifest; candidate PDF and Word preserve geometry",async()=>{
 const before=reads;const list=await core.fixedResponse([],new URLSearchParams(),preview),data=await list.json();assert.equal(data.tickets.length,19);assert.equal(data.tickets.every(t=>t.status==="PENDING"),true);
 const state=await sync(preview);assert.equal(state.canEdit,true);const t=state.tickets.find(t=>t.id==="iphone-17"),f=t.fields[0],candidate=await get(t,"candidate",preview,{field:f.id,revision:t.revision,fingerprint:f.fingerprint,action:"SET",price:"20999000"});
 assert.equal(candidate.status,200);const pdf=await PDFDocument.load(await candidate.arrayBuffer()),original=await PDFDocument.load(fs.readFileSync(new URL("../public/price-tickets/pdf/iphone-17.pdf",import.meta.url)));assert.deepEqual(pdf.getPage(0).getSize(),original.getPage(0).getSize());
 const demoPrices=JSON.stringify({[t.id]:{[f.id]:20999000}}),word=await get(t,"docx",preview,{demoPrices});assert.equal(word.status,200);assert.equal(Buffer.from(await word.arrayBuffer()).subarray(0,2).toString(),"PK");
 assert.equal((await get(t,"pdf",preview,{demoPrices})).status,200);
 assert.equal((await core.saveFixedCorrection(t.id,inputFor(t,f,20999000),preview)).status,403);assert.equal(reads,before);
 assert.equal((await core.fixedResponse(["upload-unknown","pdf"],new URLSearchParams(),preview)).status,404);
});
test("SPV-only correction is revision/fingerprint bound and stores one immutable audit event; reset and revision invalidate stale override",async()=>{
 const env={...process.env};try{configure();
 const data=await sync(live),t=data.tickets.find(t=>t.id==="iphone-17"),f=t.fields[0],input=inputFor(t,f,20999000);
 assert.equal(data.canEdit,true);assert.equal((await core.saveFixedCorrection(t.id,input,{...live,actor:{...spv,isSpv:false}})).status,403);
 assert.equal((await core.saveFixedCorrection(t.id,{...input,fingerprint:"0".repeat(64)},live)).status,409);assert.equal(writes,0);
 const saved=await core.saveFixedCorrection(t.id,input,live);assert.equal(saved.status,200);assert.equal(writes,1);const result=(await saved.json()).ticket;assert.equal(result.fields[0].currentPrice,20999000);assert.equal(result.fields[0].manual,true);assert.equal(audit.parseOverrideRows(sheet).length,1);
 assert.equal((await get(t,"pdf",live)).status,409);assert.equal((await get(result,"pdf",live)).status,200);assert.equal((await get(result,"docx",live)).status,200);
 assert.equal((await core.saveFixedCorrection(t.id,input,live)).status,409);assert.equal(writes,1);
 revisionId="official-v2";const newer=(await sync(live)).tickets.find(t=>t.id===t.id&&t.id==="iphone-17");assert.equal(newer.fields[0].manual,false);assert.equal(newer.fields[0].stale,true);assert.equal(newer.fields[0].currentPrice,newer.fields[0].officialPrice);
 const reset=await core.saveFixedCorrection(newer.id,inputFor(newer,newer.fields[0],newer.fields[0].officialPrice,"RESET"),live);assert.equal(reset.status,200);assert.equal((await reset.json()).ticket.fields[0].stale,false);assert.equal(writes,2);
 }finally{restore(env)}
});
test("missing private store leaves official baseline printable and disables edits; wrong host and raw override queries rejected",async()=>{
 const env={...process.env};try{configure();delete process.env.M238_PRICE_TICKET_OVERRIDE_SPREADSHEET_ID;const state=await sync(live),t=state.tickets.find(t=>t.id==="iphone-17");assert.equal(state.canEdit,false);assert.match(state.warning,/privat belum tersambung/);assert.equal(reads,0);assert.equal((await get(t,"pdf",live)).status,200);assert.equal((await core.saveFixedCorrection(t.id,inputFor(t,t.fields[0],21000000),live)).status,503);assert.equal(writes,0);
 assert.equal((await get(t,"pdf",live,{demoPrices:JSON.stringify({[t.id]:{"256":1}})})).status,400);assert.equal((await get(t,"pdf",live,{prices:"256:1"})).status,400);assert.equal((await core.fixedResponse([],new URLSearchParams(),{...live,hostname:"other.example"})).status,404);
 process.env.M238_PRICE_TICKET_OVERRIDE_SPREADSHEET_ID="private-price-ticket-synthetic-test";failWrite=true;const current=(await sync(live)).tickets.find(t=>t.id==="iphone-17");assert.equal((await core.saveFixedCorrection(current.id,inputFor(current,current.fields[0],21000000),live)).status,409);assert.equal(writes,0);
 }finally{restore(env)}
});
test("audit optimistic chain rejects stale concurrent event, dedup retries, and rejects corrupted event hashes",async()=>{
 const state=await sync(preview),t=state.tickets.find(t=>t.id==="iphone-17"),raw={...t,slots:t.slots.map(s=>({...s,currentFullPrice:t.fields.find(f=>f.id===s.id).officialPrice}))},f=audit.resolveFixedFields(raw,t.revision,[]).fields[0];
 const a=audit.buildOverrideEvent(t.id,f,{...inputFor(t,f,21000000),reason:"first"},spv),b=audit.buildOverrideEvent(t.id,f,{...inputFor(t,f,22000000),reason:"second"},spv);
 const rows=[[...audit.OVERRIDE_HEADERS],audit.eventCells(a),audit.eventCells(a),audit.eventCells(b)];const parsed=audit.parseOverrideRows(rows),replay=audit.resolveFixedFields(raw,t.revision,parsed);assert.equal(parsed.length,2);assert.equal(replay.fields[0].currentPrice,21000000);assert.equal(replay.fields[0].operationId,a.operationId);
 const tamper=[...audit.eventCells(a)];tamper[11]="1";assert.throws(()=>audit.parseOverrideRows([rows[0],tamper]),/tidak valid/);
});

test("actual fixed workspace demo previews before confirmation; confirms only in local state, never POSTs",async()=>{
 const React=(await import("react")).default,{act,create}=await import("react-test-renderer");globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 let view;const originalFetch=global.fetch,originalWindow=global.window,calls=[];
 global.window={location:{search:""}};
 global.fetch=async(url,opts={})=>{calls.push([url,opts.method]);const u=new URL(url,"https://demo.example"),parts=u.pathname.split("/").slice(4);return core.fixedResponse(parts,u.searchParams,preview)};
 const m={exports:{}},noCss=new Proxy({},{get:(_,name)=>name==="__esModule"?true:name==="default"?new Proxy({},{get:(_,p)=>String(p)}):String(name)});
 new Function("require","module","exports",ts.transpileModule(source("components/price-ticket-fixed-workspace.tsx"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(id=>id==="@/lib/cashier-return"?{cashierReturnPath:()=>"/workspace-preview"}:id==="@/components/price-ticket-master-manager"?{__esModule:true,default:()=>null}:id==="@/components/price-ticket-pdf-preview"?{__esModule:true,default:()=>React.createElement("div",null,"PDF preview")}:id==="@/components/price-ticket-native-print"?{__esModule:true,default:()=>null}:id==="@/components/price-ticket-workspace"?{__esModule:true,default:()=>null,PriceTicketCardArt:()=>null}:id.endsWith(".css")?noCss:req(id),m,m.exports);
 const flatten=n=>typeof n==="string"?n:Array.isArray(n)?n.map(flatten).join(""):n?.children?flatten(n.children):"",button=(label)=>view.root.findAllByType("button").find(b=>flatten(b).includes(label));
 try{
  await act(async()=>{view=create(React.createElement(m.exports.default,{demo:true}));await new Promise(r=>setTimeout(r,50))});
  // React's async data load includes readers for 19 original masters.
  for(let i=0;i<20&&!flatten(view.toJSON()).includes("Simulasi Pricelist Device");i++)await act(async()=>new Promise(r=>setTimeout(r,30)));
  assert.match(flatten(view.toJSON()),/19 Master tetap/);assert.match(flatten(view.toJSON()),/Simulasi Pricelist Device/);
  const card=view.root.findAllByType("article").find(x=>flatten(x).includes("iPhone 17")&&!flatten(x).includes("Pro")&&!flatten(x).includes("17e"));assert.ok(card);
  await act(async()=>card.findAllByType("button").find(b=>flatten(b).includes("Edit harga manual")).props.onClick());
  assert.equal(view.root.findAllByType("select").length,0);
  assert.equal(view.root.findByProps({"aria-label":"Harga Rupiah 256 GB"}).props.value,"19999000");
  assert.equal(view.root.findByProps({"aria-label":"Harga Rupiah 512 GB"}).props.value,"23499000");
  await act(async()=>view.root.findByProps({"aria-label":"Harga Rupiah 256 GB"}).props.onChange({target:{value:"20999000"}}));
  await act(async()=>view.root.findByProps({"aria-label":"Harga Rupiah 512 GB"}).props.onChange({target:{value:"24499000"}}));
  await act(async()=>view.root.findByProps({"aria-label":"Alasan koreksi"}).props.onChange({target:{value:"Harga contoh perlu koreksi"}}));
  assert.equal(button("Konfirmasi simulasi koreksi"),undefined);
  await act(async()=>{button("Tinjau perubahan").props.onClick()});for(let i=0;i<30&&!flatten(view.toJSON()).includes("Sebelum → Sesudah");i++)await act(async()=>new Promise(r=>setTimeout(r,30)));
  assert.match(flatten(view.toJSON()),/Sebelum → Sesudah/);assert.match(flatten(view.toJSON()),/belum tersimpan/);assert.ok(button("Konfirmasi simulasi koreksi"));
  await act(async()=>button("Konfirmasi simulasi koreksi").props.onClick());
  assert.match(flatten(view.toJSON()),/tidak tersimpan ke data toko/);assert.ok(calls.every(([,method])=>method!=="POST"));assert.ok(calls.some(([url])=>url.includes("/candidate-batch?")));
 }finally{if(view)await act(async()=>view.unmount());global.fetch=originalFetch;global.window=originalWindow;}
});

test("all configuration changes are atomic in one audit row; stale ticket version or one stale fingerprint rejects every field",async()=>{
 const env={...process.env};try{configure();const t=(await sync(live)).tickets.find(t=>t.id==="iphone-17"),[a,b]=t.fields,reason="Compare two capacities";const changes=[inputFor(t,a,21999000),inputFor(t,b,25999000)],body={version:t.version,reason,changes};
 const candidate=await get(t,"candidate-batch",live,{changes:JSON.stringify(changes)});assert.equal(candidate.status,200);const pdf=await PDFDocument.load(await candidate.arrayBuffer());assert.equal(pdf.getPageCount(),1);
 assert.equal((await core.saveFixedCorrection(t.id,{...body,changes:[changes[0],{...changes[1],fingerprint:"0".repeat(64)}]},live)).status,409);assert.equal(writes,0);
 const saved=await core.saveFixedCorrection(t.id,body,live);assert.equal(saved.status,200,await saved.clone().text());assert.equal(writes,1);const record=(await saved.json()).ticket;assert.deepEqual(record.fields.map(f=>f.currentPrice),[21999000,25999000]);assert.equal(audit.parseOverrideRows(sheet)[0].action,"BATCH");assert.equal((await core.saveFixedCorrection(t.id,body,live)).status,409);assert.equal(writes,1);
 const raw={...t,slots:t.slots.map(s=>({...s,currentFullPrice:t.fields.find(f=>f.id===s.id).officialPrice}))};const initial=audit.resolveFixedFields(raw,t.revision,[]);const batch=audit.buildBatchOverrideEvent(t.id,t.revision,audit.validateBatchInput(body,t.revision,t.version,initial.fields),spv);const one=audit.buildOverrideEvent(t.id,initial.fields[0],inputFor(t,a,22999000),spv);const replay=audit.resolveFixedFields(raw,t.revision,[one,batch]);assert.equal(replay.fields[0].currentPrice,22999000);assert.equal(replay.fields[1].currentPrice,b.officialPrice);
 const reset={version:record.version,reason:"Reset one configuration",changes:[inputFor(record,record.fields[0],record.fields[0].officialPrice,"RESET")]};const resetResult=await core.saveFixedCorrection(t.id,reset,live);assert.equal(resetResult.status,200);assert.equal((await resetResult.json()).ticket.fields[1].currentPrice,25999000);assert.equal(writes,2);
 revisionId="new-batch-revision";const fresh=(await sync(live)).tickets.find(t=>t.id===t.id&&t.id==="iphone-17");assert.equal(fresh.fields[1].stale,true);assert.equal(fresh.fields[1].currentPrice,fresh.fields[1].officialPrice);assert.equal(fresh.fields[0].stale,false);
 }finally{restore(env)}
});
