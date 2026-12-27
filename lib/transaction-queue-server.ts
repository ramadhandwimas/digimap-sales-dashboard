import {isLoginDesignPreview} from "./m238-login-preview";
import {isPromoProduction} from "./promo-partial-upload";
import {getStore} from "@netlify/blobs";
import {readPromoSoh} from "./promo-board-soh";
import {sharedStorageEnabled,sharedStorageReady,sharedStore,sharedProductionHosts} from "./m238-shared-blob-store";
import {vercelNativeStorageEnabled,vercelNativeStorageReady,vercelNativeStore} from "./m238-vercel-blob-store";
import {getSheetRanges} from "./google-sheets";
import {MASTER_ID} from "./accessory-pricelist-store";
import {readActivePromoCatalog} from "./promo-board-store";
import {readAccessorySnapshots} from "./promo-board-accessory-store";
import {classifyVasProduct,isAppleCareProduct} from "./accessory-pricelist";
import {qoalaRegularPremium} from "./transaction-queue-recommendations";
import {firstPartyAccessoryLob,parsePromoSku} from "./promo-board-catalog";
import {activePromoPrice} from "./promo-board-insights";
import type {SessionPayload} from "./auth-session";
import type {QueueProduct,QueueActor} from "./transaction-queue";
import {TransactionQueueStore,type QueueBlobStore} from "./transaction-queue-store";
function creds(){const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;if(!email||!key)throw Error("Koneksi katalog belum tersedia.");return {email,key}}
export function queueStorageReady(host:string){
 if(isLoginDesignPreview())return false;
 if(vercelNativeStorageEnabled())return vercelNativeStorageReady(process.env,host);
 if(sharedStorageEnabled())return sharedProductionHosts.has(host)&&sharedStorageReady();
 return host==="m238.netlify.app"&&process.env.M238_NETLIFY_RELEASE_READY==="1"&&(!process.env.CONTEXT||process.env.CONTEXT==="production");
}
// Reading official pricing is independent of the queue database. Keep previews
// and non-canonical hosts isolated, but do not gate production price lookup on writes.
export function queueCatalogReadReady(host:string){
 return !isLoginDesignPreview()&&(isPromoProduction(host)||queueStorageReady(host));
}
export function queueStore(host:string){
 if(!queueStorageReady(host))throw Error("Penyimpanan antrean belum diaktifkan pada hosting ini.");
 if(vercelNativeStorageEnabled())return new TransactionQueueStore(vercelNativeStore("queue",host));
 if(sharedStorageEnabled())return new TransactionQueueStore(sharedStore("queue"));
 return new TransactionQueueStore(getStore({name:"m238-transaction-queue-v1",region:"ap-southeast-1",consistency:"strong"}) as unknown as QueueBlobStore);
}
const clean=(v:unknown)=>String(v??"").trim();
let rosterCache:{time:number;staff:{id:string;name:string;position:string}[]}|undefined;
export async function queueRoster(){
 if(rosterCache&&Date.now()-rosterCache.time<120000)return rosterCache.staff;
 const {email,key}=creds(),[rows]=await getSheetRanges(MASTER_ID,["Config!H28:L60"],email,key);
 const staff=rows.filter(r=>clean(r[0]).toUpperCase()==="M238"&&clean(r[1])&&clean(r[2])&&!/ONLINE/i.test(clean(r[3]))).map(r=>({id:clean(r[1]),name:clean(r[2]),position:clean(r[3])}));
 rosterCache={time:Date.now(),staff};return staff;
}
export async function queueActor(session:SessionPayload):Promise<QueueActor>{
 const member=(await queueRoster()).find(s=>s.id===session.nik);
 if(!member)throw Error("Akun bukan staff M238 aktif.");
 return {id:session.nik,name:member.name,cashier:Boolean(session.isSpv)||/CASHIER|KASIR|SUPERVISOR|\bSPV\b/i.test(member.position)};
}
type Catalog={products:QueueProduct[];aliases:Record<string,string>;updatedAt:string;staff:{id:string;name:string}[]};
let cache:{time:number;data:Catalog}|undefined,inflight:Promise<Catalog>|undefined;
export async function queueCatalog():Promise<Catalog>{
 if(cache&&Date.now()-cache.time<120000)return cache.data;
 if(inflight)return inflight;
 inflight=(async()=>{
  const c=creds();
  const [device,acc,other,staff]=await Promise.all([readActivePromoCatalog(c),readAccessorySnapshots(c,1,{fresh:true}),getSheetRanges(MASTER_ID,["'Master'!A1:G","'ACC Barcode Map'!A2:B"],c.email,c.key),queueRoster()]);
  if(!device||!acc[0]||acc[0].products.length!==acc[0].totalSku)throw Error("Pricelist aktif belum lengkap.");
  const products:QueueProduct[]=[],seen=new Set<string>();
  const add=(p:QueueProduct)=>{if(!p.sku||!p.name||seen.has(p.sku))return;seen.add(p.sku);products.push(p)};
  for(const p of device.products)if(!/\bDEMO\b/i.test(p.sapDescription)&&!/-D$/i.test(p.sapArticle)){
   const price=activePromoPrice(p),meta=parsePromoSku(p);if(price>0)add({id:"D:"+p.sapArticle,sku:p.sapArticle,name:p.sapDescription,brand:"APPLE",category:"Device",price,lob:meta.lob,deviceMeta:meta})
  }
  for(const p of acc[0].products){if(/\bDEMO\b/i.test(p.sapDescription)||/-D$/i.test(p.sapArticle))continue;
   const vas=classifyVasProduct(p.sapArticle,p.brand,p.sapDescription,p.category);
   const category=vas?.category==="PROVIDER"?"Provider":vas||isAppleCareProduct(p.brand,p.sapDescription,p.category)?"Protection":"Accessories";
   const lob=category==="Accessories"?firstPartyAccessoryLob(p):"";
   const meta=lob?parsePromoSku({sapArticle:p.sapArticle,sapDescription:p.sapDescription,category:p.category,section:lob,normalPrice:p.currentSrpCash,promotionPrice:p.activePrice,savingAmount:0,discountPercentage:0,remarks:p.remarks,promotionInstallmentBundling:null,promotionCashBundling:null,brZout:p.brZout,eolStatus:"",promoStartDate:null,promoEndDate:null,promoPeriodType:"FURTHER_NOTICE",promoStatus:"FURTHER_NOTICE",daysRemaining:null}):undefined;
   if(p.activePrice>0)add({id:"A:"+p.sapArticle,sku:p.sapArticle,name:p.sapDescription,brand:p.brand,category,price:p.activePrice,barcodes:p.barcodes,mapArticle:p.articleMapemall,catalogCategory:p.category,supplier:p.supplier,...(meta?{lob:meta.lob,deviceMeta:meta}:{})});
  }
  for(const r of other[0]??[]){const [brand,sku,name,cat,,group]=r.map(clean);const vas=classifyVasProduct(sku,brand,name,cat);if(vas&&group.toUpperCase()==="VAS")add({id:"V:"+sku,sku,name,brand,category:vas.category==="PROVIDER"?"Provider":"Protection",price:qoalaRegularPremium(sku),catalogCategory:cat})}
  const aliases:Record<string,string>={};for(const r of other[1]??[]){const [code,sku]=r.map(clean);if(/^\d{8}$|^\d{12,14}$/.test(code)&&sku)aliases[code]=sku}
  const data={products,aliases,updatedAt:new Date().toISOString(),staff:staff.map(({id,name})=>({id,name}))};
  cache={time:Date.now(),data};return data;
 })().finally(()=>{inflight=undefined});
 return inflight;
}

export async function queueStock(){const {email,key}=creds();return readPromoSoh(email,key,true)}
