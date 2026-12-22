import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {MAX_PRICELIST_BYTES} from "@/lib/accessory-pricelist";
import {parseVasPricelist,planVasPricelist} from "@/lib/vas-pricelist";
import {acquireImportLock,commitMaster,ImportError,readMaster,releaseImportLock} from "@/lib/accessory-pricelist-store";

export const runtime="nodejs";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});

export async function POST(request:NextRequest){
 const session=verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return json({error:"Sesi login berakhir."},401);
 if(!session.isSpv||request.headers.get("origin")!==request.nextUrl.origin)return json({error:"Upload VAS khusus SPV dari dashboard."},403);
 if(Number(request.headers.get("content-length"))>MAX_PRICELIST_BYTES+65536)return json({error:"Ukuran file maksimal 4 MB."},413);
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return json({error:"Koneksi Master belum tersedia."},503);
 const creds={email,key};
 let lock:string|undefined,commit=false;
 try{
  const form=await request.formData(),mode=form.get("mode"),file=form.get("file");
  if(!(file instanceof File)||!file.size||!/\.xlsx?$/i.test(file.name)||(mode!=="preview"&&mode!=="import"))return json({error:"Pilih file Provider & Protection dalam format Excel."},400);
  if(file.size>MAX_PRICELIST_BYTES)return json({error:"Ukuran file maksimal 4 MB."},413);
  let parsed:ReturnType<typeof parseVasPricelist>;
  try{parsed=parseVasPricelist(await file.arrayBuffer())}catch(e){return json({error:e instanceof Error?e.message:"File tidak bisa dibaca."},422)}
  if(mode==="import")lock=await acquireImportLock(creds);
  const snapshot=await readMaster(creds),plan=planVasPricelist(parsed,snapshot.master);
  const planId=createHash("sha256").update(JSON.stringify(plan)).digest("hex");
  const count=(status:string)=>plan.entries.filter(r=>r.status===status).length;
  const result={planId,total:plan.entries.length,newCount:count("new"),existing:count("existing"),reviewCount:count("review"),entries:plan.entries.slice(0,600),skipped:plan.skipped,duplicates:plan.duplicates};
  if(mode==="preview")return json({ok:true,...result});
  if(form.get("planId")!==planId)return json({error:"Hasil cek berubah. Periksa lagi sebelum menyimpan.",...result},409);
  if(plan.entries.length>600)return json({error:"Pecah workbook agar semua artikel bisa diperiksa sebelum disimpan."},422);
  if(!plan.rows.length)return json({ok:true,imported:0,...result});
  commit=true;
  await commitMaster(creds,snapshot,plan.rows,lock!);
  lock=undefined;
  return json({ok:true,imported:plan.rows.length,...result});
 }catch(e){
  if(e instanceof ImportError&&e.safeToUnlock)commit=false;
  return json({error:e instanceof ImportError?e.message:commit?"Simpan belum terkonfirmasi. Cek ulang sebelum mencoba lagi.":e instanceof Error?e.message:"Belum bisa membaca Master."},e instanceof ImportError?e.status:503);
 }finally{if(lock&&!commit)await releaseImportLock(creds,lock).catch(()=>console.warn("VAS pricelist lock cleanup failed"))}
}
