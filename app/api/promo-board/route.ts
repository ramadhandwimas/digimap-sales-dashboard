import {NextRequest,NextResponse} from "next/server";
import {revalidateTag,unstable_cache} from "next/cache";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {partialMessage,planPartialUpload} from "@/lib/promo-partial-upload";
import {parsePromoWorkbook} from "@/lib/promo-board-parser";
import {comparePromoPriceLists,samePromoPriceList} from "@/lib/promo-board-insights";
import {readActivePromoCatalog,readPromoSnapshots,savePromoSnapshot} from "@/lib/promo-board-store";

export const runtime="nodejs";
export const maxDuration=60;
const MAX_BYTES=8*1024*1024;
const CATALOG_TAG="promo-board-catalog-v2";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"no-store"}});

function credentials(){
  const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
  return email&&key?{email,key}:null;
}

function authorized(request:NextRequest){
  return verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
}

function displaySnapshot<T extends {products?:Array<{normalPrice:number;promotionPrice:number;promoStatus:string}>}|null>(snapshot:T):T{
  if(!snapshot)return snapshot;
  return{
    ...snapshot,
    products:(snapshot.products??[]).map(product=>{
      const hasPriceListDiscount=product.normalPrice>0&&product.promotionPrice>0&&product.promotionPrice<product.normalPrice;
      return hasPriceListDiscount?{...product,promoStatus:"ACTIVE"}:product;
    }),
  } as T;
}

const readCachedCatalog=unstable_cache(async()=>{
  const auth=credentials();
  if(!auth)throw new Error("Koneksi Google Sheets belum dikonfigurasi.");
  return displaySnapshot(await readActivePromoCatalog(auth));
},[CATALOG_TAG],{revalidate:120,tags:[CATALOG_TAG]});

export async function GET(request:NextRequest){
  if(!authorized(request))return json({error:"Sesi login berakhir. Silakan login kembali."},401);
  const auth=credentials();
  if(!auth)return json({error:"Koneksi Google Sheets belum dikonfigurasi."},503);
  try{
    const compact=request.nextUrl?.searchParams?.get("view")==="catalog";
    if(compact)return json({ok:true,active:await readCachedCatalog()});
    const snapshots=await readPromoSnapshots(auth,compact?1:6,{fresh:!compact});
    const rawActive=snapshots[0]??null,previous=snapshots[1]??null;
    const active=displaySnapshot(rawActive);
    const history=snapshots.slice(1).map(snapshot=>({id:snapshot.id,uploadedAt:snapshot.uploadedAt,fileName:snapshot.fileName,priceListDate:snapshot.priceListDate,totalRows:snapshot.totalRows,totalSku:snapshot.totalSku,warnings:snapshot.warnings}));
    return json({ok:true,active,history,comparison:comparePromoPriceLists(previous,rawActive)});
  }catch(error){
    console.error("Promo Board read failed",error);
    return json({error:error instanceof Error?error.message:"Promo Board gagal dibaca."},500);
  }
}

export async function POST(request:NextRequest){
  const session=authorized(request);
  if(!session)return json({error:"Sesi login berakhir. Silakan login kembali."},401);
  const origin=request.headers.get("origin");
  if(origin&&origin!==request.nextUrl.origin)return json({error:"Asal permintaan tidak valid."},403);
  if(Number(request.headers.get("content-length"))>MAX_BYTES+65536)return json({error:"Ukuran file maksimal 8 MB."},413);
  const auth=credentials();
  if(!auth)return json({error:"Koneksi Google Sheets belum dikonfigurasi."},503);

  try{
    const form=await request.formData();
    const file=form.get("file"),mode=form.get("mode");
    if(!(file instanceof File)||!file.size||!/\.xlsx?$/i.test(file.name))return json({error:"Pilih file Pricelist Digimap .xlsx atau .xls."},400);
    if(file.size>MAX_BYTES)return json({error:"Ukuran file maksimal 8 MB."},413);
    if(mode!=="preview"&&mode!=="activate")return json({error:"Mode Promo Board tidak valid."},400);

    let parsed;
    try{parsed=parsePromoWorkbook(await file.arrayBuffer(),file.name)}catch(error){return json({error:error instanceof Error?error.message:"File Pricelist tidak valid."},422)}
    if(!parsed.totalSku&&!parsed.blockingErrors)return json({error:"Tidak ditemukan SKU device yang valid."},422);

    const partialRequested=form.get("partial")==="valid-only";
    const canPartial=session.isSpv&&(process.env.VERCEL_ENV==="production"||[
      "m238-digimap-pim2-dashboard.ramadhandwimas13.workers.dev","m238.ramadhandwimas13.workers.dev",
    ].includes(request.nextUrl.hostname));
    if(mode==="activate"&&partialRequested&&!canPartial)return json({error:"Update sebagian hanya untuk SPV di dashboard produksi."},403);
    if(mode==="activate"&&parsed.blockingErrors&&!partialRequested)return json({error:"Ada masalah pada file. Periksa ulang sebelum aktivasi.",preview:parsed},409);
    const active=await readActivePromoCatalog(auth);
    const plan=parsed.blockingErrors&&canPartial?planPartialUpload(parsed.products,parsed.issues,active):null;
    const candidate=plan?{...parsed,products:plan.products,totalSku:plan.products.length,blockingErrors:0,warnings:[partialMessage(plan.summary),...parsed.warnings]}:parsed;
    const comparison=parsed.blockingErrors&&!plan?null:comparePromoPriceLists(active,candidate);
    const identicalToActive=(!parsed.blockingErrors||Boolean(plan))&&samePromoPriceList(active,candidate);
    if(mode==="preview")return json({ok:true,preview:parsed,comparison,identicalToActive,partial:plan?.summary});
    if(partialRequested&&(!plan||form.get("baseId")!==plan.summary.baseId))return json({error:"Pricelist aktif berubah atau file tidak bisa diproses sebagian. Periksa ulang file."},409);
    if(identicalToActive)return json({ok:true,noChange:true,message:"Pricelist ini sama dengan data aktif. Tidak ada perubahan yang disimpan.",active:displaySnapshot(active)});

    const saved=await savePromoSnapshot(auth,candidate);
    revalidateTag(CATALOG_TAG,{expire:0});
    return json({ok:true,message:plan?`Pricelist Device aktif. ${partialMessage(plan.summary)}`:`Pricelist ${parsed.fileName} berhasil dijadikan aktif.`,saved,active:displaySnapshot({...candidate,...saved}),previous:active,comparison});
  }catch(error){
    console.error("Promo Board upload failed",error);
    return json({error:error instanceof Error?error.message:"Pricelist gagal diproses."},500);
  }
}
