import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

const read=file=>readFile(new URL(`../${file}`,import.meta.url),"utf8");
const code=ts.transpileModule(await read("lib/m238-client-cache.ts"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
function runtime(indexedDB,localStorage={getItem:()=>null,setItem(){}}){
 const calls=[];
 const exports={};
 vm.runInNewContext(code,{exports,setTimeout,clearTimeout,URL,URLSearchParams,AbortController,
  DOMException,performance,process:{env:{NODE_ENV:"production"}},navigator:{onLine:true},indexedDB,
  window:{localStorage,location:{origin:"https://m238.example"}},console,
  fetch:async(url,opts)=>{calls.push({url,opts});return new Response('{"source":"network"}')},
 });
 return {calls,...exports};
}
const period="/api/daily-fast?date=2026-12-17";
test("a disk cache that never opens cannot stall Sales; simultaneous loads share one fetch",async()=>{
 const app=runtime({open:()=>({})});
 const before=performance.now();
 const pending=[app.cachedJson(period,60000,false,{persist:false}),app.cachedJson(period,60000,false,{persist:false})];
 const timeout=AbortSignal.timeout(800);
 const data=await Promise.race([Promise.all(pending),new Promise((_,reject)=>timeout.addEventListener("abort",()=>reject(Error("menu still waiting"))))]);
 assert.ok(performance.now()-before<800);
 assert.deepEqual(data.map(x=>x.source),["network","network"]);
 assert.equal(app.calls.length,1);
});
test("disk transaction that never returns falls through and releases its connection",async()=>{
 let closed=0;
 const app=runtime({open:()=>{const request={result:{
  close(){closed++},transaction(){return {objectStore:()=>({get:()=>({})})}},
 }};queueMicrotask(()=>request.onsuccess());return request}});
 assert.equal((await app.cachedJson(period,60000,false,{persist:false})).source,"network");
 assert.equal(closed,1);
});
test("healthy exact-period disk cache still works and refresh fetches new data",async()=>{
 const fresh={data:{source:"disk"},at:Date.now(),ttl:60000};
 const app=runtime({open:()=>{const open={result:{
  close(){},transaction(){return {objectStore:()=>({get:()=>{const request={result:fresh};queueMicrotask(()=>request.onsuccess());return request}})}},
 }};queueMicrotask(()=>open.onsuccess());return open}});
 const seen=[];
 await app.swrJson(period,60000,(d)=>seen.push(d.source),{persist:false});
 assert.deepEqual(seen,["disk"]);
 assert.equal(app.calls.length,0);
 await app.swrJson(period+"&refresh=1",60000,(d)=>seen.push(d.source),{force:true,persist:false});
 assert.deepEqual(seen,["disk","disk","network"]);
 assert.equal(app.calls[0].url,period+"&refresh=1");
});
test("unavailable local and disk storage do not prevent loading",async()=>{
 const fail=()=>{throw new DOMException("Storage unavailable","SecurityError")};
 const app=runtime({open:fail},{getItem:fail,setItem:fail});
 assert.equal((await app.cachedJson(period,60000)).source,"network");
});
test("only standalone mode gets lighter default animation; install and icon remain intact",async()=>{
 const [component,manifest,layout]=await Promise.all([read("components/mobile-dashboard-app.tsx"),read("app/manifest.ts"),read("app/layout.tsx")]);
 assert.match(component,/matchMedia\("\(display-mode: standalone\)"\)/);
 assert.match(component,/standalone\?"minimal":"smooth"/);
 assert.match(component,/getItem\("m238-motion-preset"\)\|\|defaultMotion/);
 assert.match(manifest,/display:"standalone"/);
 assert.match(layout,/digimap-home-180\.png/);
});
