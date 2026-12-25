import {NextRequest,NextResponse} from "next/server";
import {loadCurrentDayRows} from "@/lib/m238-daily-recovery-source";
import {getCachedSalesSource} from "@/lib/m238-sales-source-cache";
import {readExchangeState} from "@/lib/exchange-detail-store";
import {dailyAccVendors} from "@/lib/m238-daily-acc-vendors";

const headers={"cache-control":"private, no-store"};
export async function GET(req:NextRequest){
 const date=req.nextUrl.searchParams.get("date")||"";
 const millis=Date.parse(date+"T00:00:00Z");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(millis)||new Date(millis).toISOString().slice(0,10)!==date)
  return NextResponse.json({error:"Tanggal laporan tidak valid."},{status:400,headers});
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return NextResponse.json({error:"Koneksi data vendor belum tersedia."},{status:503,headers});
 try{
  const exchange=readExchangeState({email,key},{report:true});void exchange.catch(()=>{});
  let rows=await loadCurrentDayRows(email,key,date,exchange);
  await exchange;
  if(rows===null){
   const source=await getCachedSalesSource(email,key);
   rows=source.activeDates.includes(date)?source.rawSales:source.dataCopas;
  }
  return NextResponse.json(dailyAccVendors(date,rows),{headers});
 }catch{
  return NextResponse.json({error:"Penjualan per vendor belum bisa dimuat. Coba lagi."},{status:503,headers});
 }
}
