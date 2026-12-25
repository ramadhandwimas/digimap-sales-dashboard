import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {getSheetRanges} from "@/lib/google-sheets";
import {readExchangeState} from "@/lib/exchange-detail-store";
import {loadCurrentDayRows} from "@/lib/m238-daily-recovery-source";
import {getCachedSalesSource} from "@/lib/m238-sales-source-cache";
import {dailyFocusReport} from "@/lib/daily-focus-report";

export const runtime="nodejs";
const SOURCE="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const headers={"cache-control":"private, no-store"};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
export async function GET(req:NextRequest){
 if(!verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))return json({error:"Sesi login berakhir."},401);
 const detail=req.nextUrl.searchParams.get("detail");
 if(detail!==null&&detail!=="acc"&&detail!=="vas")return json({error:"Jenis detail report tidak valid."},400);
 const date=req.nextUrl.searchParams.get("date")||"",email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!/^20\d{2}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return json({error:"Tanggal report tidak valid."},400);
 if(!email||!key)return json({error:"Koneksi Google Sheets belum tersedia."},503);
 try{
  const exchange=readExchangeState({email,key},{report:true});
  const master=getSheetRanges(SOURCE,["'Master'!I1:L1000"],email,key);
  const [scoped,[vendors=[]]]=await Promise.all([loadCurrentDayRows(email,key,date,exchange,true),master,exchange]);
  let rows=scoped;
  if(rows===null){
   const source=await getCachedSalesSource(email,key,true);
   rows=(source.activeDates.includes(date)?source.rawSales:source.dataCopas).filter(row=>row.date===date);
  }
  return json(dailyFocusReport(date,rows,vendors,detail??undefined));
 }catch{return json({error:"Detail ACC Fokus dan VAS belum berhasil dibaca. Coba lagi."},503)}
}
