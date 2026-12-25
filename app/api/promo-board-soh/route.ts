import {NextResponse} from "next/server";
import {readPromoSoh} from "@/lib/promo-board-soh";
export async function GET(){
 const e=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,k=process.env.GOOGLE_PRIVATE_KEY;
 if(!e||!k)return NextResponse.json({error:"Google Sheets belum dikonfigurasi"},{status:503});
 try{return NextResponse.json(await readPromoSoh(e,k),{headers:{"Cache-Control":"no-store"}})}
 catch(err){return NextResponse.json({error:err instanceof Error?err.message:"Gagal membaca SOH untuk Promo Board"},{status:500})}
}
