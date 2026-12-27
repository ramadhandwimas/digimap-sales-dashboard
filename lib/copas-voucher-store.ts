import {randomInt,randomUUID} from "node:crypto";
import {COPAS_ID,CopasInvoiceError,unlock,type CopasCredentials} from "./copas-invoice-store";
import {getSheetRangesFresh,sheetReadRequest,sheetRequestOnce} from "./google-sheets";
import {planCopasVoucherCleanup,validCopasHeader,VOUCHER_ARCHIVE,VOUCHER_ARCHIVE_HEADERS,type VoucherCleanupPlan} from "./copas-voucher-cleanup";
type Sheet={sheetId:number;title:string;gridProperties:{rowCount:number;columnCount:number}};
type Snapshot={sheet:Sheet;archive?:Sheet;sheets:Sheet[];rows:unknown[][];history:unknown[][]};
const cells=(values:unknown[])=>({values:values.map(value=>({userEnteredValue:typeof value==="number"?{numberValue:value}:{stringValue:String(value??"")}}))});
export async function readVoucherSnapshot(c:CopasCredentials):Promise<Snapshot>{
 const metadata=await sheetReadRequest(COPAS_ID,"?fields=sheets.properties",c.email,c.key);
 if(!metadata.ok)throw new CopasInvoiceError("Struktur Data Copas belum bisa dibaca.",503);
 const {sheets:wrapped}=await metadata.json() as {sheets:Array<{properties:Sheet}>};
 const sheets=wrapped.map(s=>s.properties),sheet=sheets.find(s=>s.title==="Data Copas"),archive=sheets.find(s=>s.title===VOUCHER_ARCHIVE);
 if(!sheet||sheet.gridProperties.columnCount<17||sheet.gridProperties.rowCount>100000)throw new CopasInvoiceError("Struktur Data Copas berubah.",409);
 if(archive&&(archive.gridProperties.columnCount<21||archive.gridProperties.rowCount>100000))throw new CopasInvoiceError("Struktur arsip voucher berubah.",409);
 const ranges=[`'Data Copas'!A1:Q${sheet.gridProperties.rowCount}`];
 if(archive)ranges.push(`'${VOUCHER_ARCHIVE}'!A1:U${archive.gridProperties.rowCount}`);
 const [table,history]=await getSheetRangesFresh(COPAS_ID,ranges,c.email,c.key);
 if(!validCopasHeader(table?.[0]??[]))throw new CopasInvoiceError("Header Data Copas berubah. Tidak ada data dihapus.",409);
 if(archive&&!VOUCHER_ARCHIVE_HEADERS.every((v,i)=>history?.[0]?.[i]===v))throw new CopasInvoiceError("Header arsip voucher berubah. Tidak ada data dihapus.",409);
 return {sheet,archive,sheets,rows:table.slice(1),history:history||[]};
}
export function buildVoucherRemoval(snapshot:Snapshot,plan:VoucherCleanupPlan,owner:string,actor:string,operationId:string,timestamp:string){
 const rechecked=planCopasVoucherCleanup(snapshot.rows,plan.period);
 if(!plan.count||plan.count>1000||plan.planId!==rechecked.planId||!/^\d{13}:[0-9a-f-]{36}$/i.test(owner))throw new CopasInvoiceError("Daftar voucher berubah. Cek ulang.",409);
 // Rebuild from trusted snapshot, never trust passed row locations or client values.
 let archive=snapshot.archive;const requests:unknown[]=[];
 if(!archive){
  let id=randomInt(1_000_000,2_000_000_000);
  while(snapshot.sheets.some(s=>s.sheetId===id))id=randomInt(1_000_000,2_000_000_000);
  archive={sheetId:id,title:VOUCHER_ARCHIVE,gridProperties:{rowCount:1000,columnCount:21}};
  requests.push({addSheet:{properties:{...archive,hidden:true}}},{updateCells:{range:{sheetId:id,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:21},rows:[cells(VOUCHER_ARCHIVE_HEADERS)],fields:"userEnteredValue"}});
 }
 const start=Math.max(1,snapshot.history.length),end=start+rechecked.count;
 if(end>archive.gridProperties.rowCount)requests.push({appendDimension:{sheetId:archive.sheetId,dimension:"ROWS",length:end-archive.gridProperties.rowCount}});
 requests.push({updateCells:{range:{sheetId:archive.sheetId,startRowIndex:start,endRowIndex:end,startColumnIndex:0,endColumnIndex:21},rows:rechecked.items.map(item=>cells([operationId,timestamp,actor,item.row,...item.values])),fields:"userEnteredValue"}});
 // Clear only A:Q for the exact voucher line. Keep row indexes, formulas R+
 // and all other invoice lines intact, including other months and stores.
 for(const item of rechecked.items)requests.push({updateCells:{range:{sheetId:snapshot.sheet.sheetId,startRowIndex:item.row-1,endRowIndex:item.row,startColumnIndex:0,endColumnIndex:17},rows:[{values:Array.from({length:17},()=>({}))}],fields:"userEnteredValue"}});
 requests.push(unlock(owner));
 return requests;
}
export async function removeCopasVouchers(c:CopasCredentials,snapshot:Snapshot,plan:VoucherCleanupPlan,owner:string,actor:string){
 const operationId=randomUUID(),timestamp=new Date().toISOString(),requests=buildVoucherRemoval(snapshot,plan,owner,actor,operationId,timestamp);
 const uncertain=()=>new CopasInvoiceError("Status penghapusan belum terkonfirmasi. Jangan ulangi. Cek Data Copas dan arsip voucher.",503,false);
 let response:Response;
 try{response=await sheetRequestOnce(COPAS_ID,":batchUpdate",c.email,c.key,{method:"POST",body:JSON.stringify({requests})})}catch{throw uncertain()}
 if(response.status===408||response.status>=500)throw uncertain();
 if(!response.ok)throw new CopasInvoiceError(`Penghapusan ditolak Google Sheets (${response.status}). Tidak ada data dihapus sebagian.`,503);
 return {operationId,timestamp};
}
