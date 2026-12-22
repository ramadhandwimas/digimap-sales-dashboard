import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {getSheetRanges} from "@/lib/google-sheets";
import {withDatedTargetRange,withM238DatedRoster} from "@/lib/daily-target-plan";
import {monthlyTeamTargets} from "@/lib/m238-team-monthly-targets";

const ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"cache-control":"private, no-store"}});
export async function GET(req:NextRequest){
 if(!verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))return json({error:"Sesi login berakhir."},401);
 const period=req.nextUrl.searchParams.get("period")||"";
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(period))return json({error:"Bulan target tidak valid."},400);
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return json({error:"Koneksi target belum tersedia."},503);
 try{
  const [targets=[],roster=[],dated=[]]=await getSheetRanges(ID,withDatedTargetRange(["Config!Q1:U120","Config!H28:L55"],period),email,key);
  return json(monthlyTeamTargets(period,targets,withM238DatedRoster(roster,dated,period,true)));
 }catch{return json({error:"Target bulanan gagal dimuat. Coba lagi."},503)}
}
