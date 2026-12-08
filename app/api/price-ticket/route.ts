import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {listCatalog} from "@/lib/price-ticket-catalog-store";
import {priceTicketDatabase} from "@/lib/price-ticket-platform";

const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const session=verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return json({error:"Sesi login berakhir. Silakan login kembali."},401);
 try{
  const db=priceTicketDatabase(),catalog=await listCatalog(db);
  return json({ok:true,tickets:catalog.tickets,canManage:Boolean(db&&session.isSpv),archives:session.isSpv?catalog.archives:[]});
 }catch{
  return json({error:"Daftar template sementara tidak dapat dimuat. Coba lagi."},503);
 }
}
