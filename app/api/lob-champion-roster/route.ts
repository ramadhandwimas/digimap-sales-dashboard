import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {getSheetRanges} from "@/lib/google-sheets";
import {validMonitorDate} from "@/lib/lob-champion-monitor";
import {getMonitorRoster} from "@/lib/lob-monitor-roster";

export const dynamic="force-dynamic";
const master="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
const headers={"Cache-Control":"private, no-store"};
type Grid=unknown[][];
let saved:{rows:Grid;at:number}|undefined,pending:Promise<Grid>|undefined;
function fetchRosterGrid(email:string,key:string){
 if(saved&&Date.now()-saved.at<60_000)return Promise.resolve(saved.rows);
 if(!pending)pending=getSheetRanges(master,["'Schedule weekly'!A1:J600"],email,key)
  .then(([rows])=>{if(!rows?.length)throw Error("Schedule unavailable");saved={rows,at:Date.now()};return rows})
  .finally(()=>{pending=undefined});
 return pending;
}
export async function GET(request:NextRequest){
 if(!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401,headers});
 const date=request.nextUrl.searchParams.get("date"),now=new Date(),today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(now);
 if(!validMonitorDate(date)||date>today||Date.parse(today)-Date.parse(date)>366*86400000)return NextResponse.json({error:"Tanggal jadwal tidak tersedia."},{status:400,headers});
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return NextResponse.json({error:"Jadwal belum terverifikasi."},{status:503,headers});
 try{return NextResponse.json(getMonitorRoster(date,await fetchRosterGrid(email,key)),{headers})}
 catch{return NextResponse.json({error:"Jadwal belum terverifikasi."},{status:503,headers})}
}
