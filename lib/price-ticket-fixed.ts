import {readMasterRegistry,masterManagementGet} from "@/lib/price-ticket-master-management";
import {PDFDocument} from "pdf-lib";
import {PRICE_TICKETS,ticketById,type PriceTicketTemplate,type TicketSyncResult} from "@/lib/price-ticket";
import {loadTicketPrices} from "@/lib/price-ticket-pricelist";
import {applyPriceOverrides,type ManualPriceOverrides} from "@/lib/price-ticket-overrides";
import {readOriginalTicket} from "@/lib/price-ticket-platform";
import {renderPriceTicketDocx,PriceTicketDocxError} from "@/lib/price-ticket-docx";
import {renderPriceTicketPdf,PriceTicketPdfError} from "@/lib/price-ticket-pdf";
import {priceHash,resolveFixedFields,validateOverrideInput,buildOverrideEvent,validateBatchInput,buildBatchOverrideEvent,positivePrice,type FixedField,type OverrideEvent} from "@/lib/price-ticket-fixed-audit";
import {readFixedOverrideStore,appendFixedOverride,type OverrideStore} from "@/lib/price-ticket-fixed-store";
import {createHash} from "node:crypto";
type Actor={nik:string;name:string;isSpv?:boolean};
export type FixedScope={preview:boolean;hostname:string;actor?:Actor};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"cache-control":"private, no-store"}});
const file=(bytes:Uint8Array,type:string,name:string,download=false)=>new Response(Uint8Array.from(bytes),{headers:{"content-type":type,"content-disposition":`${download?"attachment":"inline"}; filename="${name}"`,"cache-control":"private, no-store","x-content-type-options":"nosniff","content-security-policy":"sandbox"}});
const pdfType="application/pdf",wordType="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const fixedCanonical=(host:string,env=process.env)=>env.VERCEL_ENV==="production"&&!env.CONTEXT&&host==="m238-dashboard.vercel.app";
const authorized=(scope:FixedScope)=>scope.preview||!!scope.actor&&fixedCanonical(scope.hostname);
const canEdit=(scope:FixedScope)=>scope.preview||scope.actor?.isSpv===true;
const pending=()=>PRICE_TICKETS.map(t=>({...t,status:"PENDING",changedCount:0,warningCount:0,slots:t.slots.map(s=>({...s,currentFullPrice:null,status:"MISSING",articles:[]})),fields:[],revision:"",version:""}));
const contentHash=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
async function revisionFor(template:PriceTicketTemplate,ticket:TicketSyncResult,source:{id?:string;priceListDate?:string|null;uploadedAt?:string}){
 const [master,pdf]=await Promise.all([readOriginalTicket("master",template.masterFile),readOriginalTicket("pdf",template.pdfFile)]);
 return priceHash([source.id,source.priceListDate,source.uploadedAt,template.id,contentHash(master),contentHash(pdf),ticket.slots.map(s=>{const slot=s as import("@/lib/price-ticket").TicketSlotResult;return[slot.id,slot.match,slot.oldFullPrice,slot.currentFullPrice,slot.status,[...slot.articles].sort()]})]);
}
const previewStore:OverrideStore={ready:true,events:[],warning:null};
async function fixedPrices(scope:FixedScope,templates=PRICE_TICKETS){
 const [base,store]=await Promise.all([loadTicketPrices(templates),scope.preview?Promise.resolve(previewStore):readFixedOverrideStore()]);
 if(!base.source.id)throw Error("Revisi Pricelist belum terverifikasi.");
 const source=scope.preview?{...base.source,fileName:"PREVIEW · Simulasi Pricelist Device"}:base.source;
 const records=await Promise.all(base.tickets.map(async raw=>{
  const template=ticketById(raw.id)!;
  const ticket=scope.preview&&raw.id==="iphone-17"?applyPriceOverrides(template,raw,{"256":19_999_000,"512":23_499_000}):raw;
  const revision=await revisionFor(template,ticket,source),state=resolveFixedFields(ticket,revision,store.events);
  const overrides=Object.fromEntries(state.fields.filter(f=>f.manual).map(f=>[f.id,f.currentPrice!]));
  const resolved=applyPriceOverrides(template,ticket,overrides);
  return {template,ticket,revision,version:state.version,fields:state.fields,resolved,overrides};
 }));
 return {source,store,records};
}
function publicRecord(r:Awaited<ReturnType<typeof fixedPrices>>["records"][number],scope:FixedScope){return{...r.resolved,revision:r.revision,version:r.version,fields:r.fields.map(f=>({...f,reason:canEdit(scope)?f.reason:null,stalePrice:canEdit(scope)?f.stalePrice:null,operationId:undefined}))};}
function readDemoOverrides(search:URLSearchParams,ticket:PriceTicketTemplate):ManualPriceOverrides{
 const raw=search.get("demoPrices");if(!raw)return{};
 const input=JSON.parse(raw);if(!input||Array.isArray(input)||typeof input!=="object")throw Error("Harga contoh tidak valid.");
 const values=input[ticket.id]??{};if(!values||Array.isArray(values)||typeof values!=="object")throw Error("Harga contoh tidak valid.");
 for(const [id,value] of Object.entries(values))if(!ticket.slots.some(s=>s.id===id)||!positivePrice(value))throw Error("Harga contoh tidak valid.");
 return values;
}
function candidateRecord(r:Awaited<ReturnType<typeof fixedPrices>>["records"][number],input:unknown,demoOverrides:ManualPriceOverrides={}){
 const field=r.fields.find(f=>f.id===(input as {fieldId?:unknown})?.fieldId),validated=validateOverrideInput(input,r.revision,field);
 const all={...r.overrides,...demoOverrides,[validated.fieldId]:validated.price};
 return {field:field!,validated,resolved:applyPriceOverrides(r.template,r.ticket,all)};
}
function batchCandidate(r:Awaited<ReturnType<typeof fixedPrices>>["records"][number],input:unknown,demoOverrides:ManualPriceOverrides={}){
 const validated=validateBatchInput(input,r.revision,r.version,r.fields),all={...r.overrides,...demoOverrides};for(const c of validated.changes)all[c.input.fieldId]=c.input.price;
 return{validated,resolved:applyPriceOverrides(r.template,r.ticket,all)};
}
async function preflight(template:PriceTicketTemplate,result:TicketSyncResult){return Promise.all([renderPriceTicketDocx(template,result),renderPriceTicketPdf(template,result,{skipReadyPdf:true})]);}
export async function fixedResponse(parts:string[],search:URLSearchParams,scope:FixedScope){
 if(!authorized(scope))return json({error:"Master tetap hanya tersedia pada dashboard utama."},404);
 try{
  if(parts[0]==="masters")return masterManagementGet(parts.slice(1),scope);
  const registry=await readMasterRegistry(scope);
  if(registry.configured&&!registry.ready)return json({error:registry.warning},503);
  const active=new Set(registry.masters.filter(m=>m.builtIn&&!m.archived).map(m=>m.id));
  if(search.has("prices")||(!scope.preview&&search.has("demoPrices")))return json({error:"Harga manual harus dikonfirmasi melalui koreksi SPV."},400);
  if(!parts.length)return json({ok:true,preview:scope.preview,tickets:pending().filter(t=>active.has(t.id)),canEdit:false});
  if(parts.length===1&&parts[0]==="sync"){
   const data=await fixedPrices(scope,PRICE_TICKETS.filter(t=>active.has(t.id)));return json({ok:true,preview:scope.preview,source:data.source,tickets:data.records.map(r=>publicRecord(r,scope)),isSpv:canEdit(scope),canEdit:canEdit(scope)&&data.store.ready,warning:data.store.warning});
  }
  if(parts.length===1&&parts[0]==="batch"){
   const ids=[...new Set((search.get("ids")||"").split(",").filter(Boolean))],templates=ids.map(ticketById);
   if(!ids.length||ids.length>19||templates.some(t=>!t||!active.has(t.id)))return json({error:"Pilih 1–19 master tetap."},400);
   const versions=JSON.parse(search.get("versions")||"{}");
   const data=await fixedPrices(scope,templates as PriceTicketTemplate[]),merged=await PDFDocument.create();
   for(const record of data.records){if(versions?.[record.template.id]!==record.version)return json({error:"Versi harga berubah. Muat ulang daftar sebelum cetak."},409);const result=scope.preview?applyPriceOverrides(record.template,record.resolved,readDemoOverrides(search,record.template)):record.resolved;const bytes=await renderPriceTicketPdf(record.template,result,{skipReadyPdf:true}),pdf=await PDFDocument.load(bytes);for(const p of await merged.copyPages(pdf,pdf.getPageIndices()))merged.addPage(p);}
   return file(await merged.save({useObjectStreams:false}),pdfType,"price-ticket-master-tetap.pdf");
  }
  if(parts.length!==2||!["pdf","docx","candidate","candidate-batch"].includes(parts[1]))return json({error:"Tidak tersedia."},404);
  const template=ticketById(parts[0]);if(!template||!active.has(template.id))return json({error:"Master tetap tidak ditemukan atau sudah diarsipkan."},404);
  const {records:[record],store}=await fixedPrices(scope,[template]);
  if(search.get("v")!==record.version)return json({error:"Versi harga berubah. Muat ulang daftar sebelum membuat file."},409);
  const demoOverrides=scope.preview?readDemoOverrides(search,template):{};
  if(parts[1]==="candidate-batch"){
   if(!canEdit(scope)||!store.ready)return json({error:"Koreksi hanya untuk SPV dengan penyimpanan privat aktif."},403);
   const input=JSON.parse(search.get("changes")||"null");const candidate=batchCandidate(record,{version:search.get("v"),changes:input,reason:"Pratinjau sebelum konfirmasi"},demoOverrides);
   const [,pdf]=await preflight(template,candidate.resolved);return file(pdf,pdfType,"price-ticket-pratinjau-batch.pdf");
  }
  if(parts[1]==="candidate"){
   if(!canEdit(scope)||!store.ready)return json({error:"Koreksi hanya untuk SPV dengan penyimpanan privat aktif."},403);
   const input={fieldId:search.get("field"),revision:search.get("revision"),fingerprint:search.get("fingerprint"),price:Number(search.get("price")),action:search.get("action"),reason:"Pratinjau sebelum konfirmasi"};
   const candidate=candidateRecord(record,input,demoOverrides);
   const [,pdf]=await preflight(template,candidate.resolved);return file(pdf,pdfType,"price-ticket-pratinjau.pdf");
  }
  const result=scope.preview?applyPriceOverrides(template,record.resolved,demoOverrides):record.resolved;
  return parts[1]==="docx"?file(await renderPriceTicketDocx(template,result),wordType,template.id+(scope.preview?"-contoh":"-master-tetap")+".docx",true):file(await renderPriceTicketPdf(template,result,{skipReadyPdf:true}),pdfType,template.id+(scope.preview?"-contoh":"-master-tetap")+".pdf",search.get("download")==="1");
 }catch(error){return json({error:error instanceof PriceTicketPdfError||error instanceof PriceTicketDocxError?error.message:error instanceof Error?error.message:"Harga atau format belum terverifikasi."},409)}
}
export async function saveFixedCorrection(ticketId:string,input:unknown,scope:FixedScope){
 if(scope.preview||!authorized(scope)||!scope.actor?.isSpv)return json({error:"Koreksi tersimpan hanya untuk SPV pada dashboard utama."},403);
 try{
  const registry=await readMasterRegistry(scope);if(registry.configured&&!registry.ready)return json({error:registry.warning},503);
  const template=ticketById(ticketId);if(!template||!registry.masters.some(m=>m.id===ticketId&&!m.archived))return json({error:"Master tetap tidak ditemukan."},404);
  const data=await fixedPrices(scope,[template]);if(!data.store.ready)return json({error:data.store.warning},503);
  const record=data.records[0],isBatch=Array.isArray((input as {changes?:unknown})?.changes);
  const batch=isBatch?batchCandidate(record,input):null,single=batch?null:candidateRecord(record,input);
  await preflight(template,(batch??single!).resolved);
  const event=batch?buildBatchOverrideEvent(ticketId,record.revision,batch.validated,scope.actor):buildOverrideEvent(ticketId,single!.field,single!.validated,scope.actor);
  const fieldIds=batch?batch.validated.changes.map(c=>c.field.id):[single!.field.id];
  const acceptedBy=(fields:FixedField[])=>fieldIds.every(id=>fields.find(f=>f.id===id)?.operationId===event.operationId);
  const latest=await appendFixedOverride(event);if(!latest.ready)return json({error:"Koreksi belum terverifikasi. Muat ulang sebelum mencoba lagi."},503);
  if(!acceptedBy(resolveFixedFields(record.ticket,record.revision,latest.events).fields))return json({error:"Versi koreksi berubah. Seluruh batch tidak diterapkan; muat ulang daftar."},409);
  const fresh=await fixedPrices(scope,[template]);const current=fresh.records[0];
  if(!fresh.store.ready||current.revision!==record.revision||!acceptedBy(current.fields))return json({error:"Pricelist atau koreksi berubah. Muat ulang daftar."},409);
  return json({ok:true,message:"Koreksi harga terverifikasi tersimpan.",ticket:publicRecord(current,scope)});
 }catch(error){return json({error:error instanceof Error?error.message:"Koreksi belum tersimpan."},409)}
}
