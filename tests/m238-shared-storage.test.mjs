import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import ts from "typescript";
import {Miniflare} from "miniflare";
const req=createRequire(import.meta.url),src=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
function load(p,mocks={}){const m={exports:{}};new Function("require","module","exports",ts.transpileModule(src(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>mocks[id]??req(id),m,m.exports);return m.exports}
const {SharedBlobStore,sharedStorageEnabled,sharedStorageReady}=load("lib/m238-shared-blob-store.ts");
const {PriceTicketBlobCatalog}=load("lib/price-ticket-blob-store.ts");
const {TransactionQueueStore}=load("lib/transaction-queue-store.ts");
const SECRET="fixture-only-secret-for-shared-storage-test";
const worker=ts.transpileModule(src("shared-storage-worker/index.ts"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const fixture=async(writes="1")=>{
 const mf=new Miniflare({modules:true,script:worker,compatibilityDate:"2025-05-22",d1Databases:["M238_SHARED_DB"],bindings:{M238_GATEWAY_TOKEN:SECRET,M238_SHARED_WRITES:writes}});
 const db=await mf.getD1Database("M238_SHARED_DB");
 await db.batch(src("shared-storage-worker/schema.sql").split(";").map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
 const fetcher=(url,init)=>mf.dispatchFetch(url,init);
 return{mf,fetcher,price:new SharedBlobStore("https://fixture.invalid",SECRET,"price-ticket",fetcher),queue:new SharedBlobStore("https://fixture.invalid",SECRET,"queue",fetcher)}
};
test("production shared activation fails closed; Netlify and preview stay on current default",()=>{
 assert.equal(sharedStorageEnabled({}),false);
 const env={M238_STORAGE_MODE:"shared",M238_SHARED_STORAGE_RELEASE_READY:"1",M238_SHARED_STORAGE_URL:"https://fixture.invalid",M238_SHARED_STORAGE_TOKEN:SECRET,VERCEL_ENV:"production"};
 assert.equal(sharedStorageReady(env),true);
 for(const v of [{...env,VERCEL_ENV:"preview"},{...env,CONTEXT:"deploy-preview"},{...env,M238_SHARED_STORAGE_RELEASE_READY:"0"},{...env,M238_SHARED_STORAGE_TOKEN:""}])assert.equal(sharedStorageReady(v),false);
});
test("real local D1 gateway preserves document bytes and immutable hash; queue CAS handles concurrent cross-host writers",async()=>{
 const f=await fixture();
 try{
  let raw=new Uint8Array(768*1024);for(let i=0;i<raw.length;i++)raw[i]=(i*13)%251;
  const cat=new PriceTicketBlobCatalog(f.price),master={schema:1,entries:{},ready:{}};
  assert.equal((await f.price.setJSON("catalog-v1",master,{onlyIfNew:true})).modified,true);
  const ref=await cat.putBytes(raw.buffer);assert.equal(ref.size,raw.length);assert.equal(ref.sha256,createHash("sha256").update(raw).digest("hex"));
  assert.deepEqual(new Uint8Array(await cat.readBytes(ref)),raw);
  assert.equal((await f.price.set(ref.key,raw.buffer,{onlyIfNew:true})).modified,false);
  const db2=new SharedBlobStore("https://fixture.invalid",SECRET,"queue",f.fetcher);
  const a=new TransactionQueueStore(f.queue),b=new TransactionQueueStore(db2);
  let ids=await Promise.all([a,b,a,b].map((q,i)=>q.update("2026-12-25",day=>{const n=day.next++;day.orders.push({id:"fixture-"+i,number:"A-"+n});return n})));
  assert.deepEqual(ids.sort((a,b)=>a-b),[1,2,3,4]);assert.equal((await b.read("2026-12-25")).queue.orders.length,4);
  const old=await f.queue.getWithMetadata("day/2026-12-25",{type:"json",consistency:"strong"});
  let big={version:1,next:5,orders:[{fixture:"x".repeat(400000)}]};
  assert.equal((await f.queue.setJSON("day/2026-12-25",big,{onlyIfMatch:old.etag})).modified,true);
  assert.equal((await db2.setJSON("day/2026-12-25",old.data,{onlyIfMatch:old.etag})).modified,false);
  assert.deepEqual((await db2.getWithMetadata("day/2026-12-25",{type:"json",consistency:"strong"})).data,big);
  const small={version:1,next:6,orders:[]},fresh=await f.queue.getWithMetadata("day/2026-12-25",{type:"json",consistency:"strong"});
  assert.equal((await f.queue.setJSON("day/2026-12-25",small,{onlyIfMatch:fresh.etag})).modified,true);
  assert.deepEqual((await db2.getWithMetadata("day/2026-12-25",{type:"json",consistency:"strong"})).data,small);
  let response=await f.fetcher("https://fixture.invalid/v1/blob/queue/day%2F2026-12-25");assert.equal(response.status,401);
  response=await f.fetcher("https://fixture.invalid/v1/blob/queue/day%2F2026-12-25",{method:"DELETE",headers:{authorization:"Bearer "+SECRET}});assert.equal(response.status,405);
  response=await f.fetcher("https://fixture.invalid/v1/blob/queue/day%2F2026-12-25",{method:"PUT",body:JSON.stringify(small),headers:{authorization:"Bearer "+SECRET}});assert.equal(response.status,428);
  response=await f.fetcher("https://fixture.invalid/v1/blob/price-ticket/catalog-v1",{headers:{authorization:"Bearer "+SECRET}});assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"private, no-store");
 }finally{await f.mf.dispose()}
});
test("gateway write-disabled state rejects upload; not mistaken for CAS conflict",async()=>{
 const f=await fixture("0");try{await assert.rejects(f.queue.setJSON("day/2026-12-25",{version:1,next:1,orders:[]},{onlyIfNew:true}),e=>e.status===403);assert.equal(await f.queue.getWithMetadata("day/2026-12-25",{type:"json",consistency:"strong"}),null)}finally{await f.mf.dispose()}
});
test("migration audit reads fixture data and create-only copy preserves archived catalog and queue",async()=>{
 // Import through native TypeScript stripping on Node >=22.13.
 const {migratePortable}=await import("../scripts/migrate-portable-storage.mjs");
 const raw=Uint8Array.from([1,3,5,7]).buffer,sha=createHash("sha256").update(new Uint8Array(raw)).digest("hex"),ref={sha256:sha,key:"sha256/"+sha,size:4};
 const manifest={schema:1,entries:{"upload-fixture":{id:"upload-fixture",title:"archived test",archived:true,docx:ref,pdf:null}},ready:{}};
 const srcState={version:1,next:2,orders:[{id:"fixture",member:"••••1234",status:"completed"}]};
 function fake(data){return{getWithMetadata:async k=>data[k]??null,async *list(){yield{blobs:Object.entries(data).filter(([k])=>k.startsWith("day/")).map(([key,o])=>({key,etag:o.etag}))}}}}
 const tickets=fake({"catalog-v1":{etag:"c1",data:manifest},[ref.key]:{etag:"p1",data:raw}}),queue=fake({"day/2026-12-25":{etag:"q1",data:srcState}});
 const audit=await migratePortable({tickets,queue});assert.equal(audit.verifiedFiles,1);assert.equal(audit.queueOrders,1);assert.equal(audit.mode,"read-only-audit");
 await assert.rejects(migratePortable({tickets,queue,apply:true}),/frozen/);
 const f=await fixture();try{
 const result=await migratePortable({tickets,queue,ticketTarget:f.price,queueTarget:f.queue,apply:true,sourceFrozen:true});assert.equal(result.mode,"verified-copy");
 assert.deepEqual((await f.price.getWithMetadata("catalog-v1",{type:"json",consistency:"strong"})).data,manifest);
 assert.deepEqual((await f.queue.getWithMetadata("day/2026-12-25",{type:"json",consistency:"strong"})).data,srcState);
 assert.equal((await migratePortable({tickets,queue,ticketTarget:f.price,queueTarget:f.queue,apply:true,sourceFrozen:true})).mode,"verified-copy");
 const divergent=fake({"day/2026-12-25":{etag:"q2",data:{...srcState,next:3}}});
 await assert.rejects(migratePortable({tickets,queue:divergent,ticketTarget:f.price,queueTarget:f.queue,apply:true,sourceFrozen:true}),/different content/);
 }finally{await f.mf.dispose()}
});
