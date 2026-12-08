import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {loadTicketPrices} from "@/lib/price-ticket-pricelist";

const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 if(!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))return json({error:"Sesi login berakhir."},401);
 try{return json({ok:true,...await loadTicketPrices()})}
 catch{return json({error:"Harga otomatis belum bisa dimuat. Daftar template tetap tersedia."},503)}
}
