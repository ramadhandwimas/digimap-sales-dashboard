import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {getSheetRangesFresh} from "@/lib/google-sheets";
import {parseSfDay,SF_RANGE,validIntradayDate,type SfDay} from "@/lib/m238-sf-intraday-source";
import {readSpwIntraday} from "@/lib/m238-intraday-spw";
import type {IntradayRead} from "@/lib/m238-intraday-join";
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"cache-control":"private, no-store"}});
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(request:NextRequest){
 if(!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))return json({error:"Sesi login berakhir."},401);
 const date=request.nextUrl.searchParams.get("date")??"";
 if(!validIntradayDate(date))return json({error:"Tanggal intraday tidak valid."},400);
 if(isLoginDesignPreview())return json({mode:"preview",date,sf:null,spw:null,warning:"Preview menggunakan contoh terpisah; sumber SF/SPW asli tidak dibaca."} satisfies IntradayRead);
 if(process.env.VERCEL_ENV!=="production"||process.env.CONTEXT||request.nextUrl.hostname!=="m238-dashboard.vercel.app")return json({error:"Sumber intraday hanya tersedia pada dashboard utama."},404);
 const id=process.env.M238_SF_SPREADSHEET_ID,email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 // No fallback to public MASTER DATA M238. This ID must be provisioned privately.
 if(!id||!email||!key||!/^[A-Za-z0-9_-]{20,}$/.test(id)||id==="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk")return json({mode:"live",date,sf:null,spw:null,warning:"Sumber intraday privat belum tersambung."} satisfies IntradayRead);
 const [sfResult,spw]=await Promise.all([getSheetRangesFresh(id,[SF_RANGE],email,key).then(([rows])=>parseSfDay(rows??[],date)).catch(()=>null),readSpwIntraday(date,email,key).catch(()=>null)]);
 const sf:SfDay|null=sfResult;
 return json({mode:"live",date,sf,spw,warning:sf?.warning??(!sf?"Sumber traffic SF belum bisa dibaca.":!spw?"Snapshot SPW aktif belum terverifikasi.":null)} satisfies IntradayRead);
}
