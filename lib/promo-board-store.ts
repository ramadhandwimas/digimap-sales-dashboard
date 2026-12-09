import {randomUUID} from "node:crypto";
import {appendSheetValues,ensureSheets,getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {committedRanges,snapshotMetaRows} from "@/lib/promo-board-fast-snapshot";
import {promoSnapshotRanges} from "@/lib/promo-snapshot-ranges";
import {refreshPromoStatus,type PromoParseResult,type PromoProduct} from "@/lib/promo-board-parser";
import {MASTER_ID} from "@/lib/accessory-pricelist-store";

const META_SHEET="Promo Price Lists";
const PRODUCT_SHEET="Promo Products";
const META_HEADERS=["Price List ID","File Name","Price List Date","Uploaded At","Total Rows","Total SKU","Warnings JSON"];
const PRODUCT_HEADERS=[
  "Price List ID","SAP Article","SAP Description","Category","Section","Normal Price","Promotion Price","Saving Amount","Discount %","Remarks",
  "Promotion Cicilan Bundling","Promotion Cash Bundling","BR/ZOUT","EOL Status","Promo Start Date","Promo End Date","Promo Period Type","Promo Status","Days Remaining",
];

type Credentials={email:string;key:string};
export type StoredPromoSnapshot=PromoParseResult&{id:string;uploadedAt:string};

const text=(value:unknown)=>String(value??"").trim();
const number=(value:unknown)=>{const n=Number(value);return Number.isFinite(n)?n:0};
const nullableNumber=(value:unknown)=>{if(value===""||value==null)return null;const n=Number(value);return Number.isFinite(n)?n:null};

async function ensurePromoSheets(credentials:Credentials){
  await ensureSheets(MASTER_ID,[
    {title:META_SHEET,headers:META_HEADERS},
    {title:PRODUCT_SHEET,headers:PRODUCT_HEADERS},
  ],credentials.email,credentials.key);
}

function productToRow(id:string,product:PromoProduct):unknown[]{
  return [
    id,product.sapArticle,product.sapDescription,product.category,product.section,product.normalPrice,product.promotionPrice,product.savingAmount,product.discountPercentage,product.remarks,
    product.promotionInstallmentBundling??"",product.promotionCashBundling??"",product.brZout,product.eolStatus,product.promoStartDate??"",product.promoEndDate??"",product.promoPeriodType,product.promoStatus,product.daysRemaining??"",
  ];
}

function rowToProduct(row:unknown[]):PromoProduct{
  return refreshPromoStatus({
    sapArticle:text(row[1]),sapDescription:text(row[2]),category:text(row[3]),section:text(row[4]),
    normalPrice:number(row[5]),promotionPrice:number(row[6]),savingAmount:number(row[7]),discountPercentage:number(row[8]),remarks:text(row[9]),
    promotionInstallmentBundling:nullableNumber(row[10]),promotionCashBundling:nullableNumber(row[11]),brZout:text(row[12]),eolStatus:text(row[13]),
    promoStartDate:text(row[14])||null,promoEndDate:text(row[15])||null,promoPeriodType:(text(row[16])||"UNKNOWN") as PromoProduct["promoPeriodType"],
    promoStatus:(text(row[17])||"UNKNOWN") as PromoProduct["promoStatus"],daysRemaining:nullableNumber(row[18]),
  });
}

export async function savePromoSnapshot(credentials:Credentials,result:PromoParseResult){
  await ensurePromoSheets(credentials);
  const id=`pl_${Date.now()}_${randomUUID().slice(0,8)}`;
  const uploadedAt=new Date().toISOString();
  const rows=result.products.map(product=>productToRow(id,product));
  // Product rows are written first. The metadata row is the commit marker that
  // makes a snapshot visible as ACTIVE. If a product write fails, no incomplete
  // snapshot can become the newest active Pricelist.
  for(let i=0;i<rows.length;i+=400){
    await appendSheetValues(MASTER_ID,`'${PRODUCT_SHEET}'!A:S`,rows.slice(i,i+400),credentials.email,credentials.key,"RAW");
  }
  const metaRow=[id,result.fileName,result.priceListDate??"",uploadedAt,result.totalRows,result.totalSku,JSON.stringify(result.warnings.slice(0,100))];
  await appendSheetValues(MASTER_ID,`'${META_SHEET}'!A:G`,[metaRow],credentials.email,credentials.key,"RAW");
  return{id,uploadedAt};
}

function promoMetadata(metaRows:unknown[][],limit:number){
  return (metaRows??[]).filter(row=>text(row[0])).map(row=>({
    id:text(row[0]),fileName:text(row[1]),priceListDate:text(row[2])||null,uploadedAt:text(row[3]),totalRows:number(row[4]),totalSku:number(row[5]),
    warnings:(()=>{try{return JSON.parse(text(row[6])||"[]") as string[]}catch{return[]}})(),
  })).sort((a,b)=>b.uploadedAt.localeCompare(a.uploadedAt)).slice(0,Math.max(1,limit));
}
export async function readActivePromoCatalog(credentials:Credentials):Promise<StoredPromoSnapshot|null>{
 const [metaCols=[],[ids=[]]=[]]=await getSheetRangesFresh(MASTER_ID,[`'${META_SHEET}'!A2:G`,`'${PRODUCT_SHEET}'!A2:A`],credentials.email,credentials.key,true);
 const [meta]=promoMetadata(snapshotMetaRows(metaCols),1);
 if(!meta)return null;
 const ranges=committedRanges(ids,meta.id,meta.totalSku,PRODUCT_SHEET,"S");
 const result=await getSheetRanges(MASTER_ID,ranges,credentials.email,credentials.key);
 const keys=new Set<string>(),products:PromoProduct[]=[];
 for(const rows of result)for(const row of rows){
  const sku=text(row[1]);if(row[0]!==meta.id||!sku||keys.has(sku))throw new Error("Artikel pricelist aktif berubah saat dibaca.");
  keys.add(sku);products.push(rowToProduct(row));
 }
 if(products.length!==meta.totalSku)throw new Error("Isi pricelist aktif belum lengkap. Coba lagi.");
 return {...meta,sheetName:"PRICE LIST APPLE DEVICE",products,issues:[],blockingErrors:0};
}
export async function readPromoSnapshots(credentials:Credentials,limit=6,options:{fresh?:boolean}={}):Promise<StoredPromoSnapshot[]>{
  const read=options.fresh===false?getSheetRanges:getSheetRangesFresh;
  const [metaRows]=await read(MASTER_ID,[`'${META_SHEET}'!A2:G2000`],credentials.email,credentials.key);
  const metas=promoMetadata(metaRows??[],limit);
  if(!metas.length)return[];
  const wanted=new Set(metas.map(meta=>meta.id));
  const [idRows]=await read(MASTER_ID,[`'${PRODUCT_SHEET}'!A2:A100000`],credentials.email,credentials.key);
  const ranges=promoSnapshotRanges(idRows??[],wanted,PRODUCT_SHEET,"S");
  if(!ranges.length)throw new Error("Data pricelist belum lengkap. Muat ulang untuk mencoba lagi.");
  const productRows=(await read(MASTER_ID,ranges,credentials.email,credentials.key)).flat();
  const byId=new Map<string,PromoProduct[]>();
  for(const row of productRows??[]){
    const id=text(row[0]);
    if(!wanted.has(id))continue;
    const list=byId.get(id)??[];
    list.push(rowToProduct(row));
    byId.set(id,list);
  }
  return metas.map(meta=>({
    ...meta,sheetName:"PRICE LIST APPLE DEVICE",products:byId.get(meta.id)??[],totalSku:(byId.get(meta.id)??[]).length||meta.totalSku,issues:[],blockingErrors:0,
  }));
}
