import {createHash} from "node:crypto";
import {readOriginalTicket} from "@/lib/price-ticket-platform";
import {netlifyTicketCatalog} from "@/lib/price-ticket-netlify";
import {monthly,ticketMonthly,type PriceTicketTemplate,type TicketSlotResult,type TicketSyncResult} from "@/lib/price-ticket";

export async function readyPdfName(ticket:PriceTicketTemplate,result:TicketSyncResult){
 const master=await readOriginalTicket("master",ticket.masterFile);
 const slots=(result.slots as TicketSlotResult[]).map(slot=>[slot.id,slot.oldFullPrice,slot.oldMonthlyPrice??monthly(slot.oldFullPrice),slot.currentFullPrice,slot.status,ticketMonthly(ticket,slot.currentFullPrice??0)]);
 const digest=createHash("sha256").update(master).update(JSON.stringify(["print-v1",ticket.id,slots])).digest("hex");
 return `${ticket.id}-${digest.slice(0,24)}`;
}

export async function findReadyPdf(ticketId:string,name:string){
 return netlifyTicketCatalog().readyPdf(ticketId,name);
}
