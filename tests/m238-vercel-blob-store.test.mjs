import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import {BlobError,BlobPreconditionFailedError,BlobServiceNotAvailable} from "@vercel/blob";
import ts from "typescript";
const req=createRequire(import.meta.url);
const load=p=>{const m={exports:{}};new Function("require","module","exports",ts.transpileModule(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>id==="@vercel/blob"?{BlobError,BlobPreconditionFailedError, get(){throw Error("no network")},put(){throw Error("no network")}}:req(id),m,m.exports);return m.exports};
const {VercelNativeBlobStore,vercelNativeStorageReady}=load("lib/m238-vercel-blob-store.ts");
const {PriceTicketBlobCatalog}=load("lib/price-ticket-blob-store.ts");
const {TransactionQueueStore}=load("lib/transaction-queue-store.ts");
function fixture(){
 const data=new Map();let version=0;
 const sdk={
  async get(path,opts){assert.equal(opts.access,"private");assert.equal(opts.useCache,false);assert.equal(opts.storeId,"fixture");const row=data.get(path);return row?{statusCode:200,blob:{etag:row.etag},stream:new Response(row.body).body}:null},
  async put(path,body,opts){assert.equal(opts.access,"private");assert.equal(opts.storeId,"fixture");assert.equal(opts.addRandomSuffix,false);const row=data.get(path);
   if(opts.ifMatch!==undefined&&row?.etag!==opts.ifMatch)throw new BlobPreconditionFailedError();
   if(opts.allowOverwrite===false&&row)throw new BlobError("Blob already exists");
   assert.ok(opts.allowOverwrite===false||opts.ifMatch);
   const etag=String(++version);data.set(path,{etag,body});return{pathname:path,etag};
  }
 };return{sdk,data,store:n=>new VercelNativeBlobStore(n,"fixture",sdk)}
}
test("native storage requires explicit production release and matching host; preview cannot enable it",()=>{
 const env={M238_STORAGE_MODE:"vercel-blob",M238_VERCEL_BLOB_RELEASE_READY:"1",VERCEL_ENV:"production",BLOB_STORE_ID:"fixture",VERCEL_OIDC_TOKEN:"fake"};
 assert.equal(vercelNativeStorageReady(env,"m238-dashboard.vercel.app"),true);
 for(const e of [{...env,VERCEL_ENV:"preview"},{...env,VERCEL_ENV:undefined},{...env,CONTEXT:"deploy-preview"},{...env,M238_VERCEL_BLOB_RELEASE_READY:"0"},{...env,BLOB_STORE_ID:""},{...env,M238_STORAGE_MODE:"shared"}])assert.equal(vercelNativeStorageReady(e,"m238-dashboard.vercel.app"),false);
 assert.equal(vercelNativeStorageReady(env,"m238.netlify.app"),false);
 assert.equal(vercelNativeStorageReady({...env,VERCEL_OIDC_TOKEN:undefined},"m238-dashboard.vercel.app"),true);
});
test("preserves original DOCX/PDF bytes, catalog archives and strong conditional updates",async()=>{
 const f=fixture(),store=f.store("price-ticket"),cat=new PriceTicketBlobCatalog(store);const raw=new Uint8Array([37,80,68,70,1,2]).buffer;
 await cat.importVerified({entries:[],ready:[{id:"test",version:"v1",updatedAt:"2026-12-26",pdf:raw}]});
 assert.deepEqual(await cat.readyPdf("test","v1"),new Uint8Array(raw));
 await assert.rejects(cat.importVerified({entries:[],ready:[]}),/sudah ada/);
 await cat.archive("test",true,new Set(["test"]));assert.equal((await cat.manifest()).manifest.entries.test.archived,true);
 await assert.rejects(store.setJSON("../other",{}, {onlyIfNew:true}),/Kunci/);
 assert.ok([...f.data.keys()].every(x=>x.startsWith("m238-v1/price-ticket/")));
});
test("two sessions cannot overwrite queue; no duplicate queue numbers",async()=>{
 const f=fixture(),a=new TransactionQueueStore(f.store("queue")),b=new TransactionQueueStore(f.store("queue"));
 const day="2026-12-26";const result=await Promise.all([a,b,a,b].map((s,i)=>s.update(day,d=>{const n=d.next++;d.orders.push({id:"fixture-"+i,number:n});return n})));
 assert.deepEqual(result.sort((a,b)=>a-b),[1,2,3,4]);assert.equal((await b.read(day)).queue.orders.length,4);
 const st=f.store("queue"),old=await st.getWithMetadata("day/"+day,{type:"json",consistency:"strong"});await a.update(day,d=>{d.next++});
 assert.equal((await st.setJSON("day/"+day,old.data,{onlyIfMatch:old.etag})).modified,false);
});
test("unknown or unavailable writes are not treated as ordinary CAS conflicts",async()=>{
 const f=fixture(),st=new VercelNativeBlobStore("queue","fixture",{...f.sdk,put:async()=>{throw new BlobServiceNotAvailable()}});
 await assert.rejects(st.setJSON("day/2026-12-26",{}, {onlyIfNew:true}),BlobServiceNotAvailable);
});
