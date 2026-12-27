import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {acquireCopasLock,releaseCopasLock,CopasInvoiceError} from "@/lib/copas-invoice-store";
import {validVoucherMonth,planCopasVoucherCleanup,publicVoucherPlan} from "@/lib/copas-voucher-cleanup";
import {readVoucherSnapshot,removeCopasVouchers} from "@/lib/copas-voucher-store";
import {refreshDailySummaryPeriods} from "@/lib/m238-daily-summary-cache";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});
export async function POST(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return json({error:"Silakan login kembali."},401);
 if(!session.isSpv)return json({error:"Pembersihan voucher hanya untuk akun SPV."},403);
 const origin=req.headers.get("origin");if(origin&&origin!==req.nextUrl.origin)return json({error:"Asal permintaan tidak valid."},403);
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return json({error:"Koneksi Google Sheets belum tersedia."},503);
 const c={email,key},canApply=process.env.VERCEL_ENV==="production";
 let owner:string|undefined,safeToUnlock=true;
 try{
  const body=await req.json(),period=String(body.period??"");
  if(!validVoucherMonth(period)||!["check","delete"].includes(body.action))return json({error:"Pilih bulan dan aksi yang valid."},400);
  if(body.action==="delete"&&!canApply)return json({error:"Preview hanya untuk pengecekan. Data asli tidak diubah."},403);
  if(body.action==="delete"){
   if(body.confirm!==true||typeof body.planId!=="string")return json({error:"Konfirmasi penghapusan diperlukan."},400);
   owner=await acquireCopasLock(c);
  }
  const snapshot=await readVoucherSnapshot(c),plan=planCopasVoucherCleanup(snapshot.rows,period);
  if(body.action==="check")return json(publicVoucherPlan(plan,canApply&&plan.count<=1000));
  if(!plan.count||plan.planId!==body.planId||plan.count>1000)return json({error:"Daftar voucher berubah atau melebihi batas. Cek ulang sebelum menghapus."},409);
  const result=await removeCopasVouchers(c,snapshot,plan,owner!,`${session.nik} · ${session.name}`);owner=undefined;
  let warning="";
  try{await refreshDailySummaryPeriods([period],c)}catch{warning="Voucher sudah diarsipkan, tetapi ringkasan belum berhasil diperbarui. Periksa ringkasan kembali."}
  return json({ok:true,...result,count:plan.count,amount:plan.amount,warning,message:`${plan.count} baris voucher dihapus dari Data Copas dan disimpan di arsip. Penjualan lain tetap utuh.`});
 }catch(e){if(e instanceof CopasInvoiceError)safeToUnlock=e.safeToUnlock;return json({error:e instanceof CopasInvoiceError?e.message:"Pemeriksaan voucher gagal. Coba cek ulang."},e instanceof CopasInvoiceError?e.status:503)}
 finally{if(owner&&safeToUnlock)await releaseCopasLock(c,owner).catch(()=>console.warn("Voucher cleanup unlock failed"))}
}
