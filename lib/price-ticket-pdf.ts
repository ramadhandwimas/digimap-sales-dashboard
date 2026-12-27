import {readOriginalTicket} from "@/lib/price-ticket-platform";
import type {PriceTicketTemplate,TicketSyncResult} from "@/lib/price-ticket";
import {findReadyPdf,readyPdfName} from "@/lib/price-ticket-ready-pdf";

import {renderIphone17Pdf,renderMappedTicketPdf} from "@/lib/price-ticket-iphone17-pdf";

export class PriceTicketPdfError extends Error{
  constructor(message:string,public status=409){super(message)}
}

export async function renderPriceTicketPdf(ticket:PriceTicketTemplate,resolved:TicketSyncResult,{skipReadyPdf=false}:{skipReadyPdf?:boolean}={}){
  if(resolved.status==="BLOCKED")throw new PriceTicketPdfError("PDF diblokir karena ada SKU yang belum ditemukan atau memiliki harga konflik. Periksa status sinkronisasi lebih dulu.");
  if(!resolved.changedCount)return readOriginalTicket("pdf",ticket.pdfFile);
  const ready=skipReadyPdf?null:await findReadyPdf(ticket.id,await readyPdfName(ticket,resolved));
  if(ready)return ready;
  const live=ticket.id==="iphone-17"?await renderIphone17Pdf(ticket,resolved):await renderMappedTicketPdf(ticket,resolved);
  if(live)return live;
  throw new PriceTicketPdfError(`PDF harga terbaru untuk ${ticket.title} belum tersedia. Unduh Word terbaru atau minta SPV lampirkan PDF siap cetak.`);
}
