import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {getSheetRanges} from "@/lib/google-sheets";
import {getCachedSalesSource} from "@/lib/m238-sales-source-cache";
import {buildStaffAchievementReport,type AchievementReport,type StaffAchievementMode} from "@/lib/staff-achievement-report";
import {allocatedReportTargets} from "@/lib/staff-report-targets";
import {withDatedTargetRange} from "@/lib/daily-target-plan";
import {buildTargetRecovery} from "@/lib/target-recovery";
const SOURCE="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const cache=new Map<string,{at:number;data:AchievementReport}>();
const valid=(v:string)=>/^202[56]-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export async function GET(req:NextRequest){
 if(!verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401});
 const from=req.nextUrl.searchParams.get("from")||"",to=req.nextUrl.searchParams.get("to")||"",mode=req.nextUrl.searchParams.get("mode")||"daily",today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date());
 const count=(Date.parse(to)-Date.parse(from))/86400000+1;
 if(!valid(from)||!valid(to)||from>to||to>today||!["day","daily","weekly"].includes(mode)||(mode==="day"&&from!==to)||(mode==="weekly"&&count>7)||(mode==="daily"&&(count>31||from!==`${to.slice(0,7)}-01`)))return NextResponse.json({error:"Harian memakai satu tanggal; MTD tanggal 1 sampai tanggal pilihan; mingguan maksimal 7 hari, sampai hari ini."},{status:400});
 const cacheKey=`${mode}:${from}:${to}`,hit=cache.get(cacheKey);if(hit&&Date.now()-hit.at<30000)return NextResponse.json(hit.data,{headers:{"cache-control":"no-store"}});
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;if(!email||!key)return NextResponse.json({error:"Koneksi data belum tersedia."},{status:503});
 try{
  const dates=Array.from({length:count},(_,i)=>new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10));
  const [[config,dated=[]],[weekly,snapshots],source]=await Promise.all([getSheetRanges(SOURCE,withDatedTargetRange(["Config!A1:AG120"],to),email,key),getSheetRanges("1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk",["'Schedule weekly'!A1:J3000","'Dashboard Schedule Snapshot'!A2:G5000"],email,key),getCachedSalesSource(email,key)]);
  const recovery=to.slice(0,7)===today.slice(0,7)?buildTargetRecovery(config,source.dataCopas,today):undefined;
  const adjustedDay=mode==="day"&&to===today&&recovery?.status==="READY"?recovery.days.find(day=>day.date===to):undefined;
  const {roster,days,warnings}=allocatedReportTargets(config,weekly,snapshots,dates,adjustedDay?new Map([[to,adjustedDay.target]]):undefined,dated);
  const useLive=mode==="day"&&to===today&&source.activeDates.includes(to)&&source.rawSales?.some(row=>row.date===to&&row.store==="M238");
  const sales=(useLive?source.rawSales:source.dataCopas).filter(row=>row.date>=from&&row.date<=to);
  if(!useLive){const compiledDates=new Set(sales.map(row=>row.date));for(const date of dates)if(source.activeDates.includes(date)&&!compiledDates.has(date))warnings.push(`${date}: Data live belum tersedia di Data Copas; belum disertakan dalam penjualan report.`)}
  const data:AchievementReport={from,to,mode:mode as StaffAchievementMode,...buildStaffAchievementReport(roster,days,mode as StaffAchievementMode,sales),warnings,source:mode==="day"?`Penjualan: ${useLive?"data live":"Data Copas bersih setelah cutoff"} tanggal ${to} · Target: ${adjustedDay?"rencana harian dengan penyesuaian pengejaran":"rencana harian dari target bulanan Config"}, dibagi sesuai bobot dan schedule staff tanggal tersebut.`:"Penjualan: Data Copas bersih setelah cutoff · Target: rencana harian dari target bulanan Config, dibagi sesuai bobot dan schedule staff.",generatedAt:new Date().toISOString()};
  if(to.slice(0,7)===today.slice(0,7)){
   data.recovery=recovery!;
   const next=data.recovery.days[0];
   if(data.recovery.status==="READY"&&next){
    const base=allocatedReportTargets(config,weekly,snapshots,[next.date],undefined,dated),revised=allocatedReportTargets(config,weekly,snapshots,[next.date],new Map([[next.date,next.target]]),dated);
    const revisedById=new Map(revised.days[0].staff.map(p=>[p.id,p]));
    data.recoveryStaff=base.days[0].staff.map(p=>({id:p.id,name:p.name,base:{amount:p.targets!.amount||0,device:p.targets!.device||0,accessories:p.targets!.accessories||0,vas:p.targets!.vas||0},target:{amount:revisedById.get(p.id)?.targets?.amount||0,device:revisedById.get(p.id)?.targets?.device||0,accessories:revisedById.get(p.id)?.targets?.accessories||0,vas:revisedById.get(p.id)?.targets?.vas||0}}));
    data.warnings.push(...revised.warnings);
   }
  }
  cache.set(cacheKey,{at:Date.now(),data});if(cache.size>30)cache.delete(cache.keys().next().value!);
  return NextResponse.json(data,{headers:{"cache-control":"no-store"}});
 }catch(e){console.warn("staff-achievement-report",e instanceof Error?e.message:"Report gagal");return NextResponse.json({error:e instanceof Error?e.message:"Report belum dapat dimuat."},{status:503})}
}
