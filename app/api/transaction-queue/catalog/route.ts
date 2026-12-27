import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {queueActor,queueCatalog,queueStock,queueStore,queueStorageReady,queueCatalogReadReady} from "@/lib/transaction-queue-server";
import {applyQueueStock,stockReportDays} from "@/lib/transaction-queue-stock";
export const runtime="nodejs";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});
export async function GET(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return json({error:"Sesi login berakhir."},401);
 if(!queueCatalogReadReady(req.nextUrl.hostname))return json({error:"Katalog asli hanya tersedia pada dashboard produksi."},403);
 try{
  const actor=await queueActor(session),catalog=await queueCatalog();
  let updated="",ready=false,queueReady=false,products=applyQueueStock(catalog.products,[]);
  // If queue storage cannot be verified, return official prices, never pretend
  // raw SOH is free to reserve. All transaction writes still require queueStore.
  if(queueStorageReady(req.nextUrl.hostname)){
   try{
    const stock=await queueStock(),store=queueStore(req.nextUrl.hostname);
    const days=stockReportDays(stock.updated),queues=await Promise.all(days.map(d=>store.read(d)));
    products=applyQueueStock(catalog.products,stock.rows,queues.flatMap(r=>r.queue.orders),stock.updated);
    updated=stock.updated;ready=true;queueReady=true;
   }catch{/* Keep official prices, but do not allow submitting unverified stock. */}
  }
  return json({...catalog,products,actor,stockUpdated:updated,stockReady:ready,queueReady});
 }catch{return json({error:"Katalog transaksi belum tersedia. Cek harga melalui tab Pricelist."},503)}
}
