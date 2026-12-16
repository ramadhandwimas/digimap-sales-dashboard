import { NextRequest, NextResponse } from "next/server";
import {buildWeeklyReport,loadWeeklyReportSource} from "@/lib/weekly-report-source";

export async function GET(request:NextRequest){
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return NextResponse.json({error:"Google Sheets belum dikonfigurasi"},{status:503});
 return NextResponse.json(buildWeeklyReport(request.nextUrl.searchParams,await loadWeeklyReportSource(email,key)),{headers:{"Cache-Control":"no-store"}});
}
