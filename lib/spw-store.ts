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
// Vercel Hobby request lifetime is at most 300s. Sheets can take 180s to
// finish a request. Wait 15 minutes (well beyond both) before reclaiming a
// verified orphan. Untagged legacy owners get a larger safety window because
// their host cannot be established. Only production Vercel auto-recovers.
const ORPHAN_AFTER_MS=15*60_000;
const LEGACY_ORPHAN_AFTER_MS=30*60_000;
const VERCEL_OWNER_SUFFIX=":vercel";
const WRITE_DEADLINE_MS=5*60_000;
const OWNER_PATTERN=/^(\d{13}):[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?::vercel)?$/i;
const ownerTime=(value:string)=>{const match=OWNER_PATTERN.exec(value);return match?Number(match[1]):NaN};
const createLock=(value:string)=>({createDeveloperMetadata:{developerMetadata:{metadataId:LOCK_ID,metadataKey:keyName,metadataValue:value,location:{spreadsheet:true},visibility:"DOCUMENT"}}});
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
// Reclaim only a real, expired exact owner. The delete and fixed-ID create
// are a single ordered atomic transaction: if a different owner acquired in
// the meantime, the create conflicts and the entire recovery fails safely.
async function readExpiredOwner(c:Credentials,now=Date.now()){
 if(process.env.VERCEL_ENV!=="production")return null;
 try{
  const response=await sheetReadRequest(SPW_MASTER_ID,`/developerMetadata/${LOCK_ID}`,c.email,c.key);
  if(!response.ok)return null;
  const data=await response.json() as {metadataId?:number;metadataKey?:string;metadataValue?:string;location?:{spreadsheet?:boolean};visibility?:string};
  const owner=data.metadataValue??"",created=ownerTime(owner);
  if(data.metadataId!==LOCK_ID||data.metadataKey!==keyName||data.location?.spreadsheet!==true||data.visibility!=="DOCUMENT"||!Number.isFinite(created)||created>now||now-created<(owner.endsWith(VERCEL_OWNER_SUFFIX)?ORPHAN_AFTER_MS:LEGACY_ORPHAN_AFTER_MS))return null;
  return owner;
 }catch{return null}
}
export async function acquireSpwLock(c:Credentials){
 const owner=`${Date.now()}:${randomUUID()}${process.env.VERCEL_ENV==="production"?VERCEL_OWNER_SUFFIX:""}`;
 let response:Response;
 try{response=await retryQuota(()=>batch(c,[createLock(owner)]));}
 catch{if(await confirmOwner(c,owner))return owner;throw new SpwWriteError("Status kunci SPW belum jelas. Jangan upload ulang sebelum statusnya diperiksa.",503,false);}
 if(!response.ok){
  if((response.status===408||response.status>=500)&&await confirmOwner(c,owner))return owner;
  if(response.status===400||response.status===409){
   const expired=await readExpiredOwner(c);
   if(expired){
    let recovered:Response|undefined;
    try{recovered=await retryQuota(()=>batch(c,[unlock(expired),createLock(owner)]));}
    catch{if(await confirmOwner(c,owner))return owner;throw new SpwWriteError("Status pemulihan kunci SPW belum terkonfirmasi. Data belum dikirim.",503,false);}
    if(recovered.ok||((recovered.status===408||recovered.status>=500)&&await confirmOwner(c,owner))){
     console.info("M238_SPW_LOCK_RECOVERED",{ageMinutes:Math.floor((Date.now()-ownerTime(expired))/60_000)});
     return owner;
    }
    // Never delete again after a competing acquisition or ambiguous response.
    response=recovered;
   }
  }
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
 const response=await sheetReadRequest(SPW_MASTER_ID,"?fields=sheets.properties,developerMetadata(metadataId,metadataKey,metadataValue)",c.email,c.key);
 if(!response.ok)throw new SpwWriteError("Struktur SPW tidak dapat dibaca.");
 const meta=await response.json() as {sheets:Array<{properties:{title:string;sheetId:number;gridProperties:{rowCount:number;columnCount:number}}}>;developerMetadata?:Array<{metadataId:number;metadataKey:string;metadataValue:string}>};
 // Do not send a stale writer's data if its lock is no longer current. The
 // lease deadline also prevents a timed-out invocation from resuming a write.
 const acquiredAt=ownerTime(owner),age=Date.now()-acquiredAt;
 if(!Number.isFinite(acquiredAt)||age<0||age>=WRITE_DEADLINE_MS||!meta.developerMetadata?.some(item=>item.metadataId===LOCK_ID&&item.metadataKey===keyName&&item.metadataValue===owner))
  throw new SpwWriteError("Kepemilikan kunci SPW berubah atau kedaluwarsa. Tidak ada data yang dikirim; mulai ulang dari file yang sama.",409,false);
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
 try{written=await retryQuota(()=>{if(Date.now()-acquiredAt>=WRITE_DEADLINE_MS)throw new SpwWriteError("Waktu proses SPW habis sebelum simpan. Mulai ulang dari file yang sama.",409);return batch(c,requests)})}catch(error){if(error instanceof SpwWriteError)throw error;throw new SpwWriteError("Status simpan SPW belum dapat dipastikan. Periksa data dan kunci upload sebelum mencoba kembali.",503,false)}
 if(!written.ok)throw new SpwWriteError(`Simpan SPW gagal (${written.status}). Periksa data sebelum mencoba kembali.`,503,written.status<500&&written.status!==408);
}
