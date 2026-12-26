import {readActivePromoCatalog} from "@/lib/promo-board-store";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {PRICE_TICKETS,resolvePriceTickets,type PriceTicketTemplate,type TicketSyncResult} from "@/lib/price-ticket";
import {applyPriceOverrides,parsePriceOverrides} from "@/lib/price-ticket-overrides";

export async function loadTicketPrices(templates?:PriceTicketTemplate[]){
 if(isLoginDesignPreview()){
  // Historical master amounts for format checks only, never current prices.
  const tickets:TicketSyncResult[]=(templates??PRICE_TICKETS).map(template=>({...template,status:"CURRENT",changedCount:0,warningCount:0,slots:template.slots.map(slot=>({...slot,status:"CURRENT",currentFullPrice:slot.oldFullPrice,articles:[]}))}));
  return {source:{id:"preview-master",fileName:"PREVIEW · Harga contoh dari master",priceListDate:null,uploadedAt:""},tickets};
 }
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)throw new Error("Koneksi Pricelist Device belum tersedia.");
 const active=await readActivePromoCatalog({email,key});
 if(!active)throw new Error("Belum ada Pricelist Device aktif.");
 return {source:{id:active.id,fileName:active.fileName,priceListDate:active.priceListDate,uploadedAt:active.uploadedAt},tickets:resolvePriceTickets(active.products,templates)};
}
export async function resolveTicketForOutput(ticket:PriceTicketTemplate,manual:string|null){
 const overrides=parsePriceOverrides(manual);
 // A fully supplied manual ticket need not wait on an unavailable price source.
 if(ticket.slots.every(slot=>Object.hasOwn(overrides,slot.id)))return applyPriceOverrides(ticket,resolvePriceTickets([],[ticket])[0],overrides);
 const {tickets:[resolved]}=await loadTicketPrices([ticket]);
 return applyPriceOverrides(ticket,resolved,overrides);
}
