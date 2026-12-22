import type {AccessoryParseResult,AccessoryPriceProduct} from "./promo-board-accessory";
import {rowAccessoryProduct} from "./promo-board-accessory-row";
import {peekPromo,promoJson} from "./promo-board-client";

export type AccessoryMeta=Pick<AccessoryParseResult,"fileName"|"priceListDate"|"totalSku"|"totalRows"|"totalBrand"|"totalCategory"|"warnings">&{id:string;uploadedAt:string};
const root="/api/promo-board-accessories";
export const accessoryManifest=()=>promoJson<{active:AccessoryMeta|null;history:AccessoryMeta[]}>(root+"?view=manifest");
type SheetBody={valueRanges?:{values?:unknown[][]}[]};
type ActiveAccessory=AccessoryParseResult&{id:string;uploadedAt:string};
const ACTIVE=root+"?view=catalog";
export const peekActiveAccessory=()=>peekPromo<ActiveAccessory|null>(ACTIVE);
export function activeAccessory(){
 return promoJson<ActiveAccessory|null>(ACTIVE,data=>{
  const x=data as {active?:AccessoryMeta|null;sheet?:SheetBody};
  if(x.active===null)return null;
  if(!x.active||!x.sheet)throw new Error("Respons Pricelist Accessories belum lengkap.");
  return unpackAccessory(x.active,x.sheet);
 });
}
export async function accessorySnapshot(meta:AccessoryMeta,which:"active"|"previous"="active"){
 const payload=await promoJson<SheetBody>(`${root}?view=rows&which=${which}&id=${encodeURIComponent(meta.id)}`);
 return unpackAccessory(meta,payload);
}
function unpackAccessory(meta:AccessoryMeta,payload:SheetBody):ActiveAccessory{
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
