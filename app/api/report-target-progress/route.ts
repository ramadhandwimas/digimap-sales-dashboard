import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {getSheetRanges} from "@/lib/google-sheets";
import {readExchangeState} from "@/lib/exchange-detail-store";
import {loadTargetBookedRows,loadCurrentDayRows} from "@/lib/m238-daily-recovery-source";
import {withDatedTargetRange,withM238DatedRoster} from "@/lib/daily-target-plan";
import {buildTargetProgress,targetWindow} from "@/lib/m238-target-progress";

const ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});
export async function GET(req:NextRequest){
 if(!verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))return json({error:"Sesi login berakhir."},401);
 const q=req.nextUrl.searchParams,period=q.get("period")||"",mode=q.get("mode"),week=q.get("week")||"";
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(period)||(mode!=="weekly"&&mode!=="monthly"))return json({error:"Periode report tidak valid."},400);
 const range=targetWindow(period,mode,week);
 if(!range)return json({error:"Week tidak termasuk dalam bulan pilihan."},400);
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return json({error:"Koneksi Google Sheets belum tersedia."},503);
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date()),end=range.to<today?range.to:today;
 try{
  const exchange=range.from<=end?readExchangeState({email,key}):null;
  const [[config=[],roster=[],dated=[]],booked]=await Promise.all([
   getSheetRanges(ID,withDatedTargetRange(["Config!A1:Z120","Config!H28:L55"],period),email,key),
   exchange?loadTargetBookedRows(email,key,range.from,end,exchange):Promise.resolve([]),
   exchange
  ]);
  const live=exchange&&range.from<=today&&range.to>=today&&!booked.some(r=>r.date===today)
   ?await loadCurrentDayRows(email,key,today,exchange,true).catch(()=>null):null;
  return json(buildTargetProgress(period,mode,range,today,config,withM238DatedRoster(roster,dated,period,true),booked,live??[]));
 }catch{return json({error:"Data target dan penjualan belum berhasil dibaca. Coba lagi."},503)}
}
