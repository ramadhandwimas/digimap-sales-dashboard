import {getStore} from "@netlify/blobs";
import {PriceTicketBlobCatalog,type AtomicBlobStore} from "@/lib/price-ticket-blob-store";

// A production-only flag must be set in Netlify Functions, not in a public env
// variable or a branch preview. Missing context fails closed instead of
// silently dropping archived or uploaded templates.
export function netlifyTicketCatalog(){
 if(process.env.M238_NETLIFY_RELEASE_READY!=="1"||process.env.CONTEXT&&process.env.CONTEXT!=="production")
  throw new Error("Penyimpanan Price Ticket Netlify belum diverifikasi.");
 const store=getStore({name:"m238-price-ticket-v1",region:"ap-southeast-1",consistency:"strong"});
 return new PriceTicketBlobCatalog(store as unknown as AtomicBlobStore);
}
