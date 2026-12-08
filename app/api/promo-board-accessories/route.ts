import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {compareAccessoryPriceLists,parseAccessoryPriceWorkbook,sameAccessoryPriceList} from "@/lib/promo-board-accessory";
import {readAccessoryMetadata,readAccessorySnapshots,saveAccessorySnapshot,streamActiveAccessory,streamAccessorySnapshot} from "@/lib/promo-board-accessory-store";
import {MASTER_ID} from "@/lib/accessory-pricelist-store";
import {validateAccessoryProducts} from "@/lib/accessory-master-validation";
import {firstPartyAccessoryLob} from "@/lib/promo-board-catalog";

import {activeJsonStream} from "@/lib/promo-board-fast-snapshot";

export const runtime="nodejs";export const maxDuration=60;const MAX_BYTES=8*1024*1024;
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"no-store"}});
const auth=()=>{const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;return email&&key?{email,key}:null};
const authorized=(r:NextRequest)=>verifySessionToken(r.cookies.get(SESSION_COOKIE)?.value);
const production=(r:NextRequest)=>process.env.VERCEL_ENV==="production"||[
 "m238-digimap-pim2-dashboard.ramadhandwimas13.workers.dev","m238.ramadhandwimas13.workers.dev",
].includes(r.nextUrl.hostname);

export async function GET(request:NextRequest){
 if(!authorized(request))return json({error:"Sesi login berakhir. Silakan login kembali."},401);const credentials=auth();if(!credentials)return json({error:"Koneksi Google Sheets belum dikonfigurasi."},503);
 try{
 const params=request.nextUrl.searchParams,view=params.get("view");
 if(view==="catalog"){
  const snapshot=await streamActiveAccessory(credentials);
  if(!snapshot)return json({active:null});
  return new Response(activeJsonStream(snapshot.meta,snapshot.body),{headers:{"cache-control":"private, no-store","content-type":"application/json","x-content-type-options":"nosniff"}});
 }
 if(view==="manifest"){const [active,...history]=await readAccessoryMetadata(credentials);return json({ok:true,active:active??null,history});}
 if(view==="rows"){
  const selector=params.get("which"),id=params.get("id")??"";
  if((selector!=="active"&&selector!=="previous")||!/^acc_\d{13}_[a-f0-9]{8}$/.test(id))return json({error:"Snapshot pricelist tidak valid."},400);
  const rows=await streamAccessorySnapshot(credentials,selector,id);
  if(!rows?.body)return json({error:"Pricelist sudah berganti. Muat ulang."},409);
  return new Response(rows.body,{headers:{"cache-control":"private, no-store","content-type":"application/json","x-content-type-options":"nosniff"}});
 }
 const compact=request.nextUrl?.searchParams?.get("view")==="first-party",snapshots=await readAccessorySnapshots(credentials,compact?1:6),active=snapshots[0]??null,previous=snapshots[1]??null;if(compact)return json({ok:true,active:active?{id:active.id,priceListDate:active.priceListDate,products:active.products.filter(p=>firstPartyAccessoryLob(p))}:null});const history=snapshots.slice(1).map(s=>({id:s.id,uploadedAt:s.uploadedAt,fileName:s.fileName,priceListDate:s.priceListDate,totalRows:s.totalRows,totalSku:s.totalSku,totalBrand:s.totalBrand,totalCategory:s.totalCategory,warnings:s.warnings}));return json({ok:true,active,history,comparison:compareAccessoryPriceLists(previous,active),audit:null,previewOnly:!production(request)})}catch(e){console.error("Accessory Promo Board read failed",e);return json({error:e instanceof Error?e.message:"Pricelist ACC gagal dibaca."},500)}
}
export async function POST(request:NextRequest){
 const session=authorized(request);if(!session)return json({error:"Sesi login berakhir. Silakan login kembali."},401);const origin=request.headers.get("origin");if(origin&&origin!==request.nextUrl.origin)return json({error:"Asal permintaan tidak valid."},403);if(Number(request.headers.get("content-length"))>MAX_BYTES+65536)return json({error:"Ukuran file maksimal 8 MB."},413);
 const credentials=auth();if(!credentials)return json({error:"Koneksi Google Sheets belum dikonfigurasi."},503);
 try{const form=await request.formData(),file=form.get("file"),mode=form.get("mode");if(!(file instanceof File)||!file.size||!/\.xlsx?$/i.test(file.name))return json({error:"Pilih file Pricelist ACC .xlsx atau .xls."},400);if(file.size>MAX_BYTES)return json({error:"Ukuran file maksimal 8 MB."},413);if(mode!=="preview"&&mode!=="activate")return json({error:"Mode Pricelist ACC tidak valid."},400);
  if(mode==="activate"&&!production(request))return json({error:"Aktivasi pricelist hanya tersedia di dashboard produksi."},403);
  if(mode==="activate"&&!session.isSpv)return json({error:"Aktivasi Pricelist Accessories hanya untuk SPV."},403);
  let parsed;try{parsed=parseAccessoryPriceWorkbook(await file.arrayBuffer(),file.name)}catch(e){return json({error:e instanceof Error?e.message:"File Pricelist ACC tidak valid."},422)}
  if(parsed.blockingErrors){
   if(mode==="preview")return json({ok:true,preview:parsed,previewOnly:!production(request)});
   return json({error:`Aktivasi diblokir karena ${parsed.blockingErrors} masalah perlu diperiksa.`,preview:parsed},409);
  }
  if(!parsed.totalSku)return json({error:"Tidak ada SKU Accessories yang dapat dibaca."},422);
  const [validation,snapshots]=await Promise.all([validateAccessoryProducts(parsed.products,MASTER_ID,credentials.email,credentials.key),readAccessorySnapshots(credentials,1)]);
  parsed={...parsed,products:validation.products,totalBrand:validation.audit.totalBrand,warnings:[...parsed.warnings,...validation.audit.mappingProblems]};
  const active=snapshots[0]??null,comparison=compareAccessoryPriceLists(active,parsed),identicalToActive=sameAccessoryPriceList(active,parsed);
  if(mode==="preview")return json({ok:true,preview:parsed,comparison,identicalToActive,audit:validation.audit,previewOnly:!production(request)});
  if(identicalToActive)return json({ok:true,noChange:true,message:"Pricelist ACC ini sama dengan data aktif. Tidak ada perubahan yang perlu disimpan.",active});
  const saved=await saveAccessorySnapshot(credentials,parsed);return json({ok:true,message:`Pricelist ACC ${parsed.fileName} berhasil dijadikan aktif.`,saved,active:{...parsed,...saved},previous:active,comparison,audit:validation.audit});
 }catch(e){console.error("Accessory Promo Board upload failed",e);return json({error:e instanceof Error?e.message:"Pricelist ACC gagal diproses."},500)}
}
