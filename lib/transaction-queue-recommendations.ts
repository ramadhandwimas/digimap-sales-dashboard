import {qoala24Quote,QOALA_24_TIERS} from "./qoala-24";
import type {QueueLine,QueueProduct} from "./transaction-queue";

const regularSku:Record<string,string>={Bronze:"KLABRONZE(24-3)",Silver:"KLASILVER(24-5)",Gold:"KLAGOLD(24-10)",Emerald:"KLAEMERALD(24-20)",Diamond:"KLADIAMOND(24-25)",Platinum:"KLAPLATINUM(24-35)",Titanium:"KLATITANIUM(24-50)",VVIP:"KLAVVIP(24-65)"};
const normalized=(text:string)=>text.toUpperCase().replace(/\s+/g," ").trim();
export function iphoneModels(name:string){
 const text=normalized(name),models=new Set<string>();
 for(const match of text.matchAll(/\b(?:IPHONE|IP)\s*(\d{2})(?:\s*[/&]\s*(?:(?:IPHONE|IP)\s*)?(\d{2}))?\s*(PRO\s*MAX|PROMAX|PM|PRO|PLUS|AIR|DUO|E\b)?/g)){
  const variant=(match[3]||"").replace(/\s/g,"")==="PM"?"PROMAX":(match[3]||"").replace(/\s/g,"");
  for(const generation of [match[1],match[2]])if(generation)models.add(generation+variant);
 }
 return [...models]
}
export function qoalaEligible(p:QueueProduct){return p.category==="Device"&&(/\bIPHONE\b|\bIP\s*\d|\bMAC(?:BOOK|MINI|STUDIO)?\b|\bMBA\b|\bMBP\b|\bIPAD\b|\bAPPLE WATCH\b|\bAW\b|\bWATCH\b/i.test(p.name+" "+(p.lob||"")))&&!/(AIRPODS|APPLE TV|HOMEPOD)/i.test(p.name)}
export function regularQoalaSku(sku:string){return Object.entries(regularSku).find(([,value])=>value===sku.toUpperCase().replace(/\s/g,""))?.[0]??null}
export function qoalaRegularPremium(sku:string){const tier=regularQoalaSku(sku);return QOALA_24_TIERS.find(t=>t.name===tier)?.premium??null}
export function qoalaRecommendation(device:QueueProduct,products:QueueProduct[]){
 if(!qoalaEligible(device)||device.price==null)return null;
 const tier=qoala24Quote(device.price);if(!tier)return null;
 const sku=regularSku[tier.name],product=products.find(p=>p.sku.toUpperCase().replace(/\s/g,"")===sku&&p.category==="Protection"&&p.price===tier.premium);
 return {...tier,sku,product:product??null};
}
export type QueueSuggestion={product:QueueProduct;reason:string;exact:boolean};
export function accessoryRecommendations(device:QueueProduct,products:QueueProduct[]):QueueSuggestion[]{
 const model=iphoneModels(device.name),text=normalized(device.name+" "+(device.lob||""));
 const usbC=/\b(?:IPAD|MAC(?:BOOK)?|MBA|MBP)\b/.test(text)||model.some(m=>Number(m.slice(0,2))>=15);
 const compatible:QueueSuggestion[]=[],universal:QueueSuggestion[]=[];
 for(const p of products){if(p.category!=="Accessories"||!p.price||/\bDEMO\b/i.test(p.name))continue;
  const n=normalized(p.name+" "+(p.catalogCategory||"")),targets=iphoneModels(n);
  if(model.length&&targets.length){if(model.some(m=>targets.includes(m)))compatible.push({product:p,reason:"Model iPhone sesuai",exact:true});continue}
  // Model-specific accessories require exact compatibility; no broad cross-model case/glass claims.
  if(/\bCASE\b|GLASS|SCREEN|TEMPERED|SLEEVE|WATCH BAND|STRAP|BACK SCREEN|COVER/.test(n))continue;
  if(usbC&&!/LIGHTNING|MICRO\s*USB/i.test(n)&&/CHARG(?:ER|R|RG|RGR)|POWER\s*BANK|POWERBANK|ADAPT(?:ER|OR)|\bCABLE\b/.test(n)&&/USB[ -]?C|TYPE[ -]?C|\bGAN\b|\bPD\b/.test(n))universal.push({product:p,reason:"Universal USB-C · cek daya dan konektor",exact:false});
 }
 return [...compatible.slice(0,6),...universal.slice(0,3)].slice(0,9);
}
export function protectionRecommendations(device:QueueProduct,products:QueueProduct[]):QueueSuggestion[]{
 const model=iphoneModels(device.name);
 return products.filter(p=>p.category==="Protection"&&p.price!==null&&/APPLE\s*CARE|APPLECARE/i.test(p.name+" "+p.brand)&&model.length>0&&iphoneModels(p.name).some(x=>model.includes(x))).slice(0,4).map(product=>({product,reason:"AppleCare sesuai model; konfirmasi kelayakan",exact:true}));
}
export function validateQoalaAttachment(lines:QueueLine[]){
 const capacities=new Map<string,number>(),selected=new Map<string,number>();
 for(const line of lines){if(qoalaEligible(line.product)){const tier=qoala24Quote(line.unitPrice);if(tier){const sku=regularSku[tier.name];capacities.set(sku,(capacities.get(sku)||0)+line.qty)}}}
 for(const line of lines){const tier=regularQoalaSku(line.product.sku);if(!tier)continue;const sku=regularSku[tier];if(qoalaRegularPremium(sku)!==line.unitPrice)throw Error("Harga Qoala reguler berubah. Cek kembali tier.");selected.set(sku,(selected.get(sku)||0)+line.qty)}
 for(const [sku,qty] of selected)if(qty>(capacities.get(sku)||0))throw Error("Jumlah atau tier Qoala tidak sesuai device di keranjang. Pilih proteksi berdasarkan harga unit.");
}
