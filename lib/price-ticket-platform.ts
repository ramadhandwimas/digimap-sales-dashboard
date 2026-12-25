import {AsyncLocalStorage} from "node:async_hooks";
import {readFile} from "node:fs/promises";
import path from "node:path";

export interface TicketStatement{
 bind(...values:(string|ArrayBuffer|number|null)[]):TicketStatement;
 all<T>():Promise<{results:T[]}>;
 first<T>():Promise<T|null>;
 run():Promise<{meta:{changes:number}}>;
}
export interface TicketDatabase{
 prepare(sql:string):TicketStatement;
 batch(statements:TicketStatement[]):Promise<{meta:{changes:number}}[]>;
}
type PriceTicketEnv={requestHostname?:string;PRICE_TICKET_DB?:TicketDatabase;ASSETS?:{fetch(request:Request):Response|Promise<Response>}};
export const ticketPlatform=new AsyncLocalStorage<PriceTicketEnv>();
export const priceTicketDatabase=()=>ticketPlatform.getStore()?.PRICE_TICKET_DB;
export const priceTicketRequestHostname=()=>ticketPlatform.getStore()?.requestHostname;

export async function readOriginalTicket(folder:"master"|"pdf",name:string):Promise<Buffer>{
 if(!/^[a-z0-9-]+\.(?:docx|pdf)$/.test(name))throw new Error("File master tidak valid.");
 const assets=ticketPlatform.getStore()?.ASSETS;
 if(!assets)return readFile(path.join(process.cwd(),"public","price-tickets",folder,name));
 const response=await assets.fetch(new Request(`https://assets.invalid/price-tickets/${folder}/${name}`));
 if(!response.ok)throw new Error("File master tidak ditemukan.");
 return Buffer.from(await response.arrayBuffer());
}
