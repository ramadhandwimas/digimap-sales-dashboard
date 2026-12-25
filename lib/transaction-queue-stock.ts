import {promoStockKey,type SohRow} from "./promo-board-catalog";
import {isStockTracked,jakartaDay,type QueueProduct,type QueueOrder} from "./transaction-queue";

// SOH supplies a report DAY, not a timestamp proving when a sale was reflected.
// Read the queues from that day forward. Beyond seven days, require a refreshed
// report rather than making promises from old inventory or scanning unlimited history.
export function stockReportDays(updated:string,today=jakartaDay()):string[]{
 const m=updated.match(/^(\d{2})-(\d{2})-(\d{4})$/);
 if(!m)throw Error("Tanggal laporan SOH belum terverifikasi. Perbarui SOH.");
 const start=m[3]+"-"+m[2]+"-"+m[1],first=Date.parse(start+"T00:00:00Z"),last=Date.parse(today+"T00:00:00Z");
 if(!Number.isFinite(first)||new Date(first).toISOString().slice(0,10)!==start||!Number.isFinite(last)||last<first||last-first>6*86400000)
  throw Error("Laporan SOH belum cukup baru. Perbarui SOH.");
 return Array.from({length:1+(last-first)/86400000},(_,i)=>new Date(first+i*86400000).toISOString().slice(0,10));
}
export function applyQueueStock(products:QueueProduct[],rows:SohRow[],orders:QueueOrder[]=[],updated?:string){
 const stock=new Map<string,number|null>(),reserved=new Map<string,number>(),pending=new Map<string,number>();
 const reportDay=updated?.match(/^(\d{2})-(\d{2})-(\d{4})$/)?.slice(1).reverse().join("-");
 for(const row of rows){
  const key=promoStockKey(row.article);
  if(!key||!Number.isSafeInteger(row.qty)||row.qty<0)continue;
  if(stock.has(key)&&stock.get(key)!==row.qty)stock.set(key,null);
  else stock.set(key,row.qty);
 }
 for(const order of orders){
  const active=order.status==="waiting"||order.status==="checking";
  // Until a later dated report proves a fresh snapshot, don't reoffer a unit
  // that the cashier just marked complete. Within the same report day this is
  // intentionally conservative; the UI shows raw SOH and pending POS check.
  const unresolved=order.status==="completed"&&(!reportDay||!order.updatedAt||!Number.isFinite(Date.parse(order.updatedAt))||jakartaDay(new Date(order.updatedAt))>=reportDay);
  if(!active&&!unresolved)continue;
  for(const line of order.lines){
   if(!isStockTracked(line.product))continue;
   const key=promoStockKey(line.product.sku),map=active?reserved:pending;
   map.set(key,(map.get(key)||0)+line.qty);
  }
 }
 return products.map(p=>{
  if(!isStockTracked(p))return p;
  const key=promoStockKey(p.sku),soh=stock.get(key)??null,stockPendingCheck=pending.get(key)||0;
  return {...p,soh,stockPendingCheck,availableStock:soh===null?null:Math.max(0,soh-(reserved.get(key)||0)-stockPendingCheck)};
 });
}
