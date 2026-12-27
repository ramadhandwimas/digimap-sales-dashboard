import { NextRequest,NextResponse } from 'next/server';
import { getSheetRanges } from '@/lib/google-sheets';
import { dailyTrafficMap,dateValid,fiscalTrafficPeriods,weeklyTrafficInsights,parseSfStaffCoverage,SF_STAFF_RANGE } from '@/lib/m238-weekly-traffic';
import { parseSfDay,SF_RANGE } from '@/lib/m238-sf-intraday-source';
import { isLoginDesignPreview } from '@/lib/m238-login-preview';
import { SESSION_COOKIE,verifySessionToken } from '@/lib/auth-session';
const MASTER='1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk';
const opts={headers:{'cache-control':'private, no-store'}};
export async function GET(req:NextRequest){
 if(isLoginDesignPreview())return NextResponse.json({error:'Preview memakai data ilustrasi lokal.'},{...opts,status:403});
 if(!verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:'Sesi login berakhir.'},{...opts,status:401});
 if(process.env.VERCEL_ENV!=='production'||process.env.CONTEXT||req.nextUrl.hostname!=='m238-dashboard.vercel.app')return NextResponse.json({error:'Sumber traffic hanya tersedia pada dashboard utama.'},{...opts,status:404});
 const date=req.nextUrl.searchParams.get('date')||'',today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(!dateValid(date)||date>today)return NextResponse.json({error:'Tanggal periode tidak valid.'},{...opts,status:400});
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY,configuredSfId=process.env.M238_SF_SPREADSHEET_ID?.trim(),sfId=configuredSfId&&/^[A-Za-z0-9_-]{20,}$/.test(configuredSfId)&&configuredSfId!==MASTER?configuredSfId:undefined;
 if(!email||!key)return NextResponse.json({error:'Sumber traffic belum tersedia.'},{...opts,status:503});
 const read=(id:string,ranges:string[])=>getSheetRanges(id,ranges,email,key,false,true);
 const [master,sf]=await Promise.allSettled([read(MASTER,["'Traffic'!A2:B1000","'Schedule weekly'!A1:Q600"]),sfId?read(sfId,[SF_RANGE,SF_STAFF_RANGE]):Promise.resolve([])]);
 if(master.status!=='fulfilled')return NextResponse.json({error:'Traffic harian gagal dibaca. Coba lagi.'},{...opts,status:503});
 const [daily=[],schedule=[]]=master.value, [traffic=[],staff=[]]=sf.status==='fulfilled'?sf.value:[];
 const days=fiscalTrafficPeriods(date,today).days.map(d=>parseSfDay(traffic,d));
 return NextResponse.json({insights:weeklyTrafficInsights(dailyTrafficMap(daily),days,schedule,date,today,parseSfStaffCoverage(staff)),source:{daily:'MASTER DATA M238 • Traffic',sf:sf.status==='fulfilled'&&!!sfId?'StoreForce Statistics':'Belum terhubung',schedule:schedule.length?'Schedule weekly':'Belum tersedia'}},opts);
}
