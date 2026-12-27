import {createHash,randomUUID} from "node:crypto";
import type {TicketSyncResult,TicketSlotResult} from "@/lib/price-ticket";
export const OVERRIDE_HEADERS=["operationId","eventAt","actorNik","actorName","ticketId","fieldId","pricelistRevision","fieldFingerprint","action","officialPrice","beforePrice","afterPrice","reason","entryHash"] as const;
export const OVERRIDE_RANGE="'Price Ticket Overrides'!A1:N10000";
export type OverrideEvent={operationId:string;eventAt:string;actorNik:string;actorName:string;ticketId:string;fieldId:string;pricelistRevision:string;fieldFingerprint:string;action:"SET"|"RESET"|"BATCH";officialPrice:number;beforePrice:number;afterPrice:number;reason:string;entryHash:string};
export type FixedField={id:string;officialPrice:number|null;currentPrice:number|null;fingerprint:string;manual:boolean;stale:boolean;stalePrice:number|null;operationId:string|null;reason:string|null};
export type OverrideInput={fieldId:string;revision:string;fingerprint:string;action:"SET"|"RESET";price:number;reason:string};
export const priceHash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const hashPattern=/^[a-f0-9]{64}$/;
export const positivePrice=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<=999_999_999_999;
const cells=(event:Omit<OverrideEvent,"entryHash">)=>[event.operationId,event.eventAt,event.actorNik,event.actorName,event.ticketId,event.fieldId,event.pricelistRevision,event.fieldFingerprint,event.action,String(event.officialPrice),String(event.beforePrice),String(event.afterPrice),event.reason];
const validId=(v:string)=>/^[a-z0-9-]{1,80}$/.test(v);
const stringify=(v:unknown)=>String(v??"");
export const eventCells=(event:OverrideEvent)=>[...cells(event),event.entryHash];
export function parseOverrideRows(rows:unknown[][]):OverrideEvent[]{
 if(rows.length>=10000||!OVERRIDE_HEADERS.every((name,i)=>rows[0]?.[i]===name))throw Error("Header penyimpanan koreksi Price Ticket belum terverifikasi.");
 const result:OverrideEvent[]=[],seen=new Map<string,string>();
 for(const row of rows.slice(1)){
  if(row.every(v=>!stringify(v)))continue;
  const [operationId,eventAt,actorNik,actorName,ticketId,fieldId,pricelistRevision,fieldFingerprint,action,official,before,after,reason,entryHash]=OVERRIDE_HEADERS.map((_,i)=>stringify(row[i]));
  const event={operationId,eventAt,actorNik,actorName,ticketId,fieldId,pricelistRevision,fieldFingerprint,action:action as OverrideEvent["action"],officialPrice:Number(official),beforePrice:Number(before),afterPrice:Number(after),reason,entryHash};
  if(!/^[a-f0-9-]{36}$/i.test(operationId)||!Number.isFinite(Date.parse(eventAt))||!actorNik||!actorName||!validId(ticketId)||!validId(fieldId)||!hashPattern.test(pricelistRevision)||!hashPattern.test(fieldFingerprint)||!["SET","RESET","BATCH"].includes(action)||![event.officialPrice,event.beforePrice,event.afterPrice].every(positivePrice)||!reason.trim()||reason.length>(action==="BATCH"?20000:240)||priceHash(cells(event))!==entryHash)throw Error("Riwayat koreksi Price Ticket tidak valid.");
  if(action==="BATCH")decodeBatch(event);
  const old=seen.get(operationId);if(old&&old!==entryHash)throw Error("Operasi koreksi ganda tidak konsisten.");
  if(old)continue;seen.set(operationId,entryHash);result.push(event);
 }
 return result;
}
const fieldFingerprint=(revision:string,id:string,official:number|null,operationId:string|null)=>priceHash([revision,id,official,operationId]);
type BatchChange={fieldId:string;fingerprint:string;action:"SET"|"RESET";officialPrice:number;beforePrice:number;afterPrice:number};
type BatchBody={reason:string;changes:BatchChange[]};
function decodeBatch(event:OverrideEvent):BatchBody{
 const b=JSON.parse(event.reason) as BatchBody;
 if(event.fieldId!=="batch"||![event.officialPrice,event.beforePrice,event.afterPrice].every(n=>n===1)||typeof b.reason!=="string"||!b.reason.trim()||b.reason.length>240||!Array.isArray(b.changes)||!b.changes.length||b.changes.length>32||new Set(b.changes.map(c=>c.fieldId)).size!==b.changes.length)throw Error("Batch koreksi tidak valid.");
 for(const c of b.changes)if(!validId(c.fieldId)||!hashPattern.test(c.fingerprint)||!["SET","RESET"].includes(c.action)||![c.officialPrice,c.beforePrice,c.afterPrice].every(positivePrice)||(c.action==="RESET"&&c.afterPrice!==c.officialPrice))throw Error("Field batch koreksi tidak valid.");
 return b;
}
const stateVersion=(revision:string,fields:FixedField[])=>priceHash([revision,fields.map(f=>[f.id,f.fingerprint,f.currentPrice])]);
export function resolveFixedFields(ticket:TicketSyncResult,revision:string,events:OverrideEvent[]){
 const fields=(ticket.slots as TicketSlotResult[]).map(slot=>{const official=slot.status==="MISSING"||slot.status==="CONFLICT"||!positivePrice(slot.currentFullPrice)?null:slot.currentFullPrice;return{id:slot.id,officialPrice:official,currentPrice:official,fingerprint:fieldFingerprint(revision,slot.id,official,null),manual:false,stale:false,stalePrice:null,operationId:null,reason:null} satisfies FixedField}) as FixedField[];
 const prior=new Map<string,{action:string;price:number;reason:string}>();
 for(const e of events.filter(e=>e.ticketId===ticket.id)){
  const batch=e.action==="BATCH"?decodeBatch(e):null;
  const changes=batch?.changes??[{fieldId:e.fieldId,fingerprint:e.fieldFingerprint,action:e.action,officialPrice:e.officialPrice,beforePrice:e.beforePrice,afterPrice:e.afterPrice}];
  if(e.pricelistRevision!==revision){for(const c of changes)prior.set(c.fieldId,{action:c.action,price:c.afterPrice,reason:batch?.reason??e.reason});continue;}
  // The ENTIRE batch is applied only if every field and the full ticket version still match.
  if(batch&&e.fieldFingerprint!==stateVersion(revision,fields))continue;
  if(changes.some(c=>{const f=fields.find(f=>f.id===c.fieldId);return !f||f.officialPrice===null||c.officialPrice!==f.officialPrice||c.beforePrice!==f.currentPrice||c.fingerprint!==f.fingerprint||(c.action==="RESET"&&c.afterPrice!==f.officialPrice)}))continue;
  for(const c of changes){const f=fields.find(f=>f.id===c.fieldId)!;f.operationId=e.operationId;f.currentPrice=c.afterPrice;f.manual=c.action==="SET"&&c.afterPrice!==f.officialPrice;f.reason=batch?.reason??e.reason;f.fingerprint=fieldFingerprint(revision,f.id,f.officialPrice,e.operationId);}
 }
 for(const f of fields){const previous=prior.get(f.id);if(f.operationId===null&&previous?.action==="SET"){f.stale=true;f.stalePrice=previous.price;f.reason=previous.reason}}
 return{fields,version:stateVersion(revision,fields)};
}
export function validateBatchInput(input:unknown,revision:string,version:string,fields:FixedField[]){
 const v=input as {version?:unknown;changes?:unknown[];reason?:unknown};const reason=typeof v?.reason==="string"?v.reason.trim():"";
 if(v?.version!==version||!reason||reason.length>240||!Array.isArray(v.changes)||!v.changes.length||v.changes.length>32)throw Error("Versi, daftar koreksi, atau alasan tidak valid.");
 const changes=v.changes.map(c=>{const value=c as Partial<OverrideInput>;const f=fields.find(f=>f.id===value?.fieldId);return{field:f!,input:validateOverrideInput({...value,reason},revision,f)}});
 if(new Set(changes.map(c=>c.input.fieldId)).size!==changes.length)throw Error("Konfigurasi duplikat.");return{version,reason,changes};
}
export function buildBatchOverrideEvent(ticketId:string,revision:string,validated:ReturnType<typeof validateBatchInput>,actor:{nik:string;name:string}):OverrideEvent{
 const body:BatchBody={reason:validated.reason,changes:validated.changes.map(({field,input})=>({fieldId:field.id,fingerprint:field.fingerprint,action:input.action,officialPrice:field.officialPrice!,beforePrice:field.currentPrice!,afterPrice:input.price}))};
 const event:Omit<OverrideEvent,"entryHash">={operationId:randomUUID(),eventAt:new Date().toISOString(),actorNik:actor.nik,actorName:actor.name,ticketId,fieldId:"batch",pricelistRevision:revision,fieldFingerprint:validated.version,action:"BATCH",officialPrice:1,beforePrice:1,afterPrice:1,reason:JSON.stringify(body)};
 return{...event,entryHash:priceHash(cells(event))};
}
export function validateOverrideInput(input:unknown,revision:string,field:FixedField|undefined){
 if(!input||typeof input!=="object")throw Error("Koreksi tidak valid.");
 const value=input as Partial<OverrideInput>,reason=typeof value.reason==="string"?value.reason.trim():"";
 if(!field||field.id!==value.fieldId||value.revision!==revision||value.fingerprint!==field.fingerprint||!hashPattern.test(value.revision)||!hashPattern.test(value.fingerprint))throw Error("Harga atau versi berubah. Muat ulang dan konfirmasi kembali.");
 if(!positivePrice(field.officialPrice)||!positivePrice(field.currentPrice))throw Error("Harga resmi untuk field ini belum terverifikasi.");
 if(value.action!=="SET"&&value.action!=="RESET")throw Error("Aksi koreksi tidak valid.");
 const price=value.action==="RESET"?field.officialPrice:value.price;
 if(!positivePrice(price)||!reason||reason.length>240)throw Error("Isi nominal Rupiah positif dan alasan koreksi (maksimal 240 karakter).");
 if(price===field.currentPrice&&!field.stale&&value.action==="SET")throw Error("Nominal tidak berubah.");
 return {fieldId:field.id,revision,fingerprint:field.fingerprint,action:value.action,price,reason} satisfies OverrideInput;
}
export function buildOverrideEvent(ticketId:string,field:FixedField,input:OverrideInput,actor:{nik:string;name:string}):OverrideEvent{
 const event={operationId:randomUUID(),eventAt:new Date().toISOString(),actorNik:actor.nik,actorName:actor.name,ticketId,fieldId:field.id,pricelistRevision:input.revision,fieldFingerprint:input.fingerprint,action:input.action,officialPrice:field.officialPrice!,beforePrice:field.currentPrice!,afterPrice:input.price,reason:input.reason};
 return{...event,entryHash:priceHash(cells(event))};
}
