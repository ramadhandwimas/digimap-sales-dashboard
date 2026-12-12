import {MASTER_ID} from "@/lib/accessory-pricelist-store";
import {getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {promoSnapshotRanges} from "@/lib/promo-snapshot-ranges";
import type {PromoProduct} from "@/lib/promo-board-parser";
import {resolvePriceTickets,type PriceTicketTemplate} from "@/lib/price-ticket";
import {applyPriceOverrides,parsePriceOverrides} from "@/lib/price-ticket-overrides";

const str=(value:unknown)=>String(value??"").trim();
const config=()=>({email:process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key:process.env.GOOGLE_PRIVATE_KEY});

export async function loadTicketPrices(templates?:PriceTicketTemplate[],fresh=false){
 const read=fresh?getSheetRangesFresh:getSheetRanges;
 const {email,key}=config();
 if(!email||!key)throw new Error("Koneksi Pricelist Device belum tersedia.");
 const [meta]=await read(MASTER_ID,["'Promo Price Lists'!A2:D"],email,key);
 const latest=meta.reduce<unknown[]|undefined>((latest,row)=>str(row[0])&&(!latest||str(row[3])>str(latest[3]))?row:latest,undefined);
 if(!latest)throw new Error("Belum ada Pricelist Device aktif.");
 const id=str(latest[0]);
 const [ids]=await read(MASTER_ID,["'Promo Products'!A2:A"],email,key);
 const ranges=promoSnapshotRanges(ids,new Set([id]),"Promo Products","F");
 if(!ranges.length)throw new Error("Data Pricelist Device belum lengkap.");
 const rows=(await read(MASTER_ID,ranges,email,key)).flat();
 const products=rows.filter(row=>str(row[0])===id).map(row=>({
  sapArticle:str(row[1]),sapDescription:str(row[2]),category:str(row[3]),section:str(row[4]),normalPrice:Number(row[5])||0,
 } as PromoProduct));
 return {source:{fileName:str(latest[1]),priceListDate:str(latest[2])||null,uploadedAt:str(latest[3])},tickets:resolvePriceTickets(products,templates)};
}
export async function resolveTicketForOutput(ticket:PriceTicketTemplate,manual:string|null,fresh=false){
 const overrides=parsePriceOverrides(manual);
 // A fully supplied manual ticket need not wait on an unavailable price source.
 if(ticket.slots.every(slot=>Object.hasOwn(overrides,slot.id)))return applyPriceOverrides(ticket,resolvePriceTickets([],[ticket])[0],overrides);
 const {tickets:[resolved]}=await loadTicketPrices([ticket],fresh);
 return applyPriceOverrides(ticket,resolved,overrides);
}
