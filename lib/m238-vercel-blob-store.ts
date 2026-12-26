/** Native Vercel storage for the existing M238 catalog and cashier queue.
 * Separate private store, explicit verified release, no preview/live crossover.
 */
import {get,put,BlobError,BlobPreconditionFailedError} from "@vercel/blob";
import type {SharedNamespace,ConditionalWrite} from "./m238-shared-blob-store";
const productionHost="m238-dashboard.vercel.app";
const pathPrefix="m238-v1";
type ReadOptions={consistency:"strong";type:"json"|"arrayBuffer"};
type Sdk=Pick<typeof import("@vercel/blob"),"get"|"put">;
export function vercelNativeStorageEnabled(env=process.env){
 return env.M238_STORAGE_MODE==="vercel-blob";
}
export function vercelNativeStorageReady(env=process.env,host?:string){
 return vercelNativeStorageEnabled(env)&&env.VERCEL_ENV==="production"&&
  !env.CONTEXT&&env.M238_VERCEL_BLOB_RELEASE_READY==="1"&&
  !!env.BLOB_STORE_ID&&(!host||host===productionHost);
}
export class VercelNativeBlobStore {
 private namespace:SharedNamespace;
 private storeId:string;
 private sdk:Sdk;
 constructor(namespace:SharedNamespace,storeId:string,sdk:Sdk={get,put}){
  if(!storeId)throw Error("Konfigurasi penyimpanan Vercel belum valid.");
  this.namespace=namespace;this.storeId=storeId;this.sdk=sdk;
 }
 private pathname(key:string){
  const valid=this.namespace==="price-ticket"?key==="catalog-v1"||/^sha256\/[a-f0-9]{64}$/.test(key):/^day\/\d{4}-\d{2}-\d{2}$/.test(key);
  if(!valid)throw Error("Kunci penyimpanan tidak valid.");
  return pathPrefix+"/"+this.namespace+"/"+key;
 }
 async getWithMetadata(key:string,options:ReadOptions){
  const result=await this.sdk.get(this.pathname(key),{access:"private",storeId:this.storeId,useCache:false});
  if(result===null)return null;
  if(result.statusCode!==200||!result.stream||!result.blob.etag)throw Error("Versi penyimpanan Vercel tidak valid.");
  const response=new Response(result.stream);
  return {etag:result.blob.etag,data:options.type==="json"?await response.json():await response.arrayBuffer()};
 }
 private async write(key:string,body:string|ArrayBuffer,opts:ConditionalWrite,contentType:string){
  const pathname=this.pathname(key);
  if(!("onlyIfNew" in opts)&&!opts.onlyIfMatch)throw Error("Conditional write required.");
  try{
   const result=await this.sdk.put(pathname,body,{
    access:"private",storeId:this.storeId,addRandomSuffix:false,contentType,
    ...("onlyIfNew" in opts?{allowOverwrite:false}:{ifMatch:opts.onlyIfMatch})
   });
   if(result.pathname!==pathname||!result.etag)throw Error("Hasil simpan belum terverifikasi.");
   return {modified:true};
  }catch(error){
   if(error instanceof BlobPreconditionFailedError)return {modified:false};
   // A create-only request can also produce the SDK's explicit existing-blob
   // bad-request error. Do not treat rate limits, timeouts, auth or unknown
   // network failures as retryable conflicts.
   if("onlyIfNew" in opts&&error instanceof BlobError&&
      /(?:blob|pathname|file) (?:already exists|already exist)|already exists at (?:this|the) (?:path|pathname)/i.test(error.message)){
    return {modified:false};
   }
   throw error;
  }
 }
 async set(key:string,value:ArrayBuffer,opts:{onlyIfNew:true}){return this.write(key,value,opts,"application/octet-stream")}
 async setJSON(key:string,value:unknown,opts:ConditionalWrite){return this.write(key,JSON.stringify(value),opts,"application/json")}
}
export function vercelNativeStore(namespace:SharedNamespace,host?:string){
 if(!vercelNativeStorageReady(process.env,host))throw Error("Penyimpanan Vercel belum diverifikasi.");
 // SDK obtains the short-lived OIDC token from the request context at runtime.
 return new VercelNativeBlobStore(namespace,process.env.BLOB_STORE_ID!);
}
