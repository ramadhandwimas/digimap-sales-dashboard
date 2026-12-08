import type {AccessoryParseResult,AccessoryPriceProduct} from "./promo-board-accessory";
import {rowAccessoryProduct} from "./promo-board-accessory-row";
import {promoJson} from "./promo-board-client";

export type AccessoryMeta=Pick<AccessoryParseResult,"fileName"|"priceListDate"|"totalSku"|"totalRows"|"totalBrand"|"totalCategory"|"warnings">&{id:string;uploadedAt:string};
const root="/api/promo-board-accessories";
export const accessoryManifest=()=>promoJson<{active:AccessoryMeta|null;history:AccessoryMeta[]}>(root+"?view=manifest");
export async function accessorySnapshot(meta:AccessoryMeta,which:"active"|"previous"="active"){
 const payload=await promoJson<{valueRanges?:{values?:unknown[][]}[]}>(`${root}?view=rows&which=${which}&id=${encodeURIComponent(meta.id)}`);
 const products:AccessoryPriceProduct[]=[],seen=new Set<string>();
 for(const block of payload.valueRanges??[])for(const row of block.values??[]){
  if(row[0]!==meta.id)throw new Error("Isi pricelist berubah saat dimuat. Coba lagi.");
  const product=rowAccessoryProduct(row);
  if(!product.sapArticle||seen.has(product.sapArticle))throw new Error("Artikel pricelist tidak lengkap atau ganda.");
  seen.add(product.sapArticle);products.push(product);
 }
 if(!products.length||products.length!==meta.totalSku)throw new Error("Isi pricelist belum lengkap. Coba lagi.");
 return {...meta,products,sheetName:"ACCESSORIES",issues:[],blockingErrors:0};
}
