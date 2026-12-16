import { NextRequest,NextResponse } from "next/server";
import { SESSION_COOKIE,verifySessionToken } from "@/lib/auth-session";
import { readMonitorFeed,type MonitorSnapshot } from "@/lib/lob-champion-monitor";

export const dynamic="force-dynamic";
export const maxDuration=60;
const source="https://script.google.com/macros/s/AKfycbwv318f55COOSf80lx0SVvT8kFYGIhsdc8AS7OdSbLNAXglHf3WxaQA3K5sArGHeq2H/exec";
const noStore={"Cache-Control":"private, no-store"};
let cache:MonitorSnapshot|undefined;
async function getSnapshot(){
 if(cache&&Date.now()-Date.parse(cache.checkedAt)<75_000)return cache;
 // Wait for this request's own fetch on Workers, not I/O bound to a different request.
 const response=await fetch(source+"?action=getDataTransaksi&t="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(40_000)});
 const snapshot=await readMonitorFeed(response);
 if(!cache||snapshot.checkedAt>=cache.checkedAt)cache=snapshot;
 return snapshot;
}
export async function GET(request:NextRequest){
 if(!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401,headers:noStore});
 try{return NextResponse.json(await getSnapshot(),{headers:noStore})}
 catch(error){ console.warn("lob-champion-monitor",error instanceof Error?error.name:"UnknownError");return NextResponse.json({error:"Status dari Monitoring belum bisa diverifikasi. Coba perbarui; ini bukan berarti belum submit."},{status:503,headers:noStore})}
}
