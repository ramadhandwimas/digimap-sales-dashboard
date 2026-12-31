import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {isStoreSpv} from "@/lib/spv-access";
import {getSheetRangesFresh,sheetReadRequest,sheetRequestOnce} from "@/lib/google-sheets";
import {monthlyDailyTargets} from "@/lib/daily-target-plan";
import {TARGET_CONFIG_RANGE,targetEntry,targetWrite,validateStoreTarget,validTargetMonth} from "@/lib/m238-monthly-target-editor";

const ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"cache-control":"private, no-store"}});
async function authorize(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return {error:"Sesi login berakhir.",status:401} as const;
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return {error:"Koneksi Google Sheets belum tersedia.",status:503} as const;
 if(!await isStoreSpv(session.nik,email,key))return {error:"Hanya SPV M238 yang dapat mengatur target toko.",status:403} as const;
 return {email,key};
}
async function config(email:string,key:string){const [rows=[]]=await getSheetRangesFresh(ID,[TARGET_CONFIG_RANGE],email,key);return rows}
export async function GET(req:NextRequest){try{
 const auth=await authorize(req);if("error" in auth)return json({error:auth.error},auth.status);
 const period=req.nextUrl.searchParams.get("period")||"";
 if(!validTargetMonth(period))return json({error:"Periode tidak valid."},400);
 const rows=await config(auth.email,auth.key);
 try{return json(targetEntry(rows,period))}catch(e){return json({error:e instanceof Error?e.message:"Bulan belum tersedia."},409)}
 }catch{return json({error:"Target belum berhasil dimuat. Coba lagi."},503)}}
export async function POST(req:NextRequest){try{
 const auth=await authorize(req);if("error" in auth)return json({error:auth.error},auth.status);
 if(req.headers.get("origin")&&req.headers.get("origin")!==req.nextUrl.origin)return json({error:"Permintaan tidak diizinkan."},403);
 const body=await req.json().catch(()=>null),period=body?.period;
 if(typeof period!=="string"||!validTargetMonth(period)||typeof body.revision!=="string")return json({error:"Periode atau versi data tidak valid."},400);
 let target;try{target=validateStoreTarget(body.amount,body.accessories,body.vas)}catch(e){return json({error:e instanceof Error?e.message:"Nominal tidak valid."},400)}
 const rows=await config(auth.email,auth.key);let entry;
 try{entry=targetEntry(rows,period)}catch(e){return json({error:e instanceof Error?e.message:"Baris target tidak valid."},409)}
 if(entry.revision!==body.revision)return json({error:"Target sudah berubah sejak dibuka. Muat ulang sebelum menyimpan."},409);
 const write=targetWrite(entry,target);
 // Read formulas immediately before writing. Existing month labels are never changed.
 const range=encodeURIComponent(write.range),formula=await sheetReadRequest(ID,`/values/${range}?valueRenderOption=FORMULA`,auth.email,auth.key);
 if(!formula.ok)return json({error:"Baris tujuan belum dapat diverifikasi."},503);
 const prior:unknown[]=(await formula.json()).values?.[0]??[];
 if(prior.some(v=>typeof v==="string"&&v.startsWith("="))||(!entry.existing&&prior.some(v=>String(v??"").trim()!=="")))return json({error:"Baris tujuan berisi formula atau data lain. Target tidak diubah."},409);
 // Validate with the original daily weighting algorithm before touching Config.
 const proposed=rows.map(r=>r.slice());while(proposed.length<entry.row)proposed.push([]);
 const row=proposed[entry.row-1];row[16]=entry.month;row[17]=target.amount;row[18]=target.device;row[19]=target.accessories;row[20]=target.vas;
 try{monthlyDailyTargets(proposed,period)}catch(e){return json({error:e instanceof Error?e.message:"Bobot target tidak valid."},400)}
 const response=await sheetRequestOnce(ID,`/values/${range}?valueInputOption=RAW`,auth.email,auth.key,{method:"PUT",body:JSON.stringify({range:write.range,majorDimension:"ROWS",values:write.values})});
 if(!response.ok)return json({error:"Google Sheets belum mengonfirmasi penyimpanan. Muat ulang untuk memeriksa sebelum mencoba lagi."},503);
 const verified=targetEntry(await config(auth.email,auth.key),period);
 if(Object.keys(target).some(k=>verified.targets[k as keyof typeof target]!==target[k as keyof typeof target]))return json({error:"Target belum terverifikasi. Muat ulang sebelum mencoba lagi."},503);
 return json(verified);
 }catch{return json({error:"Penyimpanan belum terverifikasi. Muat ulang target sebelum mencoba lagi."},503)}}
