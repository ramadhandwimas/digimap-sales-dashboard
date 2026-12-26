import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {getStore} from "@netlify/blobs";
import {priceTicketRequestHostname} from "@/lib/price-ticket-platform";
import {sharedStorageEnabled,sharedStore,sharedProductionHosts} from "@/lib/m238-shared-blob-store";
import {vercelNativeStorageEnabled,vercelNativeStore} from "@/lib/m238-vercel-blob-store";
import {PriceTicketBlobCatalog,type AtomicBlobStore} from "@/lib/price-ticket-blob-store";

// A production-only flag must be set in Netlify Functions, not in a public env
// variable or a branch preview. Missing context fails closed instead of
// silently dropping archived or uploaded templates.
// Preview lists only repository-bundled masters. No uploaded/archived/live entries,
// credentials, or write path can cross this read-only store boundary.
export function netlifyTicketCatalog(){
 if(isLoginDesignPreview()){
  const previewStore:AtomicBlobStore={
   async getWithMetadata(key){return key==="catalog-v1"?{etag:"preview-readonly",data:{schema:1,entries:{},ready:{}}}:null},
   async set(){throw Error("Preview tidak dapat menyimpan file.")},
   async setJSON(){throw Error("Preview tidak dapat mengubah katalog.")},
  };
  return new PriceTicketBlobCatalog(previewStore);
 }
 if(vercelNativeStorageEnabled())return new PriceTicketBlobCatalog(vercelNativeStore("price-ticket",priceTicketRequestHostname()));
 // The existing Netlify default stays unchanged until verified shared cutover.
 if(sharedStorageEnabled()){
  const host=priceTicketRequestHostname();
  if(host&&!sharedProductionHosts.has(host))throw Error("Preview tidak dapat membaca penyimpanan production.");
  return new PriceTicketBlobCatalog(sharedStore("price-ticket"));
 }
 if(process.env.M238_NETLIFY_RELEASE_READY!=="1"||process.env.CONTEXT&&process.env.CONTEXT!=="production")
  throw new Error("Penyimpanan Price Ticket Netlify belum diverifikasi.");
 const store=getStore({name:"m238-price-ticket-v1",region:"ap-southeast-1",consistency:"strong"});
 return new PriceTicketBlobCatalog(store as unknown as AtomicBlobStore);
}
