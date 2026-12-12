import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {PriceTicketDocxError,renderPriceTicketDocx} from "@/lib/price-ticket-docx";
import {activeTemplate,TicketCatalogError,uploadedBytes} from "@/lib/price-ticket-catalog-store";
import {resolveTicketForOutput} from "@/lib/price-ticket-pricelist";

import {readyPdfName} from "@/lib/price-ticket-ready-pdf";

export const runtime="nodejs";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 if(!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401});
 try{
  const {id}=await params,entry=await activeTemplate(id);
  if(!entry)throw new TicketCatalogError("Master Price Ticket tidak aktif atau tidak ditemukan.",404);
  let bytes:Uint8Array,filename=`${id}.docx`;
  if(entry.kind==="uploaded"){bytes=await uploadedBytes(id,"docx");filename=entry.filename}
  else{
   const resolved=await resolveTicketForOutput(entry.ticket,request.nextUrl.searchParams.get("prices"),true);
   bytes=await renderPriceTicketDocx(entry.ticket,resolved);
   filename=resolved.changedCount&&!request.nextUrl.searchParams.get("prices")?`${await readyPdfName(entry.ticket,resolved)}.docx`:`${id}${resolved.changedCount?"-update":""}.docx`;
  }
  return new NextResponse(Uint8Array.from(bytes),{headers:{
   "content-type":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
   "content-disposition":`attachment; filename="price-ticket.docx"; filename*=UTF-8''${encodeURIComponent(filename.replace(/[\uD800-\uDFFF]/g,""))}`,
   "cache-control":"private, no-store","x-content-type-options":"nosniff",
  }});
 }catch(error){
  const known=error instanceof PriceTicketDocxError||error instanceof TicketCatalogError;
  return NextResponse.json({error:known?error.message:"Word Price Ticket belum dapat dibuat. Coba lagi atau periksa harga."},{status:known?error.status:503});
 }
}
