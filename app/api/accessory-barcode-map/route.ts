import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {MASTER_ID} from "@/lib/accessory-pricelist-store";
import {appendSheetValues,ensureSheet,getSheetRangesFresh} from "@/lib/google-sheets";

import {isPromoProduction} from "@/lib/promo-partial-upload";

// Netlify is M238 production. Previously it read the isolated Preview tab,
// leaving confirmed store barcode associations invisible on the live app.
const isProduction=(request:NextRequest)=>isPromoProduction(request.nextUrl.hostname);
const tabFor=(request:NextRequest)=>isProduction(request)?"ACC Barcode Map":"ACC Barcode Map Preview";
const HEADERS=["Barcode","SAP Article","Updated At","Updated By"];
const headers={"cache-control":"no-store"};
const clean=(value:unknown)=>String(value??"").trim().toUpperCase().replace(/[\s\u200b-\u200d\ufeff]/g,"");

function authorize(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return {error:"Sesi login berakhir.",status:401} as const;
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return {error:"Koneksi penyimpanan belum tersedia.",status:503} as const;
 return {session,email,key};
}

async function readMap(tab:string,email:string,key:string){
 const map:Record<string,string>={};
 try{
  const[rows]=await getSheetRangesFresh(MASTER_ID,[`'${tab}'!A2:B`],email,key);
  for(const row of rows??[]){const barcode=clean(row[0]),article=String(row[1]??"").trim().toUpperCase();if(/^(?:\d{8}|\d{12,14})$/.test(barcode)&&article)map[barcode]=article}
 }catch(error){if(!(error instanceof Error)||error.message!=="Google Sheets gagal (400)")throw error;} // An unused mapping tab is created only by the first confirmed association.
 return map;
}

export async function GET(req:NextRequest){try{
 const auth=authorize(req);if("error"in auth)return NextResponse.json({error:auth.error},{status:auth.status,headers});
 return NextResponse.json({map:await readMap(tabFor(req),auth.email,auth.key),isolated:!isProduction(req)},{headers});
 }catch{return NextResponse.json({error:"Daftar barcode belum dapat dibaca."},{status:503,headers})}}

export async function POST(req:NextRequest){try{
 const auth=authorize(req);if("error"in auth)return NextResponse.json({error:auth.error},{status:auth.status,headers});
 if(req.headers.get("origin")&&req.headers.get("origin")!==req.nextUrl.origin)return NextResponse.json({error:"Permintaan tidak diizinkan."},{status:403,headers});
 const body=await req.json().catch(()=>null),barcode=clean(body?.barcode),sapArticle=String(body?.sapArticle??"").trim().toUpperCase();
 if(!/^(?:\d{8}|\d{12,14})$/.test(barcode)||!/^[A-Z0-9][A-Z0-9._/ -]{0,79}$/.test(sapArticle))return NextResponse.json({error:"UPC/EAN atau SAP Article tidak valid."},{status:400,headers});
 const tab=tabFor(req);
 const map=await readMap(tab,auth.email,auth.key),key=barcode.length===8?barcode:barcode.replace(/^0+(?=\d)/,"");
 const existing=Object.entries(map).filter(([code])=>(code.length===8?code:code.replace(/^0+(?=\d)/,""))===key).map(([,value])=>value);
 if(existing.some(value=>value!==sapArticle))return NextResponse.json({error:"UPC sudah terhubung ke SAP lain. Periksa label kemasan atau hubungi SPV."},{status:409,headers});
 if(existing.includes(sapArticle))return NextResponse.json({barcode,sapArticle,isolated:!isProduction(req)},{headers});
 await ensureSheet(MASTER_ID,tab,HEADERS,auth.email,auth.key);
 await appendSheetValues(MASTER_ID,`'${tab}'!A:D`,[[barcode,sapArticle,new Date().toISOString(),auth.session.name]],auth.email,auth.key,"RAW");
 return NextResponse.json({barcode,sapArticle,isolated:!isProduction(req)},{headers});
 }catch{return NextResponse.json({error:"Mapping barcode belum berhasil disimpan."},{status:503,headers})}}
