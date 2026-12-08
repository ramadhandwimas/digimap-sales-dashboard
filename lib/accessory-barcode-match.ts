import type {AccessoryPriceProduct} from "./promo-board-accessory";

export const barcodeKey=(value:unknown)=>String(value??"").trim().toUpperCase().replace(/[\s\u200b-\u200d\ufeff]/g,"");
const articleKey=(value:unknown)=>barcodeKey(value).replace(/^TOR(?=[A-Z0-9])/,"T0R");
export const isRetailBarcode=(value:string)=>/^(?:\d{8}|\d{12,14})$/.test(value);
export const retailBarcodeKey=(value:string)=>value.length===8?value:value.replace(/^0+(?=\d)/,"");

const confirmedAliases:Readonly<Record<string,string>>={
 "8998075699040":"T0RX00RP137E000002",
 "8998075699262":"T0RX00RP135A000070",
 "8992765524148":"T0RRIPH1863PBK1",
 "050036398282":"JBL50036398282",
 "840171753325":"KTSKS057336",
 "1200130008214":"JBL50036398282",
 "JBLXTREME4BLKAS":"JBL50036398282",
};

export function expandUpce(code:string){
 if(!/^[01]\d{7}$/.test(code))return code;
 const [n,a,b,c,d,e,f,check]=code;
 return f<="2"?n+a+b+f+"0000"+c+d+e+check:
  f==="3"?n+a+b+c+"00000"+d+e+check:
  f==="4"?n+a+b+c+d+"00000"+e+check:n+a+b+c+d+e+"0000"+f+check;
}

export function buildAccessoryBarcodeLookup<T extends AccessoryPriceProduct>(products:readonly T[],aliases:Readonly<Record<string,string>>={}){
 const sap=new Map<string,Set<T>>(),mapemall=new Map<string,Set<T>>(),retail=new Map<string,Set<T>>();
 const aliasIndex=new Map<string,Set<string>>();
 const add=<V,>(map:Map<string,Set<V>>,key:string,item:V)=>{if(!key)return;const set=map.get(key);if(set)set.add(item);else map.set(key,new Set([item]))};
 const retailField=(field:string,item:T)=>{
  const code=barcodeKey(field);
  if(isRetailBarcode(code)){add(retail,retailBarcodeKey(code),item);return}
  // Legacy articles can be a vendor prefix followed by an entire UPC
  // (JBL50036398282). Never match arbitrary numeric fragments or demo suffixes.
  const m=code.match(/^[A-Z]{2,8}[-_]?([0-9]{11,14})$/);
  if(m)add(retail,retailBarcodeKey(m[1]),item);
 };
 for(const product of products){
  add(sap,articleKey(product.sapArticle),product);
  add(mapemall,articleKey(product.articleMapemall),product);
  for(const code of product.barcodes??[])if(isRetailBarcode(code))add(retail,retailBarcodeKey(code),product);
  retailField(product.sapArticle,product);retailField(product.articleMapemall,product);
 }
 for(const bank of [confirmedAliases,aliases])for(const [raw,code] of Object.entries(bank)){
  const key=barcodeKey(raw);
  add(aliasIndex,isRetailBarcode(key)?retailBarcodeKey(key):articleKey(key),articleKey(code));
 }
 return (value:unknown):{product?:T;ambiguous:boolean}=>{
  const raw=barcodeKey(value),key=articleKey(raw),numeric=isRetailBarcode(raw);
  if(!key)return {ambiguous:false};
  if(!numeric){
   const exact=sap.get(key)??mapemall.get(key);
   if(exact?.size)return {product:exact.size===1?[...exact][0]:undefined,ambiguous:exact.size>1};
  }
  const id=numeric?retailBarcodeKey(raw):key,matched=new Set(retail.get(id)??[]);
  for(const article of aliasIndex.get(id)??[])for(const product of sap.get(article)??[])matched.add(product);
  return {product:matched.size===1?[...matched][0]:undefined,ambiguous:matched.size>1};
 };
}
