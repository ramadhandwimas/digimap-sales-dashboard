import {NextRequest,NextResponse} from "next/server";
import {randomInt} from "node:crypto";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {isStoreSpv} from "@/lib/spv-access";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {getSheetRangesFresh,sheetReadRequest,sheetRequestOnce} from "@/lib/google-sheets";
import {COPAS_ID,acquireCopasLock,releaseCopasLock,readCopasInvoiceSnapshot,readRemovedInvoiceFingerprints,unlock} from "@/lib/copas-invoice-store";
import {SPW_MASTER_ID,acquireSpwLock,releaseSpwLock} from "@/lib/spw-store";
import {GROSS_SHEET} from "@/lib/exchange-detail";
import {readExchangeState} from "@/lib/exchange-detail-store";
import {copasDate} from "@/lib/copas-invoices";
import {archiveExclusions} from "@/lib/exchange-archive";
import {expandActiveSpwForCutoff,isCutoffVoucher} from "@/lib/m238-cutoff-source";
import {planExactCorrection,type CorrectionSelection} from "@/lib/m238-cutoff-correction";
import {refreshDailySummaryPeriods} from "@/lib/m238-daily-summary-cache";
const AUDIT="Data Copas Correction Audit",HEADERS=["At","Actor NIK","Plan ID","Row","Evidence","Before Qty","Before Amount","After Qty","After Amount","Original A:Q"];
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});
const eligibleHost=(host:string)=>host==="m238-dashboard.vercel.app"&&process.env.VERCEL_ENV==="production";
export async function POST(req:NextRequest){
 if(isLoginDesignPreview()||!eligibleHost(req.nextUrl.hostname))return json({error:"Koreksi hanya tersedia di dashboard production."},403);
 if(req.headers.get("origin")!==req.nextUrl.origin)return json({error:"Asal permintaan tidak valid."},403);
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);if(!session)return json({error:"Silakan login kembali."},401);
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;if(!email||!key)return json({error:"Google Sheets belum dikonfigurasi."},503);
 const creds={email,key};let copasOwner="",spwOwner="",uncertain=false;
 try{
  if(!await isStoreSpv(session.nik,email,key))return json({error:"Koreksi hanya boleh dilakukan SPV M238."},403);
  const body=await req.json();if(body.action!=="preview"&&body.action!=="apply")return json({error:"Aksi tidak valid."},400);
  if(body.action==="apply"){if(body.confirmed!==true||typeof body.planId!=="string")return json({error:"Konfirmasi bukti invoice diperlukan."},400);spwOwner=await acquireSpwLock(creds);copasOwner=await acquireCopasLock(creds,true)}
  const input:CorrectionSelection=body.selection;
  const snapshot=await readCopasInvoiceSnapshot(creds);
  const [header,raw]=await getSheetRangesFresh(COPAS_ID,["'Data Copas'!A1:Q1","'"+GROSS_SHEET+"'!A2:Q65536"],email,key);
  if(![[0,"DATE"],[1,"SALES ID"],[3,"INVOICE"],[4,"SAP ARTICLE"],[7,"QTY"],[8,"AMOUNT"],[15,"STORE"]].every(([index,name])=>String(header?.[0]?.[Number(index)]??"").trim().toUpperCase()===name))throw Error("Header Data Copas berubah.");
  const [normalized,spw238,spw996]=await getSheetRangesFresh(SPW_MASTER_ID,["'SALES DASHBOARD DATA'!A2:Q65537","'SPW M238'!A2:C65537","'SPW M996'!A2:C65537"],email,key);
  const estimatedQty=new Set<unknown[]>();const active=expandActiveSpwForCutoff(normalized||[],spw238||[],spw996||[],undefined,row=>estimatedQty.add(row));
  const state=await readExchangeState(creds),excluded=archiveExclusions(state.history);
  const invoiceKey=(v:unknown)=>String(v??"").replace(/\u00a0/g," ").replace(/[\u200B-\u200D\u2060\uFEFF]/g,"").trim().toUpperCase();
  if(state.legacy.some(invoice=>invoiceKey(invoice)===invoiceKey(input?.invoice))||state.details.some(row=>invoiceKey(row[3])==="CONFIRMED"&&Number(row[13])>0&&invoiceKey(row[8])===invoiceKey(input?.invoice)&&copasDate(row[5])===input?.date&&invoiceKey(row[6])===input?.store))throw Error("Invoice tercatat di kolom exchange RAW. Gunakan alur exchange/cancel, bukan koreksi Cut Off.");
  const plan=planExactCorrection(input,snapshot.rows,raw||[],active,excluded,estimatedQty);
  const removed=await readRemovedInvoiceFingerprints(creds,snapshot.sheets);
  if([plan.fingerprint,plan.referenceFingerprint,plan.activeFingerprint].some(f=>removed.includes(f))||isCutoffVoucher(plan.original))throw Error("Invoice ini sudah diarsipkan atau voucher.");
  // FORMULA retrieval ensures the two cells we may update are literals and still match the fresh plan.
  const range="'Data Copas'!H"+plan.rowNumber+":I"+plan.rowNumber;
  const formulaRes=await sheetReadRequest(COPAS_ID,"/values/"+encodeURIComponent(range)+"?valueRenderOption=FORMULA",email,key);
  if(!formulaRes.ok)throw Error("Isi sel Qty/Nominal belum dapat diperiksa.");
  const row=(await formulaRes.json()).values?.[0]??[];
  if(typeof row[0]!=="number"||typeof row[1]!=="number"||row[0]!==plan.before.qty||row[1]!==plan.before.amount)throw Error("Sel Qty/Nominal mengandung formula atau telah berubah. Tidak ada koreksi.");
  const publicPlan={planId:plan.planId,rowNumber:plan.rowNumber,before:plan.before,after:plan.after};
  if(body.action==="preview")return json(publicPlan);
  if(body.planId!==plan.planId)return json({error:"Data berubah sejak pengecekan. Cek rencana ulang."},409);
  const audit=snapshot.sheets.find(s=>s.title===AUDIT),requests:unknown[]=[];
  let auditId=audit?.sheetId;
  const value=(v:string|number)=>({userEnteredValue:typeof v==="number"?{numberValue:v}:{stringValue:v}});
  if(auditId==null){do{auditId=randomInt(1_000_000,2_000_000_000)}while(snapshot.sheets.some(s=>s.sheetId===auditId));requests.push({addSheet:{properties:{sheetId:auditId,title:AUDIT,hidden:true,gridProperties:{rowCount:1000,columnCount:HEADERS.length}}}},{updateCells:{range:{sheetId:auditId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:HEADERS.length},rows:[{values:HEADERS.map(value)}],fields:"userEnteredValue"}})}
  else{const [headers]=await getSheetRangesFresh(COPAS_ID,["'"+AUDIT+"'!A1:J1"],email,key);if(!HEADERS.every((h,i)=>headers?.[0]?.[i]===h))throw Error("Arsip koreksi tidak valid.");}
  requests.push({appendCells:{sheetId:auditId,rows:[{values:[new Date().toISOString(),session.nik,plan.planId,plan.rowNumber,input.evidence,plan.before.qty,plan.before.amount,plan.after.qty,plan.after.amount,JSON.stringify(plan.original)].map(value)}],fields:"userEnteredValue"}});
  for(const [column,before,after] of [[7,plan.before.qty,plan.after.qty],[8,plan.before.amount,plan.after.amount]])if(before!==after)requests.push({updateCells:{range:{sheetId:snapshot.sheet.sheetId,startRowIndex:plan.rowNumber-1,endRowIndex:plan.rowNumber,startColumnIndex:column,endColumnIndex:column+1},rows:[{values:[value(after)]}],fields:"userEnteredValue"}});
  requests.push(unlock(copasOwner));
  let result;try{result=await sheetRequestOnce(COPAS_ID,":batchUpdate",email,key,{method:"POST",body:JSON.stringify({requests})})}catch{uncertain=true;throw Error("Hasil koreksi belum terkonfirmasi. Jangan ulangi; cek arsip dan Data Copas dulu.")}
  if(!result.ok){if(result.status===408||result.status>=500)uncertain=true;throw Error(uncertain?"Hasil koreksi belum terkonfirmasi. Cek Data Copas dulu.":"Google Sheets menolak koreksi. Tidak ada batch yang diulang.")}
  copasOwner="";
  let summaryWarning=false;
  try{await releaseSpwLock(creds,spwOwner);spwOwner=""}catch{summaryWarning=true}
  if(!spwOwner)try{await refreshDailySummaryPeriods([input.date.slice(0,7)],creds)}catch{summaryWarning=true}
  return json({ok:true,...publicPlan,summaryWarning,message:summaryWarning?"Koreksi tersimpan, ringkasan perlu dimuat ulang.":"Koreksi tersimpan dan diarsipkan. Cek Cut Off kembali."});
 }catch(e){return json({error:e instanceof Error?e.message:"Koreksi belum berhasil."},uncertain?503:409)}
 finally{if(copasOwner&&!uncertain)await releaseCopasLock(creds,copasOwner).catch(()=>{});if(spwOwner)await releaseSpwLock(creds,spwOwner).catch(()=>{})}
}
