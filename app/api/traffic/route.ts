import {NextRequest,NextResponse} from "next/server";
import {getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {SF_DAILY_RANGE,validIntradayDate} from "@/lib/m238-sf-intraday-source";
import {dailyTotalsForRange} from "@/lib/m238-summary-traffic";
import {masterTrafficMap} from "@/lib/m238-traffic-coverage";

const MASTER_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
const headers={"cache-control":"private, no-store"};
export async function GET(req:NextRequest){
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 const from=req.nextUrl.searchParams.get("from")||"0000-00-00",to=req.nextUrl.searchParams.get("to")||"9999-12-31";
 if(!email||!key)return NextResponse.json({from,to,total:0,daily:[],available:false,degraded:true,error:"Google Sheets belum dikonfigurasi"},{status:200,headers});
 const authenticatedProduction=process.env.VERCEL_ENV==="production"&&!process.env.CONTEXT&&req.nextUrl.hostname==="m238-dashboard.vercel.app";
 if(authenticatedProduction&&!verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401,headers});
 const sfId=process.env.M238_SF_SPREADSHEET_ID,validRange=validIntradayDate(from)&&validIntradayDate(to)&&from<=to;
 const sfConfigured=authenticatedProduction&&validRange&&!!sfId&&sfId!==MASTER_ID&&/^[A-Za-z0-9_-]{20,}$/.test(sfId);
 let warning="";
 const [master,sf]=await Promise.all([
  getSheetRanges(MASTER_ID,["'Traffic'!A2:B"],email,key,false,true).then(([rows])=>rows??[]).catch(()=>null),
  sfConfigured?getSheetRangesFresh(sfId!,[SF_DAILY_RANGE],email,key).then(([rows])=>dailyTotalsForRange(rows??[],from,to)).catch(()=>null):Promise.resolve(new Map()),
 ]);
 if(master===null)warning="Traffic master belum dapat diperbarui.";
 if(sf===null)warning+=(warning?" ":"")+"Traffic SF belum dapat diperbarui.";
 const map=masterTrafficMap(master??[]);
 for(const [date,record] of sf??[])map.set(date,record.traffic);
 const daily=[...map.entries()].filter(([date])=>date>=from&&date<=to).sort(([a],[b])=>a.localeCompare(b)).map(([date,traffic])=>({date,traffic}));
 const total=daily.reduce((sum,row)=>sum+row.traffic,0);
 return NextResponse.json({from,to,total,daily,available:daily.length>0,degraded:master===null&&daily.length===0,warning:warning||undefined},{headers});
}
