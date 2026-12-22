import type {AccessoryPriceProduct} from "./promo-board-accessory";

export const barcodeKey=(value:unknown)=>String(value??"").trim().toUpperCase().replace(/[\s\u200b-\u200d\ufeff]/g,"");
const articleKey=(value:unknown)=>barcodeKey(value).replace(/^(?:TOR|T0R)[-_.\/]?(?=[A-Z0-9])/,"T0R");
export const isRetailBarcode=(value:string)=>/^(?:\d{8}|\d{12,14})$/.test(value);
export const retailBarcodeKey=(value:string)=>value.length===8?value:value.replace(/^0+(?=\d)/,"");

// An article may contain the complete UPC/EAN after a supplier prefix.
// Only extract a complete digit run; a partial number, serial, or demo suffix
// is not an exact candidate. TOR and T0R are the same catalog prefix.
export function fullAccessoryRetailBody(value:string, brandCode="", brand=""){
 const code=articleKey(value);
 const m=code.match(/^([A-Z][A-Z0-9]{1,9}?)[-_./]?(\d{11,14})$/);
 if(!m)return null;
 const prefix=m[1],expected=articleKey(brandCode);
 const inferredBrand=barcodeKey(brand).replace(/[^A-Z0-9]/g,"");
 if(prefix==="T0R"||/^[A-Z]{2,8}$/.test(prefix)||Boolean(expected&&prefix===expected)||Boolean(inferredBrand&&prefix===inferredBrand))
  return m[2];
 return null;
}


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

// Similar codes are search hints, never exact scan results or a persistent mapping.
type Hint="Pola kode cocok"|"Kode produk mirip"|"Label terhubung ke beberapa produk";
export type AccessoryBarcodeSuggestion<T>={product:T;reason:Hint};
const hintKey=(v:string)=>articleKey(v).replace(/[^A-Z0-9]/g,"");
const demoPattern=/(?:[-_/]D|[-_/]DEMO)$/i;
function nearArticleRank(input:string,known:string){
 if(input.length<8||known.length<8||input.length>32||known.length>32||!/[0-9]/.test(input))return 0;
 if(input===known)return 4;
 // Packaging often omits the store's alphabetic prefix (e.g. the brand code).
 // A whole model suffix with matching letters and digits is still a hint, not a barcode.
 if(/[A-Z]/.test(input)&&/\d/.test(input)&&known.endsWith(input)){
  const prefix=known.slice(0,-input.length);
  if(/^[A-Z]{2,6}$/.test(prefix))return 4;
 }
 if(/^\d+$/.test(input)){
  // The full numeric body may be printed without the supplier prefix.
  const digits=fullAccessoryRetailBody(known);
  if(!digits)return 0;
  if(retailBarcodeKey(input)===retailBarcodeKey(digits))return 4;
  return digits.length-input.length>=1&&digits.length-input.length<=3&&digits.endsWith(input)?2:0;
 }
 if(!/[A-Z]/.test(input)||!/[A-Z]/.test(known)||input.slice(0,3)!==known.slice(0,3))return 0;
 const shortest=Math.min(input.length,known.length),delta=Math.abs(input.length-known.length);
 if(shortest>=10&&delta>0&&delta<=3&&(input.startsWith(known)||known.startsWith(input)))return 3;
 if(delta!==0||shortest<10)return 0;
 let changes=0;
 for(let i=0;i<input.length;i++)if(input[i]!==known[i]&&++changes>1)return 0;
 return changes===1?1:0;
}

export function buildAccessoryBarcodeLookup<T extends AccessoryPriceProduct>(products:readonly T[],aliases:Readonly<Record<string,string>>={}){
 const sap=new Map<string,Set<T>>(),mapemall=new Map<string,Set<T>>(),retail=new Map<string,Set<T>>();
 const aliasIndex=new Map<string,Set<string>>();
 const hints:Array<{product:T;fields:string[]}>=[];
 const add=<V,>(map:Map<string,Set<V>>,key:string,item:V)=>{if(!key)return;const set=map.get(key);if(set)set.add(item);else map.set(key,new Set([item]))};
 const retailField=(field:string,item:T)=>{
  const code=barcodeKey(field);
  if(isRetailBarcode(code)){add(retail,retailBarcodeKey(code),item);return}
  // Legacy articles can be a vendor prefix followed by an entire UPC
  // (JBL50036398282). Never match arbitrary numeric fragments or demo suffixes.
  const body=fullAccessoryRetailBody(code,(item as T&{brandCode?:string}).brandCode,item.brand);
  if(body)add(retail,retailBarcodeKey(body),item);
 };
 for(const product of products){
  add(sap,articleKey(product.sapArticle),product);
  add(mapemall,articleKey(product.articleMapemall),product);
  for(const code of product.barcodes??[])if(isRetailBarcode(code))add(retail,retailBarcodeKey(code),product);
  retailField(product.sapArticle,product);retailField(product.articleMapemall,product);
  if(!demoPattern.test(product.sapArticle)&&!/\bDEMO\b/i.test(product.sapDescription??""))hints.push({product,fields:[...new Set([product.sapArticle,product.articleMapemall].filter(Boolean).map(hintKey))]});
 }
 for(const bank of [confirmedAliases,aliases])for(const [raw,code] of Object.entries(bank)){
  const key=barcodeKey(raw);
  add(aliasIndex,isRetailBarcode(key)?retailBarcodeKey(key):articleKey(key),articleKey(code));
 }
 const similar=(raw:string):AccessoryBarcodeSuggestion<T>[]=>{
  const input=hintKey(raw);
  if(input.length<8||input.length>32)return [];
  const scores=hints.map(({product,fields})=>({product,score:Math.max(0,...fields.map(field=>nearArticleRank(input,field)))})).filter(x=>x.score>0);
  if(!scores.length)return [];
  const highest=scores.reduce((a,x)=>Math.max(a,x.score),0);
  // Show ties instead of choosing a color or variant; keep the list short on mobile.
  return scores.filter(x=>x.score===highest).sort((a,b)=>a.product.sapArticle.localeCompare(b.product.sapArticle)).slice(0,4).map(({product})=>({product,reason:highest>=2?"Pola kode cocok":"Kode produk mirip"}));
 };
 const resolve=(matches:Set<T>,raw:string):{product?:T;ambiguous:boolean;suggestions?:AccessoryBarcodeSuggestion<T>[]}=>{
  if(matches.size===1)return {product:matches.values().next().value,ambiguous:false};
  if(matches.size>1)return {ambiguous:true,suggestions:[...matches].slice(0,4).map(product=>({product,reason:"Label terhubung ke beberapa produk"}))};
  return {ambiguous:false,suggestions:similar(raw)};
 };
 return (value:unknown):{product?:T;ambiguous:boolean;suggestions?:AccessoryBarcodeSuggestion<T>[]}=>{
  const raw=barcodeKey(value),key=articleKey(raw),numeric=isRetailBarcode(raw);
  if(!key)return {ambiguous:false};
  if(!numeric){
   const exact=new Set([...(sap.get(key)??[]),...(mapemall.get(key)??[])]);
   if(exact.size)return resolve(exact,raw);
  }
  const id=numeric?retailBarcodeKey(raw):key,matched=new Set(retail.get(id)??[]);
  for(const article of aliasIndex.get(id)??[])for(const product of sap.get(article)??[])matched.add(product);
  return resolve(matched,raw);
 };
}
