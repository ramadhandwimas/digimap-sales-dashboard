import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {queueActor,queueCatalog,queueStock,queueStore} from "@/lib/transaction-queue-server";
import {jakartaDay,maskMember,validateDraft,transition,assertStockQty,isStockTracked,type QueueActor,type QueueOrder,type QueueLine,type QueueStatus} from "@/lib/transaction-queue";
import {promoStockKey} from "@/lib/promo-board-catalog";
import {applyQueueStock,stockReportDays} from "@/lib/transaction-queue-stock";
import {queueSummary} from "@/lib/m238-home-operations";
import {validateQoalaAttachment} from "@/lib/transaction-queue-recommendations";
export const runtime="nodejs";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});
function visible(order:QueueOrder,actor:QueueActor){
 if(order.createdBy===actor.id||order.cashierId===actor.id)return order;
 return {...order,member:order.member.startsWith("••••")?order.member:maskMember(order.member)};
}
export async function GET(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);if(!session)return json({error:"Sesi login berakhir."},401);
 const summary=req.nextUrl.searchParams?.get("summary")==="1";
 let phase="storage";
 try{
  const store=queueStore(req.nextUrl.hostname),day=jakartaDay();
  // The dashboard login already validates M238 membership. All team members
  // may see an anonymous total badge, but no order identifier or member data.
  if(summary){
   phase="aggregate-read";const {queue}=await store.read(day);
   const aggregate=queueSummary(queue.orders,day,new Date().toISOString(),"store");
   return json({...aggregate,oldest:null});
  }
  phase="roster";const actor=await queueActor(session);
  phase="queue-read";const {queue}=await store.read(day);
  const orders=queue.orders.filter(o=>actor.cashier||o.createdBy===actor.id);
  return json({orders:orders.map(o=>visible(o,actor)),actor});
 }catch(e){
  const code=e instanceof Error?e.message.match(/\b(400|401|403|404|429|500|502|503|504)\b/)?.[1]:undefined;
  console.warn("M238_QUEUE_READ_UNAVAILABLE",{phase,code:code||null,summary});
  return json({error:"Antrean belum tersedia. Coba lagi."},503)
 }
}
export async function POST(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);if(!session)return json({error:"Sesi login berakhir."},401);
 if(req.headers.get("origin")!==req.nextUrl.origin)return json({error:"Permintaan tidak diizinkan."},403);
 if(Number(req.headers.get("content-length"))>50000)return json({error:"Permintaan terlalu besar."},413);
 try{
  const store=queueStore(req.nextUrl.hostname),actor=await queueActor(session),body=await req.json(),day=jakartaDay(),now=new Date().toISOString();
  if(body.action==="create"){
   if(typeof body.id!=="string"||!/^[A-Za-z0-9-]{16,80}$/.test(body.id)||!Array.isArray(body.lines)||body.lines.length>100)return json({error:"Keranjang tidak valid."},400);
   const prior=(await store.read(day)).queue.orders.find(o=>o.id===body.id);
   if(prior){if(prior.createdBy!==actor.id)throw Error("ID antrean telah digunakan.");return json({order:visible(prior,actor)})}
   const {products,staff}=await queueCatalog(),selected=staff.find(s=>s.id===String(body.salesCode??"")&&s.name===body.salesName);
   if(!selected)return json({error:"Pilih staff M238 dari daftar."},400);
   const byId=new Map(products.map(p=>[p.id,p]));const lines:QueueLine[]=body.lines.map((l:{id:string;qty:number;unitPrice:number})=>{
    const product=byId.get(l.id);if(!product)throw Error("Barang tidak ada di pricelist aktif.");
    if(product.price!==null&&product.price!==l.unitPrice)throw Error("Harga pricelist berubah. Cari ulang barang sebelum membuat antrean.");
    return {product,qty:l.qty,unitPrice:product.price??l.unitPrice,manualPrice:product.price===null};
   });
   validateQoalaAttachment(lines);
   const draft=validateDraft({salesName:selected.name,salesCode:selected.id,member:String(body.member??""),lines});
   const tracked=lines.some(l=>isStockTracked(l.product));
   const stock=tracked?await queueStock():{rows:[],updated:""};
   const history=tracked?(await Promise.all(stockReportDays(stock.updated,day).filter(d=>d!==day).map(d=>store.read(d)))).flatMap(r=>r.queue.orders):[];
   const order=await store.update(day,q=>{
    const existing=q.orders.find(o=>o.id===body.id);if(existing){if(existing.createdBy!==actor.id)throw Error("ID antrean telah digunakan.");return existing}
    const available=applyQueueStock(lines.map(l=>l.product),stock.rows,[...history,...q.orders],stock.updated);
    const quantities=new Map<string,number>();
    for(const l of lines)if(isStockTracked(l.product)){const sku=promoStockKey(l.product.sku);quantities.set(sku,(quantities.get(sku)||0)+l.qty)}
    const checkedLines=lines.map((l,i)=>{assertStockQty(available[i],quantities.get(promoStockKey(l.product.sku))??l.qty);return {...l,product:available[i]}});
    if(q.orders.length>=500)throw Error("Antrean harian mencapai batas.");
    const o:QueueOrder={id:body.id,number:"A-"+String(q.next++).padStart(3,"0"),createdAt:now,updatedAt:now,createdBy:actor.id,status:"waiting",revision:1,...draft,lines:checkedLines};q.orders.push(o);return o
   });
   return json({order:visible(order,actor)});
  }
  if(body.action==="status"){
   if(!["waiting","checking","completed","cancelled"].includes(body.status))return json({error:"Status tidak valid."},400);
   const order=await store.update(day,q=>{const index=q.orders.findIndex(o=>o.id===body.id);if(index<0)throw Error("Antrean tidak ditemukan.");const prior=q.orders[index];if(body.status==="completed"&&(!Array.isArray(body.checked)||new Set(body.checked).size!==prior.lines.length||prior.lines.some(l=>!body.checked.includes(l.product.id))))throw Error("Centang semua barang sebelum menyelesaikan.");const o=transition(prior,actor,body.status as QueueStatus,body.revision,now);q.orders[index]=o;return o});
   return json({order:visible(order,actor)});
  }
  return json({error:"Aksi tidak valid."},400);
 }catch(e){return json({error:e instanceof Error?e.message:"Antrean gagal diproses."},409)}
}
