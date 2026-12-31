import {randomInt,randomUUID} from "node:crypto";
import {getSheetRangesFresh,sheetReadRequest,sheetRequestOnce} from "./google-sheets";
import {assessRejectedLock} from "./m238-lock-diagnostics";
import {invoiceFingerprint,planRawExchangeEntry,type findCopasInvoice} from "./copas-invoices";
export const COPAS_ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const LOG="Data Copas Exchange Log",LOCK=238190126;
const HEADERS=["Operation ID","Removed At","Removed By","Reason","Original Row","Fingerprint","Date","Sales ID","Sales Name","Invoice","SAP Article","Description","Type","Qty","Amount","Product Category","Brand","Core","Scheme","Vendor","Week","Store","Concept"];
export type CopasCredentials={email:string;key:string};
type Sheet={sheetId:number;title:string;gridProperties:{rowCount:number;columnCount:number}};
export class CopasInvoiceError extends Error{constructor(message:string,public status=500,public safeToUnlock=true){super(message)}}
const request=(credentials:CopasCredentials,suffix:string,init?:RequestInit)=>sheetRequestOnce(COPAS_ID,suffix,credentials.email,credentials.key,init);
const batch=(credentials:CopasCredentials,requests:unknown[])=>request(credentials,":batchUpdate",{method:"POST",body:JSON.stringify({requests})});
async function metadata(credentials:CopasCredentials){
 const response=await sheetReadRequest(COPAS_ID,"?fields=sheets.properties",credentials.email,credentials.key);
 if(!response.ok){
  console.warn("copas-metadata-read",{status:response.status});
  const message=response.status===429||response.status>=500?"Google Sheets sedang sibuk. Cek data lagi sebelum simpan.":response.status===401||response.status===403?"Akses dashboard ke Data Copas ditolak. Hubungi pengelola dashboard.":"Struktur Data Copas belum bisa dibaca.";
  throw new CopasInvoiceError(`${message} (Google Sheets ${response.status})`,503);
 }
 const body=await response.json() as {sheets:Array<{properties:Sheet}>};return body.sheets.map(sheet=>sheet.properties);
}
export async function readCopasInvoiceSnapshot(credentials:CopasCredentials){
 const sheets=await metadata(credentials),sheet=sheets.find(sheet=>sheet.title==="Data Copas"),log=sheets.find(sheet=>sheet.title===LOG);
 if(!sheet||sheet.gridProperties.columnCount<17||sheet.gridProperties.rowCount>100000)throw new CopasInvoiceError("Struktur Data Copas tidak sesuai untuk pemeriksaan invoice.",422);
 const ranges=[`'Data Copas'!A2:Q${sheet.gridProperties.rowCount}`];
 if(log)ranges.push(`'${LOG}'!A1:W${log.gridProperties.rowCount}`);
 const [rows,history]=await getSheetRangesFresh(COPAS_ID,ranges,credentials.email,credentials.key);
 if(log&&!HEADERS.every((header,index)=>history?.[0]?.[index]===header))throw new CopasInvoiceError("Struktur riwayat exchange/cancel berubah. Penghapusan tidak dilanjutkan.",409);
 return{sheet,log,sheets,rows:rows||[],history:history||[]};
}
export async function readRawExchangeColumn(credentials:CopasCredentials,sheets:Sheet[]){
 const raw=sheets.find(sheet=>sheet.title.toUpperCase().replace(/\s/g,"")==="RAWSALESPERSON");
 if(!raw||raw.gridProperties.columnCount<25||raw.gridProperties.rowCount<2||raw.gridProperties.rowCount>200000)throw new CopasInvoiceError("RAW SalesPerson kolom Y tidak tersedia atau strukturnya berubah.",422);
 const title=raw.title.replace(/'/g,"''"),[rows]=await getSheetRangesFresh(COPAS_ID,[`'${title}'!Y2:Y${raw.gridProperties.rowCount}`],credentials.email,credentials.key);
 return rows||[];
}
export async function readRemovedInvoiceFingerprints(credentials:CopasCredentials,sheets?:Sheet[]){
 const log=(sheets??await metadata(credentials)).find(sheet=>sheet.title===LOG);if(!log)return [];
 const [rows]=await getSheetRangesFresh(COPAS_ID,[`'${LOG}'!F1:F${log.gridProperties.rowCount}`],credentials.email,credentials.key);
 if(rows?.[0]?.[0]!=="Fingerprint")throw new CopasInvoiceError("Riwayat exchange/cancel tidak sesuai. Cek ulang sebelum Cut Off.",409);
 return(rows||[]).slice(1).map(row=>String(row[0]??"")).filter(Boolean);
}
// Google explicitly rejects a 429 request. Only that response is safe to
// retry on a non-idempotent append; never replay timeout/network/5xx outcomes.
async function retryQuotaOnly(send:()=>Promise<Response>){
 const waits=[1000,2000,4000,8000,16000,32000];
 let remaining=65000;
 for(let n=0;;n++){
  const response=await send();
  if(response.status!==429||n===waits.length)return response;
  const seconds=Number(response.headers?.get("Retry-After"));
  const retryAfter=Number.isFinite(seconds)&&seconds>0?Math.min(seconds*1000,60000):0;
  const wait=Math.max(waits[n],retryAfter)+Math.floor(Math.random()*300);
  if(wait>remaining)return response;
  remaining-=wait;
  await response.body?.cancel().catch(()=>{});
  await new Promise(resolve=>setTimeout(resolve,wait));
 }
}
const LOCK_KEY="m238_copas_mutation_lock";
export async function acquireCopasLock(credentials:CopasCredentials,waitForQuota=false){
 const owner=`${Date.now()}:${randomUUID()}`;
 const acquire=()=>batch(credentials,[{createDeveloperMetadata:{developerMetadata:{metadataId:LOCK,metadataKey:LOCK_KEY,metadataValue:owner,location:{spreadsheet:true},visibility:"DOCUMENT"}}}]);
 const result=waitForQuota?await retryQuotaOnly(acquire):await acquire();
 if(!result.ok){
  const error=await assessRejectedLock("Data Copas",LOCK_KEY,result.status,()=>sheetReadRequest(COPAS_ID,`/developerMetadata/${LOCK}`,credentials.email,credentials.key));
  throw new CopasInvoiceError(error.message,error.status);
 }
 return owner;
}
export const unlock=(owner?:string)=>({deleteDeveloperMetadata:{dataFilter:{developerMetadataLookup:{metadataId:LOCK,...(owner?{metadataKey:LOCK_KEY,metadataValue:owner}:{})}}}});
type CutoffCommit={owner:string;sheet:Sheet;existingRows:number;values:unknown[][];dateKey:(value:unknown)=>string};
export async function commitCutoffRows(credentials:CopasCredentials,plan:CutoffCommit){
 const {owner,sheet,existingRows,values,dateKey}=plan;
 const start=1+existingRows,end=start+values.length;
 if(!/^\d{13}:[0-9a-f-]{36}$/i.test(owner)||sheet.title!=="Data Copas"||sheet.gridProperties.columnCount<17||
  !Number.isInteger(existingRows)||existingRows<0||start>sheet.gridProperties.rowCount||!values.length)
  throw new CopasInvoiceError("Struktur Data Copas berubah. Tidak ada transaksi yang dikirim.",409);
 const rows=values.map(row=>{
  const date=dateKey(row[0]),millis=Date.parse(date+"T00:00:00Z");
  if(row.length!==17||!Number.isFinite(millis)||new Date(millis).toISOString().slice(0,10)!==date)
   throw new CopasInvoiceError("Tanggal transaksi tidak valid. Tidak ada transaksi yang dikirim.",422);
  const normalized=[...row];normalized[0]=millis/86400000+25569;
  for(const i of [7,8]){
   const raw=String(row[i]??"").trim(),number=Number(raw);
   if(!raw||!Number.isFinite(number))throw new CopasInvoiceError("Qty atau nominal tidak valid. Tidak ada transaksi yang dikirim.",422);
   normalized[i]=number;
  }
  return cells(normalized);
 });
 const requests:unknown[]=[];
 if(end>sheet.gridProperties.rowCount)requests.push({appendDimension:{sheetId:sheet.sheetId,dimension:"ROWS",length:end-sheet.gridProperties.rowCount}});
 requests.push(
  {updateCells:{range:{sheetId:sheet.sheetId,startRowIndex:start,endRowIndex:end,startColumnIndex:0,endColumnIndex:17},rows,fields:"userEnteredValue"}},
  {repeatCell:{range:{sheetId:sheet.sheetId,startRowIndex:start,endRowIndex:end,startColumnIndex:0,endColumnIndex:1},cell:{userEnteredFormat:{numberFormat:{type:"DATE",pattern:"dd-mm-yyyy"}}},fields:"userEnteredFormat.numberFormat"}},
  unlock(owner)
 );
 // Sheet writes and exact-owner unlock commit together. An ambiguous result
 // must not replay the batch; the next preview reconciles persisted rows.
 const uncertain=()=>new CopasInvoiceError("Hasil simpan Cut Off belum terkonfirmasi. Cek hasil di Data Copas sebelum mengulang.",503,false);
 let response:Response;
 try{response=await retryQuotaOnly(()=>batch(credentials,requests))}catch{throw uncertain()}
 if(response.ok)return;
 if(response.status===408||response.status>=500)throw uncertain();
 if(response.status===429)throw new CopasInvoiceError("Google Sheets masih membatasi penyimpanan. Permintaan ini tidak menambahkan transaksi. Cek data lagi sebelum mencoba.",503);
 if(response.status===401||response.status===403)throw new CopasInvoiceError("Izin simpan Cut Off ke Google Sheets ditolak.",503);
 throw new CopasInvoiceError(`Google Sheets menolak batch Cut Off (${response.status}). Tidak ada penyimpanan ulang otomatis.`,503);
}
export async function releaseCopasLock(credentials:CopasCredentials,owner?:string){
 const release=()=>batch(credentials,[unlock(owner)]);
 const result=owner?await retryQuotaOnly(release):await release();if(!result.ok)throw new CopasInvoiceError("Kunci proses Data Copas belum dapat dilepas.",503);
}
const cells=(values:unknown[])=>({values:values.map(value=>({userEnteredValue:typeof value==="number"?{numberValue:value}:{stringValue:String(value??"")}}))});
// Shift only the transaction table; columns R onward stay at their original positions.
function compactRequests(snapshot:Awaited<ReturnType<typeof readCopasInvoiceSnapshot>>,removedRows:number[]=[]){
 const indices=new Set(removedRows.map(row=>row-1));
 const occupied=(row:unknown[])=>row.slice(0,17).some(value=>value!==null&&value!==undefined&&String(value)!=="");
 const last=snapshot.rows.findLastIndex(occupied);
 snapshot.rows.forEach((row,index)=>{if(index<last&&!occupied(row))indices.add(index+1)});
 const ranges:Array<{start:number;end:number}>=[];
 for(const index of [...indices].sort((a,b)=>a-b)){
  const last=ranges.at(-1);if(last&&last.end===index)last.end=index+1;else ranges.push({start:index,end:index+1});
 }
 return {blankRows:indices.size-removedRows.length,requests:ranges.reverse().map(({start,end})=>({deleteRange:{range:{sheetId:snapshot.sheet.sheetId,startRowIndex:start,endRowIndex:end,startColumnIndex:0,endColumnIndex:17},shiftDimension:"ROWS"}}))};
}
async function applyRemovalBatch(credentials:CopasCredentials,requests:unknown[]){
 let response:Response;
 try{response=await batch(credentials,requests)}catch{throw new CopasInvoiceError("Status perubahan belum terkonfirmasi. Muat ulang untuk memeriksa transaksi dan hubungi pengelola jika proses masih terkunci.",503,false)}
 if(!response.ok)throw new CopasInvoiceError(`Perubahan ditolak Google Sheets (${response.status}). Data tidak diubah sebagian.`,503,response.status<500);
}
export async function compactCopasRows(credentials:CopasCredentials,snapshot:Awaited<ReturnType<typeof readCopasInvoiceSnapshot>>){
 const plan=compactRequests(snapshot);
 await applyRemovalBatch(credentials,[...plan.requests,unlock()]);
 return {compactedRows:plan.blankRows};
}
export function buildCopasInvoiceRemoval(snapshot:Awaited<ReturnType<typeof readCopasInvoiceSnapshot>>,items:ReturnType<typeof findCopasInvoice>["items"],actor:string,reason:string,operationId:string,timestamp:string){
 let log=snapshot.log;const requests:unknown[]=[];
 if(!log){let id=randomInt(1_000_000,2_000_000_000);while(snapshot.sheets.some(sheet=>sheet.sheetId===id))id=randomInt(1_000_000,2_000_000_000);log={sheetId:id,title:LOG,gridProperties:{rowCount:1000,columnCount:23}};requests.push({addSheet:{properties:{...log,hidden:true}}},{updateCells:{range:{sheetId:id,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:23},rows:[cells(HEADERS)],fields:"userEnteredValue"}})}
 const start=Math.max(1,snapshot.history.length),end=start+items.length;
 if(end>log.gridProperties.rowCount)requests.push({appendDimension:{sheetId:log.sheetId,dimension:"ROWS",length:end-log.gridProperties.rowCount}});
 requests.push({updateCells:{range:{sheetId:log.sheetId,startRowIndex:start,endRowIndex:end,startColumnIndex:0,endColumnIndex:23},rows:items.map(item=>cells([operationId,timestamp,actor,reason,item.row,invoiceFingerprint(item.values),...item.values])),fields:"userEnteredValue"}});
 requests.push(...compactRequests(snapshot,items.map(item=>item.row)).requests);
 requests.push(unlock());return requests;
}
export async function removeCopasInvoice(credentials:CopasCredentials,snapshot:Awaited<ReturnType<typeof readCopasInvoiceSnapshot>>,items:ReturnType<typeof findCopasInvoice>["items"],actor:string,reason:string){
 const operationId=randomUUID(),timestamp=new Date().toISOString();
 await applyRemovalBatch(credentials,buildCopasInvoiceRemoval(snapshot,items,actor,reason,operationId,timestamp));
 return{operationId,timestamp};
}

export async function saveRawExchangeInvoice(credentials:CopasCredentials,invoice:string,owner?:string){
 const sheets=await metadata(credentials),column=await readRawExchangeColumn(credentials,sheets),plan=planRawExchangeEntry(column,invoice);
 if(!plan.added)return plan;
 const raw=sheets.find(sheet=>sheet.title.toUpperCase().replace(/\s/g,"")==="RAWSALESPERSON")!;
 const requests:unknown[]=[];
 if(plan.rowNumber>raw.gridProperties.rowCount)requests.push({appendDimension:{sheetId:raw.sheetId,dimension:"ROWS",length:plan.rowNumber-raw.gridProperties.rowCount}});
 requests.push({updateCells:{range:{sheetId:raw.sheetId,startRowIndex:plan.rowNumber-1,endRowIndex:plan.rowNumber,startColumnIndex:24,endColumnIndex:25},rows:[cells([plan.invoice])],fields:"userEnteredValue"}},unlock(owner));
 // Verify the exact cell against a fresh read. The batch also releases the
 // owner-specific lock; never replay an ambiguous mutation.
 const title=raw.title.replace(/'/g,"''");
 const verified=async()=>{try{const [values]=await getSheetRangesFresh(COPAS_ID,[`'${title}'!Y${plan.rowNumber}:Y${plan.rowNumber}`],credentials.email,credentials.key);return String(values?.[0]?.[0]??"").trim()===plan.invoice}catch{return false}};
 const uncertain=()=>new CopasInvoiceError("Status penyimpanan belum terverifikasi. Cek riwayat/kolom Y sebelum mencoba kembali.",503,false);
 let response:Response;
 try{response=await batch(credentials,requests)}catch{if(await verified())return plan;throw uncertain()}
 if(!response.ok){
  if(response.status===408||response.status>=500){if(await verified())return plan;throw uncertain()}
  throw new CopasInvoiceError(response.status===429?"Google Sheets sedang membatasi penyimpanan. Nomor belum disimpan; coba lagi nanti.":`Nomor invoice exchange belum disimpan (${response.status}).`,503);
 }
 if(!await verified())throw new CopasInvoiceError("Google Sheets menerima nomor tetapi pembacaan ulang belum terverifikasi. Cek riwayat sebelum mencoba kembali.",503);
 return plan;
}
