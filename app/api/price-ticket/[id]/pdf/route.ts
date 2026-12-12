import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {PriceTicketPdfError,renderPriceTicketPdf} from "@/lib/price-ticket-pdf";
import {activeTemplate,TicketCatalogError,uploadedBytes} from "@/lib/price-ticket-catalog-store";
import {resolveTicketForOutput} from "@/lib/price-ticket-pricelist";

export const runtime="nodejs";
export const maxDuration=180;

export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 if(!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401});
 try{
  const {id}=await params,entry=await activeTemplate(id);
  if(!entry)throw new TicketCatalogError("Master Price Ticket tidak aktif atau tidak ditemukan.",404);
  const bytes=entry.kind==="uploaded"?await uploadedBytes(id,"pdf"):await renderPriceTicketPdf(entry.ticket,await resolveTicketForOutput(entry.ticket,request.nextUrl.searchParams.get("prices"),true));
  const disposition=request.nextUrl.searchParams.get("download")==="1"?"attachment":"inline";
  return new NextResponse(Uint8Array.from(bytes),{headers:{"content-type":"application/pdf","content-disposition":`${disposition}; filename="${id}.pdf"`,"cache-control":"private, no-store","x-content-type-options":"nosniff","content-security-policy":"sandbox"}});
 }catch(error){
  const known=error instanceof PriceTicketPdfError||error instanceof TicketCatalogError;
  return NextResponse.json({error:known?error.message:"PDF Price Ticket belum dapat dibuat. Coba lagi atau periksa harga."},{status:known?error.status:503});
 }
}
