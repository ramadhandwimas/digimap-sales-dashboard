import { NextRequest, NextResponse } from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {buildWeeklyReport,loadWeeklyReportSource} from "@/lib/weekly-report-source";

export async function GET(request:NextRequest){
 const includeStaff=request.nextUrl.searchParams.get("staffPerformance")==="1";
 if(includeStaff&&!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)?.isSpv){
  return NextResponse.json({error:"Performa per staff hanya untuk SPV."},{status:403,headers:{"Cache-Control":"no-store"}});
 }
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return NextResponse.json({error:"Google Sheets belum dikonfigurasi"},{status:503});
 try{return NextResponse.json(buildWeeklyReport(request.nextUrl.searchParams,await loadWeeklyReportSource(email,key),includeStaff),{headers:{"Cache-Control":"no-store"}})}catch(e){const error=e instanceof Error?e.message:"Weekly Report gagal dibaca";return NextResponse.json({error},{status:/429|sedang sibuk/i.test(error)?503:500,headers:{"Cache-Control":"no-store"}})}
}
