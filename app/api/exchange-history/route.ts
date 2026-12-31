import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {COPAS_ID} from "@/lib/copas-invoice-store";
import {readExchangeHistory} from "@/lib/exchange-archive-store";
import {copasDate} from "@/lib/copas-invoices";
import {DETAIL_SHEET,DETAIL_HEADERS,GROSS_SHEET} from "@/lib/exchange-detail";
import {getSheetRangesFresh} from "@/lib/google-sheets";
import {buildExchangeHistory,validMonth} from "@/lib/exchange-history-view";
const MASTER="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
const LOG="Data Copas Exchange Log";
const LOG_HEADERS=["Operation ID","Removed At","Removed By","Reason","Original Row","Fingerprint","Date","Sales ID","Sales Name","Invoice","SAP Article","Description","Type","Qty","Amount","Product Category","Brand","Core","Scheme","Vendor","Week","Store","Concept"];
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"cache-control":"private, no-store"}});
export async function GET(req:NextRequest){
 if(!verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))return json({error:"Silakan login kembali."},401);
 const period=req.nextUrl.searchParams.get("period")??"";
 if(!validMonth(period))return json({error:"Pilih bulan yang valid."},400);
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return json({error:"Koneksi Google Sheets belum tersedia."},503);
 try{
  const meta=await readExchangeHistory({email,key});
  const raw=meta.sheets.find(s=>s.title.toUpperCase().replace(/\s/g,"")==="RAWSALESPERSON"),copas=meta.sheets.find(s=>s.title==="Data Copas"),detail=meta.sheets.find(s=>s.title===DETAIL_SHEET),gross=meta.sheets.find(s=>s.title===GROSS_SHEET),log=meta.sheets.find(s=>s.title===LOG);
  if(!raw||!copas)throw Error("Sumber exchange belum lengkap.");
  const rawTitle=raw.title.replace(/'/g,"''");
  const ranges=[`'${rawTitle}'!Y2:Y${raw.gridProperties.rowCount}`],add=(title:string,range:string)=>ranges.push(`'${title}'!${range}`)-1;
  const di=detail?add(detail.title,`A1:Q${detail.gridProperties.rowCount}`):-1,li=log?add(log.title,`A1:W${log.gridProperties.rowCount}`):-1;
  const blocks=await getSheetRangesFresh(COPAS_ID,ranges,email,key),details=di>=0?blocks[di]:[],logs=li>=0?blocks[li]:[];
  if(detail&&!DETAIL_HEADERS.every((v,i)=>details?.[0]?.[i]===v))throw Error("Struktur Detail Exchange berubah.");
  if(log&&!LOG_HEADERS.every((v,i)=>logs?.[0]?.[i]===v))throw Error("Struktur Exchange Log berubah.");
  const legacy=(blocks[0]||[]).map(r=>String(r[0]??"").trim()).filter(Boolean);
  const needEvidence=legacy.length>0||meta.history.some(r=>String(r[0])===period)||(details||[]).some(r=>r[3]==="CONFIRMED"&&copasDate(r[5])?.slice(0,7)===period);
  let sources:unknown[][][]=[];
  if(needEvidence){
   const sourceRanges=[`'Data Copas'!A2:Q${copas.gridProperties.rowCount}`,`'${rawTitle}'!AB2:AR${raw.gridProperties.rowCount}`];
   if(gross)sourceRanges.push(`'${gross.title}'!A2:Q${gross.gridProperties.rowCount}`);
   const [source,[normalized]]=await Promise.all([getSheetRangesFresh(COPAS_ID,sourceRanges,email,key),getSheetRangesFresh(MASTER,["'SALES DASHBOARD DATA'!A2:Q65537"],email,key)]);
   sources=[normalized||[],source[2]||[],source[0]||[],source[1]||[],(logs||[]).slice(1).map(r=>r.slice(6,23))];
  }
  return json(buildExchangeHistory(period,{details:(details||[]).slice(1),history:meta.history,legacy},(logs||[]).slice(1),sources));
 }catch(error){console.warn("exchange-history read failed",error instanceof Error?error.message:"unknown");return json({error:"Riwayat belum bisa dimuat dari sumber. Coba lagi; tidak ada transaksi yang diubah."},503)}
}
