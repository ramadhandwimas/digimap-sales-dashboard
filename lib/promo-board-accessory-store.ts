import {randomUUID} from "node:crypto";
import {appendSheetValues,ensureSheets,getSheetColumns,getSheetRanges,getSheetRangesFresh,streamSheetRanges} from "@/lib/google-sheets";
import {MASTER_ID} from "@/lib/accessory-pricelist-store";
import {promoSnapshotRanges} from "@/lib/promo-snapshot-ranges";
import {committedRanges,snapshotMetaRows} from "@/lib/promo-board-fast-snapshot";
import {rowAccessoryProduct} from "@/lib/promo-board-accessory-row";
import type {AccessoryParseResult,AccessoryPriceProduct} from "@/lib/promo-board-accessory";

const META_SHEET="Promo ACC Price Lists";
const PRODUCT_SHEET="Promo ACC Products";
const META_HEADERS=["Price List ID","File Name","Price List Date","Uploaded At","Total Rows","Total SKU","Total Brand","Total Category","Warnings JSON"];
const PRODUCT_HEADERS=["Price List ID","Supplier","Brand","SAP Article","Article Mapemall","SAP Description","Category","Reference SRP","Current SRP Cash","Repricing Cash","Active Price","BR/ZOUT","Remarks","Barcode"];
type Credentials={email:string;key:string};
export type StoredAccessorySnapshot=AccessoryParseResult&{id:string;uploadedAt:string};
const text=(v:unknown)=>String(v??"").trim();
const number=(v:unknown)=>{const n=Number(v);return Number.isFinite(n)?n:0};

async function ensure(credentials:Credentials){
  await ensureSheets(MASTER_ID,[{title:META_SHEET,headers:META_HEADERS},{title:PRODUCT_SHEET,headers:PRODUCT_HEADERS}],credentials.email,credentials.key);
}
function productRow(id:string,p:AccessoryPriceProduct){
  return[id,p.supplier,p.brand,p.sapArticle,p.articleMapemall,p.sapDescription,p.category,p.referenceSrp,p.currentSrpCash,p.repricingCash,p.activePrice,p.brZout,p.remarks,(p.barcodes??[]).join(" ")];
}


export async function readAccessorySupplierRows(credentials:Credentials){
  const[rows]=await getSheetRangesFresh(MASTER_ID,["'Master'!I1:L1000"],credentials.email,credentials.key);
  return rows??[];
}

export async function saveAccessorySnapshot(credentials:Credentials,result:AccessoryParseResult){
  await ensure(credentials);
  const id=`acc_${Date.now()}_${randomUUID().slice(0,8)}`,uploadedAt=new Date().toISOString();
  const rows=result.products.map(p=>productRow(id,p));
  for(let i=0;i<rows.length;i+=400){
    await appendSheetValues(MASTER_ID,`'${PRODUCT_SHEET}'!A:N`,rows.slice(i,i+400),credentials.email,credentials.key,"RAW");
  }
  await appendSheetValues(MASTER_ID,`'${META_SHEET}'!A:I`,[[id,result.fileName,result.priceListDate??"",uploadedAt,result.totalRows,result.totalSku,result.totalBrand,result.totalCategory,JSON.stringify(result.warnings.slice(0,100))]],credentials.email,credentials.key,"RAW");
  return{id,uploadedAt};
}

function accessoryMetadata(metaRows:unknown[][],limit:number){
  const metas=(metaRows??[]).filter(r=>text(r[0])).map(r=>({
    id:text(r[0]),fileName:text(r[1]),priceListDate:text(r[2])||null,uploadedAt:text(r[3]),totalRows:number(r[4]),totalSku:number(r[5]),totalBrand:number(r[6]),totalCategory:number(r[7]),
    warnings:(()=>{try{return JSON.parse(text(r[8])||"[]") as string[]}catch{return[]}})(),
  })).sort((a,b)=>b.uploadedAt.localeCompare(a.uploadedAt)).slice(0,Math.max(1,limit));
  return metas;
}

