import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {masterManagementPost} from "@/lib/price-ticket-master-management";
import {fixedResponse,saveFixedCorrection} from "@/lib/price-ticket-fixed";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const deny=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"cache-control":"private, no-store"}});
export async function GET(request:NextRequest,{params}:{params:Promise<{slug?:string[]}>}){
 const actor=verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);if(!actor)return deny("Sesi login berakhir.",401);
 return fixedResponse((await params).slug??[],request.nextUrl.searchParams,{preview:isLoginDesignPreview(),hostname:request.nextUrl.hostname,actor});
}
export async function POST(request:NextRequest,{params}:{params:Promise<{slug?:string[]}>}){
 const actor=verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);if(!actor?.isSpv)return deny("Koreksi tersimpan hanya untuk SPV.",403);
 const origin=request.headers.get("origin");if(origin!==request.nextUrl.origin)return deny("Asal permintaan tidak valid.",403);
 if(isLoginDesignPreview())return deny("Preview tidak dapat menyimpan koreksi.",403);
 const parts=(await params).slug??[];if(parts[0]==="masters"&&parts.length===1){try{return masterManagementPost(await request.formData(),{preview:false,hostname:request.nextUrl.hostname,actor})}catch{return deny("File tidak valid.",400)}}
 if(parts.length!==2||parts[1]!=="override")return deny("Tidak tersedia.",404);
 let input:unknown;try{input=await request.json()}catch{return deny("Koreksi tidak valid.",400)}
 return saveFixedCorrection(parts[0],input,{preview:false,hostname:request.nextUrl.hostname,actor});
}
