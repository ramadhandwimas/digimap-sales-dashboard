import {barcodeKey,buildAccessoryBarcodeLookup} from "./accessory-barcode-match";
import type {QueueProduct} from "./transaction-queue";
export function createQueueLookup(products:QueueProduct[],aliases:Record<string,string>={}){
 const rows=products.map(p=>({supplier:"",brand:p.brand,sapArticle:p.sku,articleMapemall:p.mapArticle||"",sapDescription:p.name,category:p.category,referenceSrp:p.price??0,currentSrpCash:p.price??0,repricingCash:0,activePrice:p.price??0,brZout:"",remarks:"",barcodes:p.barcodes,queueProduct:p}));
 const lookup=buildAccessoryBarcodeLookup(rows,aliases);
 return (code:string)=>{
  const key=barcodeKey(code);
  const result=lookup(key);
  return {product:result.product?.queueProduct,suggestions:result.suggestions?.map(s=>s.product.queueProduct)??[],ambiguous:result.ambiguous};
 };
}
