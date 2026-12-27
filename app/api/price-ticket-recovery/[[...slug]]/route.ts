import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {recoveryResponse} from "@/lib/price-ticket-recovery";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request:NextRequest,{params}:{params:Promise<{slug?:string[]}>}){
 if(!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401});
 return recoveryResponse((await params).slug??[],request.nextUrl.searchParams,{preview:isLoginDesignPreview(),hostname:request.nextUrl.hostname});
}
