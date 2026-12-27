import {createHash,randomUUID} from "node:crypto";
import type {TicketSyncResult,TicketSlotResult} from "@/lib/price-ticket";
export const OVERRIDE_HEADERS=["operationId","eventAt","actorNik","actorName","ticketId","fieldId","pricelistRevision","fieldFingerprint","action","officialPrice","beforePrice","afterPrice","reason","entryHash"] as const;
export const OVERRIDE_RANGE="'Price Ticket Overrides'!A1:N10000";
export type OverrideEvent={operationId:string;eventAt:string;actorNik:string;actorName:string;ticketId:string;fieldId:string;pricelistRevision:string;fieldFingerprint:string;action:"SET"|"RESET";officialPrice:number;beforePrice:number;afterPrice:number;reason:string;entryHash:string};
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
  if(!/^[a-f0-9-]{36}$/i.test(operationId)||!Number.isFinite(Date.parse(eventAt))||!actorNik||!actorName||!validId(ticketId)||!validId(fieldId)||!hashPattern.test(pricelistRevision)||!hashPattern.test(fieldFingerprint)||!["SET","RESET"].includes(action)||![event.officialPrice,event.beforePrice,event.afterPrice].every(positivePrice)||!reason.trim()||reason.length>240||priceHash(cells(event))!==entryHash)throw Error("Riwayat koreksi Price Ticket tidak valid.");
  const old=seen.get(operationId);if(old&&old!==entryHash)throw Error("Operasi koreksi ganda tidak konsisten.");
  if(old)continue;seen.set(operationId,entryHash);result.push(event);
 }
 return result;
}
const fieldFingerprint=(revision:string,id:string,official:number|null,operationId:string|null)=>priceHash([revision,id,official,operationId]);
export function resolveFixedFields(ticket:TicketSyncResult,revision:string,events:OverrideEvent[]){
 const slots=ticket.slots as TicketSlotResult[];
 const fields=slots.map((slot):FixedField=>{
  const official=slot.status==="MISSING"||slot.status==="CONFLICT"||!positivePrice(slot.currentFullPrice)?null:slot.currentFullPrice;
  let operationId:string|null=null,current=official,reason:string|null=null,manual=false;
  const relevant=events.filter(e=>e.ticketId===ticket.id&&e.fieldId===slot.id);
  // Append order + expected state fingerprint is the optimistic version chain.
  // Stale concurrent events never take effect; duplicate operation IDs were deduped.
  for(const e of relevant.filter(e=>e.pricelistRevision===revision)){
   if(official===null||e.officialPrice!==official||e.beforePrice!==current||e.fieldFingerprint!==fieldFingerprint(revision,slot.id,official,operationId))continue;
   if(e.action==="RESET"&&e.afterPrice!==official)continue;
   operationId=e.operationId;current=e.afterPrice;manual=e.action==="SET"&&current!==official;reason=e.reason;
  }
  const staleLast=relevant.filter(e=>e.pricelistRevision!==revision).at(-1);
  const stale=operationId===null&&staleLast?.action==="SET";
  return{id:slot.id,officialPrice:official,currentPrice:current,fingerprint:fieldFingerprint(revision,slot.id,official,operationId),manual,stale,stalePrice:stale?staleLast.afterPrice:null,operationId,reason:reason??(stale?staleLast.reason:null)};
 });
 return {fields,version:priceHash([revision,fields.map(f=>[f.id,f.fingerprint,f.currentPrice])])};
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
