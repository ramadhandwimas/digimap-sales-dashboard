import handler from "vinext/server/app-router-entry";
import {ticketPlatform,type TicketDatabase} from "./lib/price-ticket-platform";

type Env=NonNullable<Parameters<typeof handler.fetch>[1]>&{PRICE_TICKET_DB?:TicketDatabase};
export default{
 fetch(request:Request,env:Env,ctx:Parameters<typeof handler.fetch>[2]){
  if(new URL(request.url).pathname.startsWith("/api/price-ticket"))
   return ticketPlatform.run({...env,requestHostname:new URL(request.url).hostname},()=>handler.fetch(request,env,ctx));
  return handler.fetch(request,env,ctx);
 }
};
