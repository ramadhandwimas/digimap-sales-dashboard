import {readOriginalTicket} from "@/lib/price-ticket-platform";
import type {PriceTicketTemplate,TicketSyncResult} from "@/lib/price-ticket";
import {renderPriceTicketDocx} from "@/lib/price-ticket-docx";
import {CloudConvertError,convertDocxToPdf} from "@/lib/cloudconvert-docx";

export class PriceTicketPdfError extends Error{
  constructor(message:string,public status=409){super(message)}
}

export async function renderPriceTicketPdf(ticket:PriceTicketTemplate,resolved:TicketSyncResult){
  if(resolved.status==="BLOCKED")throw new PriceTicketPdfError("PDF diblokir karena ada SKU yang belum ditemukan atau memiliki harga konflik. Periksa status sinkronisasi lebih dulu.");
  if(!resolved.changedCount)return readOriginalTicket("pdf",ticket.pdfFile);
  try{
    const docx=await renderPriceTicketDocx(ticket,resolved);
    return await convertDocxToPdf(docx,`${ticket.id}.docx`);
  }catch(error){
    if(error instanceof CloudConvertError)throw new PriceTicketPdfError(error.message,error.status);
    throw error;
  }
}
