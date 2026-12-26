import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {listCatalog,requireCatalog} from "@/lib/price-ticket-catalog-store";

const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const session=verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
 if(!session)return json({error:"Sesi login berakhir. Silakan login kembali."},401);
 try{
  const db=requireCatalog(),catalog=await listCatalog(db);
  const preview=isLoginDesignPreview();
  return json({ok:true,preview,tickets:catalog.tickets,canManage:!preview&&Boolean(db&&session.isSpv),archives:!preview&&session.isSpv?catalog.archives:[]});
 }catch{
  return json({error:"Daftar template sementara tidak dapat dimuat. Coba lagi."},503);
 }
}
