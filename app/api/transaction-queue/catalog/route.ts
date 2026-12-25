import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {queueActor,queueCatalog,queueStock,queueStore,queueStorageReady} from "@/lib/transaction-queue-server";
import {applyQueueStock,stockReportDays} from "@/lib/transaction-queue-stock";
export const runtime="nodejs";
export async function GET(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return NextResponse.json({error:"Sesi login berakhir."},{status:401});
 if(!queueStorageReady(req.nextUrl.hostname))return NextResponse.json({error:"Katalog real hanya tersedia di production."},{status:403});
 try{const actor=await queueActor(session),catalog=await queueCatalog();
 let updated="",ready=false,products=applyQueueStock(catalog.products,[]);
 try{
  const stock=await queueStock(),store=queueStore(req.nextUrl.hostname);
  const days=stockReportDays(stock.updated),queues=await Promise.all(days.map(d=>store.read(d)));
  products=applyQueueStock(catalog.products,stock.rows,queues.flatMap(r=>r.queue.orders),stock.updated);
  updated=stock.updated;ready=true;
 }catch{/* fail closed: non-stock accessories/VAS remain available */}
 return NextResponse.json({...catalog,products,actor,stockUpdated:updated,stockReady:ready},{headers:{"cache-control":"private, no-store"}})}
 catch{return NextResponse.json({error:"Katalog belum tersedia. Coba lagi."},{status:503})}
}
