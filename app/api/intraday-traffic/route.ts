import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {getSheetRangesFresh} from "@/lib/google-sheets";
import {parseSfDay,SF_RANGE,parseSfDailyTotal,SF_DAILY_RANGE,validIntradayDate} from "@/lib/m238-sf-intraday-source";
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
 // SF provisioning is independent of the SPW evidence. Neither source substitutes for the other.
 if(!email||!key)return json({mode:"live",date,sf:null,spw:null,warning:"Koneksi sumber data belum tersedia."} satisfies IntradayRead);
 const sfConfigured=!!id&&/^[A-Za-z0-9_-]{20,}$/.test(id)&&id!=="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
 const [sf,spw,sfDaily]=await Promise.all([sfConfigured?getSheetRangesFresh(id!,[SF_RANGE],email,key).then(([rows])=>parseSfDay(rows??[],date)).catch(()=>null):Promise.resolve(null),readSpwIntraday(date,email,key).catch(()=>null),sfConfigured?getSheetRangesFresh(id!,[SF_DAILY_RANGE],email,key).then(([rows])=>parseSfDailyTotal(rows??[],date)).catch(()=>null):Promise.resolve(null)]);
 return json({mode:"live",date,sf,spw,sfDaily,warning:!sfConfigured?"Sumber traffic SF privat belum tersambung.":!sfDaily?"Total SF Daily belum tersedia; angka interval yang lengkap ditampilkan sebagai subtotal saja.":sf?.warning??(!sf?"Rincian peak hour SF belum bisa dibaca.":!spw?"Periode SPW aktif belum bisa dikonfirmasi.":null)} satisfies IntradayRead);
}
