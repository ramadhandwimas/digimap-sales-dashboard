import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const source=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const modules=new Map();let liveReads=0;
const mocks={
 "@netlify/blobs":{getStore(){liveReads++;throw Error("live blob forbidden")}},
 "@/lib/m238-shared-blob-store":{sharedStorageEnabled(){liveReads++;return false},sharedStore(){throw Error("live shared store forbidden")},sharedProductionHosts:new Set()},
 "@/lib/promo-board-store":{readActivePromoCatalog(){liveReads++;throw Error("live price forbidden")}},
 "@/lib/promo-board-catalog":{parsePromoSku(){throw Error("live sku forbidden")}},
};
function load(p){
 if(modules.has(p))return modules.get(p).exports;
 const m={exports:{}};modules.set(p,m);
 new Function("require","module","exports",ts.transpileModule(source(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(id=>mocks[id]??(id.startsWith("@/")?(id.endsWith(".json")?JSON.parse(source(id.slice(2))):load(id.slice(2)+".ts")):require(id)),m,m.exports);
 return m.exports;
}
test("authenticated preview uses isolated 19 master formats, no live reads or writes",async()=>{
 const old={...process.env};
 try{
  delete process.env.VERCEL_ENV;process.env.CONTEXT="deploy-preview";
  const {listCatalog,requireCatalog,activeTemplate}=load("lib/price-ticket-catalog-store.ts");
  const {loadTicketPrices,resolveTicketForOutput}=load("lib/price-ticket-pricelist.ts");
  const {PRICE_TICKETS}=load("lib/price-ticket.ts");
  const db=requireCatalog(),list=await listCatalog(db);
  assert.equal(list.tickets.length,19);assert.deepEqual(list.archives,[]);
  const result=await loadTicketPrices();assert.equal(result.source.id,"preview-master");
  assert.equal(result.tickets.length,19);assert.ok(result.tickets.every(t=>t.status==="CURRENT"&&t.slots.every(s=>s.oldFullPrice===s.currentFullPrice)));
  const ticket=PRICE_TICKETS[0];assert.equal((await activeTemplate(ticket.id)).kind,"built-in");
  assert.equal(await activeTemplate("upload-00000000-0000-0000-0000-000000000001"),null);
  const output=await resolveTicketForOutput(ticket,null);assert.equal(output.changedCount,0);
  const {renderPriceTicketDocx}=load("lib/price-ticket-docx.ts");
  const {renderPriceTicketPdf}=load("lib/price-ticket-pdf.ts");
  assert.deepEqual(Buffer.from(await renderPriceTicketDocx(ticket,output)),fs.readFileSync(path.join("public","price-tickets","master",ticket.masterFile)));
  assert.deepEqual(Buffer.from(await renderPriceTicketPdf(ticket,output)),fs.readFileSync(path.join("public","price-tickets","pdf",ticket.pdfFile)));
  await assert.rejects(db.archive(ticket.id,true,new Set([ticket.id])),/Preview/);
  await assert.rejects(db.putBytes(new Uint8Array([1,2]).buffer),/Preview/);
  assert.equal(liveReads,0);
  process.env.CONTEXT="production";delete process.env.M238_NETLIFY_RELEASE_READY;
  assert.throws(()=>requireCatalog(),/belum tersambung/);assert.ok(liveReads>0);
 }finally{for(const k of Object.keys(process.env))if(!(k in old))delete process.env[k];Object.assign(process.env,old)}
});
test("preview list labels and explicit write guards are present",()=>{
 assert.match(source("app/api/price-ticket/route.ts"),/canManage:!preview&&/);
 assert.match(source("app/api/price-ticket/templates/route.ts"),/if\(isLoginDesignPreview\(\)\)throw new TicketCatalogError/);
 assert.match(source("app/api/price-ticket/[id]/ready-pdf/route.ts"),/if\(isLoginDesignPreview\(\)\)return json/);
 assert.match(source("components/price-ticket-workspace.tsx"),/Nominal adalah contoh, bukan harga jual aktif/);
});

test("explicit isolated recovery lists masters, generates changed mapped PDF, rejects writes/manual/unknown IDs",async()=>{
 const old={...process.env};const before=liveReads;
 try{
  delete process.env.VERCEL_ENV;process.env.CONTEXT="deploy-preview";
  const {recoveryResponse,assertRecoveryCatalogUnavailable,recoveryEnabled}=load("lib/price-ticket-recovery.ts");
  const query=new URLSearchParams(),scope={preview:true};
  const list=await recoveryResponse([],query,scope),body=await list.json();
  assert.equal(body.recovery,true);assert.equal(body.preview,true);assert.equal(body.tickets.length,19);assert.equal(body.canManage,false);
  assert.ok(body.tickets.every(t=>t.slots.every(s=>s.currentFullPrice===null)));
  const sync=await (await recoveryResponse(["sync"],query,scope)).json();assert.equal(sync.tickets.find(t=>t.id==="iphone-17").status,"CHANGED");
  const pdf=await recoveryResponse(["iphone-17","pdf"],query,scope);assert.equal(pdf.status,200);assert.equal(pdf.headers.get("content-type"),"application/pdf");assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,4).toString(),"%PDF"); 
  const word=await recoveryResponse(["iphone-17","docx"],query,scope);assert.equal(word.status,200);
  assert.equal((await recoveryResponse(["unknown","pdf"],query,scope)).status,404);
  assert.equal((await recoveryResponse(["upload-00000000-0000-0000-0000-000000000001","docx"],query,scope)).status,404);
  assert.equal((await recoveryResponse(["iphone-17","ready-pdf"],query,scope)).status,404);
  assert.equal((await recoveryResponse(["iphone-17","pdf"],new URLSearchParams({prices:"256:1"}),scope)).status,400);
  assert.equal(liveReads,before);
  assert.equal(recoveryEnabled("another.vercel.app",{VERCEL_ENV:"production"}),false);
  assert.equal(recoveryEnabled("m238-dashboard.vercel.app",{VERCEL_ENV:"preview"}),false);
  assert.equal(recoveryEnabled("m238-dashboard.vercel.app",{VERCEL_ENV:"production"}),true);
  await assert.rejects(assertRecoveryCatalogUnavailable(async()=>({manifest:{schema:1,entries:{"iphone-17":{archived:true}},ready:{}},etag:"known"})),/Katalog aktif/);
  await assert.rejects(assertRecoveryCatalogUnavailable(async()=>{throw Error("Manifest Price Ticket tidak valid.")}),/Manifest katalog/);
  await assertRecoveryCatalogUnavailable(async()=>{throw Error("Penyimpanan belum tersambung")});
 }finally{for(const k of Object.keys(process.env))if(!(k in old))delete process.env[k];Object.assign(process.env,old)}
});

test("Studio mapped PDF never silently omits changed Mac mini configurations",async()=>{
 const {ticketById}=load("lib/price-ticket.ts"),{renderPriceTicketPdf}=load("lib/price-ticket-pdf.ts");
 const t=ticketById("mac-mini-studio-display");
 const resolved=id=>({...t,status:"CHANGED",changedCount:1,warningCount:0,slots:t.slots.map(s=>({...s,status:s.id===id?"CHANGED":"CURRENT",currentFullPrice:s.oldFullPrice-(s.id===id?500_000:0),articles:[]}))});
 const bytes=await renderPriceTicketPdf(t,resolved("studio-display"),{skipReadyPdf:true});
 assert.equal(Buffer.from(bytes).subarray(0,4).toString(),"%PDF");
 await assert.rejects(renderPriceTicketPdf(t,resolved("m6-16-256"),{skipReadyPdf:true}),/PDF harga terbaru/);
 const blocked={...resolved("studio-display"),status:"BLOCKED"};
 await assert.rejects(renderPriceTicketPdf(t,blocked,{skipReadyPdf:true}),/diblokir/);
});
