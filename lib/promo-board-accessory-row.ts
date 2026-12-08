import type {AccessoryPriceProduct} from "./promo-board-accessory";

const text=(value:unknown)=>String(value??"").trim();
const amount=(value:unknown)=>{const n=Number(value);return Number.isFinite(n)&&n>0?n:0};
export function readAccessoryBarcodes(value:unknown){
 const raw=text(value);
 if(typeof value==="number"&&!Number.isSafeInteger(value))return [];
 return raw.split(/[,;|/\n]+/).flatMap(part=>{
  const barcode=part.trim().replace(/[ \t\u00a0]/g,"");
  if(/^\d{11}$/.test(barcode)&&typeof value==="number")return ["0"+barcode];
  return /^(?:\d{8}|\d{12,14})$/.test(barcode)?[barcode]:[];
 });
}
export function rowAccessoryProduct(row:unknown[]):AccessoryPriceProduct{
 const product={supplier:text(row[1]),brand:text(row[2]),sapArticle:text(row[3]),articleMapemall:text(row[4]),sapDescription:text(row[5]),category:text(row[6]),referenceSrp:amount(row[7]),currentSrpCash:amount(row[8]),repricingCash:amount(row[9]),activePrice:amount(row[10]),brZout:text(row[11]),remarks:text(row[12])};
 const barcodes=text(row[13]).split(/\s+/).flatMap(readAccessoryBarcodes);
 return barcodes.length?{...product,barcodes}:product;
}
