import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {queueActor,queueCatalog,queueStock,queueStore} from "@/lib/transaction-queue-server";
import {applyQueueStock} from "@/lib/transaction-queue-stock";
import {jakartaDay} from "@/lib/transaction-queue";
export const runtime="nodejs";
export async function GET(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return NextResponse.json({error:"Sesi login berakhir."},{status:401});
 if(req.nextUrl.hostname!=="m238.netlify.app"||process.env.M238_NETLIFY_RELEASE_READY!=="1"||(process.env.CONTEXT&&process.env.CONTEXT!=="production"))return NextResponse.json({error:"Katalog real hanya tersedia di production."},{status:403});
 try{const actor=await queueActor(session),catalog=await queueCatalog();
 const [stock,queue]=await Promise.allSettled([queueStock(),queueStore(req.nextUrl.hostname).read(jakartaDay())]);
 const ready=stock.status==="fulfilled"&&queue.status==="fulfilled";
 const products=applyQueueStock(catalog.products,ready?stock.value.rows:[],ready?queue.value.queue.orders:[]);
 return NextResponse.json({...catalog,products,actor,stockUpdated:ready?stock.value.updated:"",stockReady:ready},{headers:{"cache-control":"private, no-store"}})}
 catch{return NextResponse.json({error:"Katalog belum tersedia. Coba lagi."},{status:503})}
}
