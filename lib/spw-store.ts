import {randomUUID} from "node:crypto";
import {sheetReadRequest,sheetRequestOnce} from "./google-sheets";
import {assessRejectedLock} from "./m238-lock-diagnostics";

export const SPW_MASTER_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
const LOCK_ID=238996018;
type Credentials={email:string;key:string};
export type SpwReplacement={title:string;startRow:number;width:number;values:unknown[][]};
export class SpwWriteError extends Error{constructor(message:string,public status=503,public safeToUnlock=true){super(message)}}
const batch=(c:Credentials,requests:unknown[])=>sheetRequestOnce(SPW_MASTER_ID,":batchUpdate",c.email,c.key,{method:"POST",body:JSON.stringify({requests})});
const keyName="m238_m996_spw_lock";
const unlock=(value:string)=>({deleteDeveloperMetadata:{dataFilter:{developerMetadataLookup:{metadataId:LOCK_ID,metadataKey:keyName,metadataValue:value}}}});
// Retry only explicitly rejected quota requests. Never replay an uncertain
// acquisition or write. Bound waits to avoid exhausting the server request.
async function retryQuota(send:()=>Promise<Response>){
 const waits=[1000,2000,4000];
 for(let attempt=0;;attempt++){
  const response=await send();
  if(response.status!==429||attempt===waits.length)return response;
  const retryAfter=Number(response.headers?.get("Retry-After"));
  const delay=Math.max(waits[attempt],Number.isFinite(retryAfter)?retryAfter*1000:0);
  if(delay>4000)return response;
  await response.body?.cancel().catch(()=>{});
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
}
// A lost acquisition response can be recovered only if the exact owner is
// visible. Otherwise leave uncertain state untouched (no blind takeover).
async function confirmOwner(c:Credentials,owner:string){
 try{
  const result=await sheetReadRequest(SPW_MASTER_ID,`/developerMetadata/${LOCK_ID}`,c.email,c.key);
  if(!result.ok)return false;
  const data=await result.json() as {metadataKey?:string;metadataValue?:string};
  return data.metadataKey===keyName&&data.metadataValue===owner;
 }catch{return false}
}
export async function acquireSpwLock(c:Credentials){
 const owner=`${Date.now()}:${randomUUID()}`;
 let response:Response;
 try{response=await retryQuota(()=>batch(c,[{createDeveloperMetadata:{developerMetadata:{metadataId:LOCK_ID,metadataKey:keyName,metadataValue:owner,location:{spreadsheet:true},visibility:"DOCUMENT"}}}]));}
 catch{if(await confirmOwner(c,owner))return owner;throw new SpwWriteError("Status kunci SPW belum jelas. Jangan upload ulang sebelum statusnya diperiksa.",503,false);}
 if(!response.ok){
  if((response.status===408||response.status>=500)&&await confirmOwner(c,owner))return owner;
  const error=await assessRejectedLock("SPW",keyName,response.status,()=>sheetReadRequest(SPW_MASTER_ID,`/developerMetadata/${LOCK_ID}`,c.email,c.key));
  throw new SpwWriteError(error.message,error.status);
 }
 return owner;
}
export async function releaseSpwLock(c:Credentials,owner:string){
 if(!owner)throw new SpwWriteError("Kunci SPW tidak dapat dilepas tanpa pemilik yang cocok.");
 // Exact-owner deletion is idempotent even if the response is lost.
 const waits=[1000,2000,4000];
 for(let attempt=0;;attempt++){
  let response:Response|undefined;
  try{response=await batch(c,[unlock(owner)])}catch{/* retry exact owner only */}
  if(response?.ok)return;
  if(attempt===waits.length||(response&&response.status!==429&&response.status!==408&&response.status<500))break;
  const retryAfter=Number(response?.headers?.get("Retry-After"));
  const delay=Math.max(waits[attempt],Number.isFinite(retryAfter)?retryAfter*1000:0);
  if(delay>4000)break;
  await response?.body?.cancel().catch(()=>{});
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
 throw new SpwWriteError("Kunci SPW belum dapat dilepas. Hubungi pengelola dashboard.");
}

// Each owned range is replaced in a single atomic batch, including its trailing
// old rows. A failed write cannot clear just one POS or leave half a cache.
export async function replaceSpwRanges(c:Credentials,replacements:SpwReplacement[],owner:string){
 if(!owner)throw new SpwWriteError("Pemilik kunci SPW tidak tersedia.");
 const response=await sheetReadRequest(SPW_MASTER_ID,"?fields=sheets.properties",c.email,c.key);
 if(!response.ok)throw new SpwWriteError("Struktur SPW tidak dapat dibaca.");
 const meta=await response.json() as {sheets:Array<{properties:{title:string;sheetId:number;gridProperties:{rowCount:number;columnCount:number}}}>};
 const requests:unknown[]=[];
 for(const replacement of replacements){
  const sheet=meta.sheets.find(s=>s.properties.title===replacement.title)?.properties;
  if(!sheet)throw new SpwWriteError(`Tab ${replacement.title} tidak ditemukan.`);
  const rowCount=Math.max(sheet.gridProperties.rowCount,replacement.startRow+replacement.values.length,2);
  if(rowCount>sheet.gridProperties.rowCount)requests.push({appendDimension:{sheetId:sheet.sheetId,dimension:"ROWS",length:rowCount-sheet.gridProperties.rowCount}});
  if(replacement.width>sheet.gridProperties.columnCount)requests.push({appendDimension:{sheetId:sheet.sheetId,dimension:"COLUMNS",length:replacement.width-sheet.gridProperties.columnCount}});
  requests.push({updateCells:{range:{sheetId:sheet.sheetId,startRowIndex:replacement.startRow,endRowIndex:rowCount,startColumnIndex:0,endColumnIndex:replacement.width},rows:replacement.values.map(row=>({values:Array.from({length:replacement.width},(_,index)=>{const value=row[index];return value==null||value===""?{}:{userEnteredValue:typeof value==="number"?{numberValue:value}:typeof value==="boolean"?{boolValue:value}:{stringValue:String(value)}}})})),fields:"userEnteredValue"}});
 }
 // The data and the exact acquiring owner unlock commit together. A lost
 // success response cannot strand a completed write; never replay an ambiguous batch.
 requests.push(unlock(owner));
 let written:Response;
 try{written=await retryQuota(()=>batch(c,requests))}catch{throw new SpwWriteError("Status simpan SPW belum dapat dipastikan. Periksa data dan kunci upload sebelum mencoba kembali.",503,false)}
 if(!written.ok)throw new SpwWriteError(`Simpan SPW gagal (${written.status}). Periksa data sebelum mencoba kembali.`,503,written.status<500&&written.status!==408);
}
