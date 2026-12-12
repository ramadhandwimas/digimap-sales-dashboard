import {NextRequest,NextResponse} from "next/server";
import {PDFDocument} from "pdf-lib";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {activeTemplate,TicketCatalogError,uploadedBytes} from "@/lib/price-ticket-catalog-store";
import {loadTicketPrices} from "@/lib/price-ticket-pricelist";
import {applyPriceOverrides,parsePriceOverrides} from "@/lib/price-ticket-overrides";
import {resolvePriceTickets} from "@/lib/price-ticket";
import {PriceTicketPdfError,renderPriceTicketPdf} from "@/lib/price-ticket-pdf";

export const runtime="nodejs";
export const maxDuration=300;

export async function GET(request:NextRequest){
  if(!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401});
  const ids=[...new Set((request.nextUrl.searchParams.get("ids")||"").split(",").map(item=>item.trim()).filter(Boolean))];
  let manualByTicket:Record<string,string>={};
  try{manualByTicket=JSON.parse(request.nextUrl.searchParams.get("prices")||"{}") as Record<string,string>}catch{return NextResponse.json({error:"Harga manual multiple tidak valid."},{status:400})}
  if(!manualByTicket||Array.isArray(manualByTicket)||typeof manualByTicket!=="object")return NextResponse.json({error:"Harga manual multiple tidak valid."},{status:400});
  if(!ids.length)return NextResponse.json({error:"Pilih minimal satu Price Ticket."},{status:400});
  if(ids.length>30)return NextResponse.json({error:"Maksimal 30 Price Ticket per cetak."},{status:400});
  try{
    const tickets=await Promise.all(ids.map(id=>activeTemplate(id)));
    if(tickets.some(item=>!item))throw new TicketCatalogError("Ada template yang sudah tidak aktif. Muat ulang daftar.",404);
    const standard=tickets.flatMap(item=>item?.kind==="built-in"?[item.ticket]:[]);
    const overrides=new Map(standard.map(template=>[template.id,parsePriceOverrides(Object.hasOwn(manualByTicket,template.id)&&typeof manualByTicket[template.id]==="string"?manualByTicket[template.id]:null)]));
    const automatic=standard.filter(template=>!template.slots.every(slot=>Object.hasOwn(overrides.get(template.id)!,slot.id)));
    const priceById=new Map((automatic.length?(await loadTicketPrices(automatic,true)).tickets:[]).map(result=>[result.id,result]));
    const merged=await PDFDocument.create();
    for(const ticket of tickets){
      if(!ticket)continue;
      const bytes=ticket.kind==="uploaded"?await uploadedBytes(ticket.id,"pdf"):await renderPriceTicketPdf(ticket.ticket,applyPriceOverrides(ticket.ticket,priceById.get(ticket.ticket.id)??resolvePriceTickets([],[ticket.ticket])[0],overrides.get(ticket.ticket.id)!));
      const source=await PDFDocument.load(bytes);
      const pages=await merged.copyPages(source,source.getPageIndices());
      for(const page of pages)merged.addPage(page);
    }
    const bytes=await merged.save({useObjectStreams:false});
    return new NextResponse(Buffer.from(bytes),{headers:{"content-type":"application/pdf","content-disposition":"inline; filename=price-ticket-multiple.pdf","cache-control":"no-store"}});
  }catch(error){
    const known=error instanceof PriceTicketPdfError||error instanceof TicketCatalogError;
    return NextResponse.json({error:known?error.message:"Gabungan Price Ticket gagal dibuat. Coba cetak per file."},{status:known?error.status:503});
  }
}
