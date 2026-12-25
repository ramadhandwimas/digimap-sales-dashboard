/** Runtime adapter for Price Ticket and transaction queue. No live data moves
 * automatically; enable only after verified transfer and explicit cutover. */
export const sharedProductionHosts=new Set(["m238.netlify.app","m238-dashboard.vercel.app","m238-digimap-pim2-dashboard.ramadhandwimas13.workers.dev","m238.ramadhandwimas13.workers.dev"]);
export type SharedNamespace="price-ticket"|"queue";
export type ConditionalWrite={onlyIfNew:true}|{onlyIfMatch:string};
type Options={consistency:"strong";type:"json"|"arrayBuffer"};
export class SharedStorageError extends Error{
 readonly status:number;constructor(message:string,status:number){super(message);this.status=status}
}
export class SharedBlobStore {
 private origin:string;private token:string;private namespace:SharedNamespace;private request:typeof fetch;
 constructor(origin:string,token:string,namespace:SharedNamespace,request:typeof fetch=fetch){
  const u=new URL(origin);
  if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.pathname!=="/"||token.length<32)throw Error("Konfigurasi penyimpanan bersama belum valid.");
  this.origin=u.origin;this.token=token;this.namespace=namespace;this.request=request;
 }
 private url(key:string){return this.origin+"/v1/blob/"+this.namespace+"/"+encodeURIComponent(key)}
 private async send(key:string,init:RequestInit){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{return await this.request(this.url(key),{...init,signal:controller.signal,cache:"no-store",redirect:"error",headers:{authorization:"Bearer "+this.token,...init.headers}})}
  catch{throw new SharedStorageError("Penyimpanan bersama tidak dapat dihubungi.",503)}
  finally{clearTimeout(timer)}
 }
 async getWithMetadata(key:string,options:Options){
  const res=await this.send(key,{method:"GET"});
  if(res.status===404)return null;
  if(!res.ok)throw new SharedStorageError("Penyimpanan bersama gagal dibaca.",res.status);
  const etag=res.headers.get("etag");if(!etag)throw new SharedStorageError("Versi penyimpanan tidak valid.",503);
  return{etag,data:options.type==="json"?await res.json():await res.arrayBuffer()};
 }
 private async put(key:string,body:string|ArrayBuffer,opts:ConditionalWrite,contentType:string){
  const headers:Record<string,string>={"content-type":contentType};
  if("onlyIfNew" in opts)headers["if-none-match"]="*";
  else if(opts.onlyIfMatch)headers["if-match"]=opts.onlyIfMatch;
  else throw Error("Conditional write required.");
  const res=await this.send(key,{method:"PUT",headers,body});
  if(res.status===412)return{modified:false}; // a normal, verified CAS conflict
  if(!res.ok)throw new SharedStorageError("Simpan data bersama belum terverifikasi. Cek hasil sebelum mencoba lagi.",res.status);
  const json=await res.json() as {modified?:unknown};
  if(json.modified!==true)throw new SharedStorageError("Hasil simpan belum terverifikasi.",503);
  return{modified:true};
 }
 async set(key:string,value:ArrayBuffer,opts:{onlyIfNew:true}){return this.put(key,value,opts,"application/octet-stream")}
 async setJSON(key:string,value:unknown,opts:ConditionalWrite){return this.put(key,JSON.stringify(value),opts,"application/json")}
}
export function sharedStorageEnabled(env=process.env){
 return env.M238_STORAGE_MODE==="shared";
}
export function sharedStorageReady(env=process.env){
 // Credentials alone do not activate shared storage. Never use live shared
 // storage from deploy previews; Cloudflare needs an explicit opt-in as well.
 return sharedStorageEnabled(env)&&env.M238_SHARED_STORAGE_RELEASE_READY==="1"&&(!env.CONTEXT||env.CONTEXT==="production")&&(!env.VERCEL_ENV||env.VERCEL_ENV==="production")&&!!env.M238_SHARED_STORAGE_URL&&!!env.M238_SHARED_STORAGE_TOKEN;
}
export function sharedStore(namespace:SharedNamespace){
 if(!sharedStorageReady())throw Error("Migrasi penyimpanan bersama belum diverifikasi.");
 return new SharedBlobStore(process.env.M238_SHARED_STORAGE_URL!,process.env.M238_SHARED_STORAGE_TOKEN!,namespace);
}