export async function readAccessoryMetadata(credentials:Credentials,limit=6){
 const [rows=[]]=await getSheetRanges(MASTER_ID,[`'${META_SHEET}'!A2:I1000`],credentials.email,credentials.key);
 return accessoryMetadata(rows,limit);
}

export async function streamActiveAccessory(credentials:Credentials){
 const [metaCols=[],[ids=[]]=[]]=await getSheetRanges(MASTER_ID,[`'${META_SHEET}'!A2:I`,`'${PRODUCT_SHEET}'!A2:A`],credentials.email,credentials.key,true);
 const [meta]=accessoryMetadata(snapshotMetaRows(metaCols),1);
 if(!meta)return null;
 const ranges=committedRanges(ids,meta.id,meta.totalSku,PRODUCT_SHEET,"N");
 const sheet=await streamSheetRanges(MASTER_ID,ranges,credentials.email,credentials.key);
 if(!sheet.body)throw new Error("Server pricelist belum berhasil mengirimkan data.");
 return {meta,body:sheet.body};
}

export async function streamAccessorySnapshot(credentials:Credentials,selector:"active"|"previous",expected:string){
 const metas=await readAccessoryMetadata(credentials,selector==="active"?1:2),meta=metas[selector==="active"?0:1];
 if(!meta||meta.id!==expected)return null;
 // Retrieve the ID column only, then transfer the exact committed rows as a
 // stream. Mapping and comparing thousands of rows is done in the browser.
 const [[ids=[]]=[]]=await getSheetColumns(MASTER_ID,[`'${PRODUCT_SHEET}'!A2:A`],credentials.email,credentials.key);
 const ranges=promoSnapshotRanges(ids.map(id=>[id]),new Set([meta.id]),PRODUCT_SHEET,"N");
 if(!ranges.length||ranges.length>32||meta.totalSku!==ids.reduce<number>((n,id)=>n+(id===meta.id?1:0),0))throw new Error("Snapshot Pricelist ACC belum lengkap.");
 return streamSheetRanges(MASTER_ID,ranges,credentials.email,credentials.key);
}

export async function readAccessorySnapshots(credentials:Credentials,limit=6,options:{fresh?:boolean}={}):Promise<StoredAccessorySnapshot[]>{
 const read=options.fresh?getSheetRangesFresh:getSheetRanges;
 const [metaRows=[]]=await read(MASTER_ID,[`'${META_SHEET}'!A2:I1000`],credentials.email,credentials.key);
 const metas=accessoryMetadata(metaRows,limit);
  if(!metas.length)return[];

  const wanted=new Set(metas.map(m=>m.id)),byId=new Map<string,AccessoryPriceProduct[]>();
  const[ids]=await read(MASTER_ID,[`'${PRODUCT_SHEET}'!A2:A100000`],credentials.email,credentials.key);
  const ranges=promoSnapshotRanges(ids??[],wanted,PRODUCT_SHEET,"N");
  if(!ranges.length)throw new Error("Data pricelist ACC belum lengkap. Muat ulang untuk mencoba lagi.");
  const productRows=(await read(MASTER_ID,ranges,credentials.email,credentials.key)).flat();
  for(const r of productRows??[]){
    const id=text(r[0]);if(!wanted.has(id))continue;
    const list=byId.get(id)??[];list.push(rowAccessoryProduct(r));byId.set(id,list);
  }
  if(options.fresh&&metas.some(m=>(byId.get(m.id)?.length??0)!==m.totalSku))throw new Error("Isi pricelist aktif belum lengkap. Coba lagi.");
 return metas.map(m=>({...m,sheetName:"ACCESSORIES",products:byId.get(m.id)??[],totalSku:(byId.get(m.id)??[]).length||m.totalSku,issues:[],blockingErrors:0}));
}
