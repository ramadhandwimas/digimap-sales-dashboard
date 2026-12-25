import {promoStockKey,type SohRow} from "./promo-board-catalog";
import {isStockTracked,type QueueProduct,type QueueOrder} from "./transaction-queue";
export function applyQueueStock(products:QueueProduct[],rows:SohRow[],orders:QueueOrder[]=[]){
 const stock=new Map<string,number|null>(),reserved=new Map<string,number>();
 for(const row of rows){
  const key=promoStockKey(row.article);
  if(!key||!Number.isSafeInteger(row.qty)||row.qty<0)continue;
  if(stock.has(key)&&stock.get(key)!==row.qty)stock.set(key,null);
  else stock.set(key,row.qty);
 }
 for(const order of orders)if(order.status==="waiting"||order.status==="checking")for(const line of order.lines){
  if(!isStockTracked(line.product))continue;
  const key=promoStockKey(line.product.sku);reserved.set(key,(reserved.get(key)||0)+line.qty);
 }
 return products.map(p=>{
  if(!isStockTracked(p))return p;
  const key=promoStockKey(p.sku),soh=stock.get(key)??null;
  return {...p,soh,availableStock:soh===null?null:Math.max(0,soh-(reserved.get(key)||0))};
 });
}
