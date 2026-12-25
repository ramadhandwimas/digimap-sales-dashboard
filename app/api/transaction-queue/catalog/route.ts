import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {queueActor,queueCatalog,queueStorageReady} from "@/lib/transaction-queue-server";
export const runtime="nodejs";
export async function GET(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return NextResponse.json({error:"Sesi login berakhir."},{status:401});
 if(!queueStorageReady(req.nextUrl.hostname))return NextResponse.json({error:"Katalog real hanya tersedia di production."},{status:403});
 try{const actor=await queueActor(session),catalog=await queueCatalog();return NextResponse.json({...catalog,actor},{headers:{"cache-control":"private, no-store"}})}
 catch{return NextResponse.json({error:"Katalog belum tersedia. Coba lagi."},{status:503})}
}
