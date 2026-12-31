import {NextResponse} from "next/server";
import {getSheetRangesFresh} from "@/lib/google-sheets";
import {readExchangeState} from "@/lib/exchange-detail-store";
import {adjustExchangeSales} from "@/lib/exchange-detail";
import {loadTargetBookedRows} from "@/lib/m238-daily-recovery-source";
import {parseSalesRow,isValidSale} from "@/lib/m238-sales-sanitize";
import {normalizedHeaders} from "@/lib/m238-fast-sales";
import {buildHomeAchievement} from "@/lib/m238-home-daily-achievement";

const SOURCE="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0",MASTER="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
const headers={"cache-control":"no-store"};
const todayJakarta=()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date());
const number=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value:Math.max(0,Number(String(value??"").replace(/[^0-9.-]/g,""))||0);
export async function GET(req?:Request){
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY,now=todayJakarta();
 const today=req?new URL(req.url).searchParams.get("asOf")||now:now;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(today)||today<"2026-01-01"||today>now||!Number.isFinite(Date.parse(today))||new Date(today).toISOString().slice(0,10)!==today)return NextResponse.json({error:"Tanggal laporan tidak valid."},{status:400,headers});
 const period=today.slice(0,7);
 if(!email||!key)return NextResponse.json({error:"Data penjualan belum terhubung."},{status:503,headers});
 try{
  const exchange=readExchangeState({email,key},{report:true});
  const [[config],[normalized],booked,state]=await Promise.all([
   getSheetRangesFresh(SOURCE,["Config!Q1:U120"],email,key),
   getSheetRangesFresh(MASTER,["'SALES DASHBOARD DATA'!A1:Q65537"],email,key),
   loadTargetBookedRows(email,key,period+"-01",today,exchange),
   exchange
  ]);
  if(!normalizedHeaders.every((h,i)=>normalized?.[0]?.[i]===h))throw Error("Struktur data SPW belum terverifikasi.");
  const label=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(period+"-01T00:00:00Z")).toLowerCase();
  const found=config.find(r=>String(r[0]??"").trim().toLowerCase()===label);
  if(!found)throw Error("Target bulan pilihan belum tersedia.");
  const target={amount:number(found[1]),device:number(found[2]),accessories:number(found[3]),vas:number(found[4])};
  const todayRows=normalized.slice(1).map(parseSalesRow).filter(r=>r.date===today&&r.store==="M238");
  const activeToday=today===now&&todayRows.length>0;
  const active=adjustExchangeSales(todayRows.filter(r=>isValidSale(r)),state);
  if(todayJakarta()!==now)throw Error("Tanggal berganti saat data dibaca.");
  return NextResponse.json(buildHomeAchievement({today,checkedAt:new Date().toISOString(),target,booked,active,activeToday}),{headers});
 }catch(error){console.warn("M238_HOME_ACHIEVEMENT",error instanceof Error?error.message:"Unknown error");return NextResponse.json({error:"Data terbaru belum berhasil dibaca. Coba lagi."},{status:503,headers})}
}
