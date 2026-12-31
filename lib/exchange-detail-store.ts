import {randomUUID} from "node:crypto";
import {canShareNetlifyReads,getSheetReadGeneration,getSheetRangesFresh,sheetRequestOnce} from "./google-sheets";
import {COPAS_ID,CopasInvoiceError,type CopasCredentials} from "./copas-invoice-store";
import {readExchangeHistory,readExchangeSheetMetadata,EXCHANGE_ARCHIVE,EXCHANGE_HEADERS} from "./exchange-archive-store";
import {DETAIL_SHEET,AUDIT_SHEET,GROSS_SHEET,DETAIL_HEADERS,buildExchangePlan,confirmExchangeSelection,type ExchangeSale,type ExchangeState} from "./exchange-detail";
import {copasDate} from "./copas-invoices";
const MASTER="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
// Report readers may reuse a recent fully verified exchange ledger. Strict
// mutation/preflight readers never use this snapshot or a pending report read.
const reportExchange=new Map<string,{generation:number;at:number;value:ExchangeState}>();
const reportPending=new Map<string,Promise<ExchangeState>>();
const reportBackoff=new Map<string,number>();
async function readExchangeStateFresh(c:CopasCredentials):Promise<ExchangeState>{
 const meta=await readExchangeSheetMetadata(c),detail=meta.sheets.find(s=>s.title===DETAIL_SHEET),raw=meta.sheets.find(s=>s.title.toUpperCase().replace(/\s/g,"")==="RAWSALESPERSON"),archive=meta.archive;
 if(!raw)throw new Error("RAW SalesPerson tidak tersedia.");
 const ranges=[`'${raw.title.replace(/'/g,"''")}'!Y2:Y${raw.gridProperties.rowCount}`];
 const detailIndex=detail?ranges.push(`'${DETAIL_SHEET}'!A1:Q${detail.gridProperties.rowCount}`)-1:-1;
 const archiveIndex=archive?ranges.push(`'${EXCHANGE_ARCHIVE}'!A1:D${archive.gridProperties.rowCount}`)-1:-1;
 const blocks=await getSheetRangesFresh(COPAS_ID,ranges,c.email,c.key);
 const legacy=blocks[0],values=detailIndex>=0?blocks[detailIndex]:[],history=archiveIndex>=0?blocks[archiveIndex]:[];
 if(detail&&!DETAIL_HEADERS.every((h,i)=>values?.[0]?.[i]===h))throw new Error("Struktur Detail Exchange berubah. Perhitungan dihentikan.");
 if(archive&&!EXCHANGE_HEADERS.every((h,i)=>history?.[0]?.[i]===h))throw new CopasInvoiceError("Struktur arsip exchange berubah. Proses dihentikan.",409);
 return{history:(history||[]).slice(1),details:(values||[]).slice(1),legacy:(legacy||[]).map(r=>String(r[0]??"").trim()).filter(Boolean)};
}
export async function readExchangeState(c:CopasCredentials,options:{report?:boolean;refresh?:boolean}={}):Promise<ExchangeState>{
 if(!options.report||!canShareNetlifyReads?.())return readExchangeStateFresh(c);
 const generation=getSheetReadGeneration(COPAS_ID),cacheKey=c.email,flightKey=cacheKey+":"+generation;
 const cached=reportExchange.get(cacheKey);
 if(!options.refresh&&cached&&cached.generation===generation&&Date.now()-cached.at<30_000)return cached.value;
 const active=reportPending.get(flightKey);if(active)return active;
 if((reportBackoff.get(flightKey)||0)>Date.now())throw new CopasInvoiceError("Sumber data exchange sedang sibuk. Coba lagi nanti (Google Sheets 429)",503);
 const task=readExchangeStateFresh(c);reportPending.set(flightKey,task);
 try{const value=await task;if(generation===getSheetReadGeneration(COPAS_ID)){reportExchange.set(cacheKey,{generation,at:Date.now(),value});reportBackoff.delete(flightKey);}return value}
 catch(error){if(/429/.test(error instanceof Error?error.message:"")){reportBackoff.set(flightKey,Date.now()+12_000);for(const[k,until]of reportBackoff)if(until<Date.now()||reportBackoff.size>32)reportBackoff.delete(k)}throw error}
 finally{if(reportPending.get(flightKey)===task)reportPending.delete(flightKey)}
}
export async function readInvoiceExchangePlan(c:CopasCredentials,invoice:string,store:string){
 const meta=await readExchangeHistory(c),detail=meta.sheets.find(s=>s.title===DETAIL_SHEET),audit=meta.sheets.find(s=>s.title===AUDIT_SHEET),copas=meta.sheets.find(s=>s.title==="Data Copas"),raw=meta.sheets.find(s=>s.title.toUpperCase().replace(/\s/g,"")==="RAWSALESPERSON"),gross=meta.sheets.find(s=>s.title===GROSS_SHEET);
 if(!copas||!raw||!detail||!audit||!gross)throw new Error("Detail Exchange belum siap. Hubungi pengelola dashboard.");
 const [values,[normalized]]=await Promise.all([getSheetRangesFresh(COPAS_ID,[`'Data Copas'!D2:D${copas.gridProperties.rowCount}`,`'${GROSS_SHEET}'!A2:Q65536`,`'${DETAIL_SHEET}'!A1:Q${detail.gridProperties.rowCount}`,`'${AUDIT_SHEET}'!A1:Q${audit.gridProperties.rowCount}`,`'${raw.title.replace(/'/g,"''")}'!Y2:Y${raw.gridProperties.rowCount}`],c.email,c.key),getSheetRangesFresh(MASTER,["'SALES DASHBOARD DATA'!A2:Q65537"],c.email,c.key)]);
 const [copasIndex,grossRows,detailRows,auditRows,column]=values;
 const matches=(copasIndex||[]).flatMap((r,i)=>String(r[0]??"").trim()===invoice?[i+2]:[]);
 const [copasBlock]=matches.length?await getSheetRangesFresh(COPAS_ID,[`'Data Copas'!A${matches[0]}:Q${matches.at(-1)}`],c.email,c.key):[[]];
 const copasRows=(copasBlock||[]).filter(r=>String(r[3]??"").trim()===invoice);
 if(![detailRows,auditRows].every(rows=>DETAIL_HEADERS.every((h,i)=>rows?.[0]?.[i]===h)))throw new Error("Header Detail Exchange/audit tidak sesuai.");
 const parse=(r:unknown[],normalized=false):ExchangeSale=>({date:copasDate(r[0]),id:String(r[1]??""),name:String(r[2]??""),invoice:String(r[3]??"").trim(),article:String(r[4]??"").trim().toUpperCase(),description:String(r[5]??""),qty:Number(r[7])||0,amount:Number(r[8])||0,store:String(r[15]||"M238"),sourceKey:normalized?String(r[16]??""):undefined});
 const active=(normalized||[]).map(r=>parse(r,true)),rawRows=(grossRows||[]).map(r=>parse(r)),dates=new Set(active.map(r=>r.date));
 // One source for each date: accumulated Data Copas, then current SPW as authority.
 const activeRows=[...active,...rawRows.filter(r=>!dates.has(r.date))],activeDates=new Set(activeRows.map(r=>r.date));
 const rows=[...(copasRows||[]).map(r=>parse(r)).filter(r=>!activeDates.has(r.date)),...activeRows];
 const state={history:meta.history,details:(detailRows||[]).slice(1),legacy:(column||[]).map(r=>String(r[0]??"").trim()).filter(Boolean)};
 return{plan:buildExchangePlan(rows,invoice,store,state),detail,audit,raw,column:column||[],state,auditRows:auditRows||[]};
}
const cells=(values:unknown[])=>({values:values.map(v=>({userEnteredValue:typeof v==="number"?{numberValue:v}:{stringValue:String(v??"")}}))});
export async function saveInvoiceExchange(c:CopasCredentials,snapshot:Awaited<ReturnType<typeof readInvoiceExchangePlan>>,input:unknown,mode:unknown,actor:string){
 const items=confirmExchangeSelection(snapshot.plan,input,mode),operationId=randomUUID(),timestamp=new Date().toISOString();
 const rows=items.map(item=>[operationId,timestamp,actor,"CONFIRMED",mode,item.date,snapshot.plan.store,item.id??item.staffId??"",item.invoice,item.article,Math.round(item.amount/item.qty*1e6)/1e6,item.qty,item.amount,item.exchangeQty,item.exchangeAmount,item.key,item.formulaKey]);
 const requests:unknown[]=[],positions=new Map(snapshot.state.details.map((r,i)=>[String(r[15]),i+1]));let next=snapshot.state.details.length+1;
 const writes=rows.map(row=>({row,position:positions.get(String(row[15]))??next++}));
 const detailEnd=Math.max(...writes.map(w=>w.position+1));if(detailEnd>snapshot.detail.gridProperties.rowCount)requests.push({appendDimension:{sheetId:snapshot.detail.sheetId,dimension:"ROWS",length:detailEnd-snapshot.detail.gridProperties.rowCount}});
 for(const w of writes)requests.push({updateCells:{range:{sheetId:snapshot.detail.sheetId,startRowIndex:w.position,endRowIndex:w.position+1,startColumnIndex:0,endColumnIndex:17},rows:[cells(w.row)],fields:"userEnteredValue"}});
 const auditStart=snapshot.auditRows.length,auditEnd=auditStart+rows.length;if(auditEnd>snapshot.audit.gridProperties.rowCount)requests.push({appendDimension:{sheetId:snapshot.audit.sheetId,dimension:"ROWS",length:auditEnd-snapshot.audit.gridProperties.rowCount}});
 requests.push({updateCells:{range:{sheetId:snapshot.audit.sheetId,startRowIndex:auditStart,endRowIndex:auditEnd,startColumnIndex:0,endColumnIndex:17},rows:rows.map(cells),fields:"userEnteredValue"}});
 snapshot.column.forEach((r,i)=>{if(String(r[0]??"").trim()===snapshot.plan.invoice)requests.push({updateCells:{range:{sheetId:snapshot.raw.sheetId,startRowIndex:i+1,endRowIndex:i+2,startColumnIndex:24,endColumnIndex:25},rows:[{values:[{}]}],fields:"userEnteredValue"}})});
 let response:Response;try{response=await sheetRequestOnce(COPAS_ID,":batchUpdate",c.email,c.key,{method:"POST",body:JSON.stringify({requests})})}catch{throw new CopasInvoiceError("Status simpan belum terkonfirmasi. Cek ulang invoice sebelum mencoba kembali.",503,false)}
 if(!response.ok)throw new CopasInvoiceError(`Simpan exchange ditolak (${response.status}). Data tidak diubah sebagian.`,503,response.status<500);
 // Read only the audit rows just written, not the full ledger. The Sheets
 // batch is atomic across detail, audit and legacy-Y removal.
 let audit;
 try{[audit]=await getSheetRangesFresh(COPAS_ID,[`'${AUDIT_SHEET}'!A${auditStart+1}:Q${auditEnd}`],c.email,c.key)}catch{throw new CopasInvoiceError("Google Sheets menerima exchange, tetapi pembacaan ulang belum terverifikasi. Cek riwayat sebelum mencoba lagi.",503)}
 if(audit?.length!==rows.length||!rows.every((r,i)=>String(audit[i]?.[0])===operationId&&String(audit[i]?.[8])===String(r[8])&&String(audit[i]?.[15])===String(r[15])&&Number(audit[i]?.[13])===Number(r[13])))throw new CopasInvoiceError("Exchange belum terverifikasi di riwayat. Cek ulang sebelum mencoba lagi.",503);
 return{operationId,date:items[0].date,exchangedQty:items.reduce((a,r)=>a+r.exchangeQty,0),remainingQty:items.reduce((a,r)=>a+r.qty-r.exchangeQty,0),exchangedAmount:items.reduce((a,r)=>a+r.exchangeAmount,0),remainingAmount:items.reduce((a,r)=>a+r.amount-r.exchangeAmount,0)};
}
