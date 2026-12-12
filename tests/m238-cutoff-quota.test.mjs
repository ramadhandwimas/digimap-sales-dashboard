import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const require=createRequire(import.meta.url),credentials={email:"fixture",key:"fixture"};
const code=ts.transpileModule(fs.readFileSync(new URL("../lib/copas-invoice-store.ts",import.meta.url),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
function load(outcomes){
 const calls=[],waits=[],m={exports:{}};
 new Function("require","module","exports","setTimeout",code)(id=>{
  if(id==="./google-sheets")return {sheetRequestOnce:async(_sheet,path,_email,_key,init)=>{calls.push({path,body:JSON.parse(init.body)});const result=outcomes.shift();if(result instanceof Error)throw result;return new Response(null,{status:result??500})}};
  if(id==="./m238-lock-diagnostics")return {assessRejectedLock:async(_label,_key,status)=>({message:`Rejected ${status}`,status})};
  if(id==="./copas-invoices")return {};
  return require(id);
 },m,m.exports,(fn,ms)=>{waits.push(ms);queueMicrotask(fn)});
 return {...m.exports,calls,waits};
}
test("Cut Off waits after explicit lock quota rejection and reuses the exact same owner",async()=>{
 const s=load([429,429,200]);const owner=await s.acquireCopasLock(credentials,true);
 assert.equal(s.calls.length,3);
 assert.equal(s.calls[0].body.requests[0].createDeveloperMetadata.developerMetadata.metadataValue,owner);
 assert.deepEqual(s.calls.map(c=>c.body),Array(3).fill(s.calls[0].body));
 assert.ok(s.waits[1]>s.waits[0]);
});
test("Cut Off never retries a conflict or an uncertain lock request",async()=>{
 for(const outcome of [409,503,new Error("response lost")]){
  const s=load([outcome,200]);await assert.rejects(s.acquireCopasLock(credentials,true));assert.equal(s.calls.length,1);
 }
});
test("Cut Off appends only after an explicit quota rejection and stops after success",async()=>{
 const s=load([429,200]);await s.appendCutoffRowsOnce(credentials,"'Data Copas'!A:Q",[[12,"invoice"]]);
 assert.equal(s.calls.length,2);assert.deepEqual(s.calls[0],s.calls[1]);
});
test("Cut Off keeps the lock and does not replay an unconfirmed append",async()=>{
 for(const outcome of [408,503,new Error("response lost")]){
  const s=load([429,outcome,200]);await assert.rejects(s.appendCutoffRowsOnce(credentials,"'Data Copas'!A:Q",[[12,"invoice"]]),e=>e.safeToUnlock===false);assert.equal(s.calls.length,2);
 }
});
test("A sustained quota error stops retrying within one minute and performs no append",async()=>{
 const s=load(Array(12).fill(429));await assert.rejects(s.appendCutoffRowsOnce(credentials,"'Data Copas'!A:Q",[[12,"invoice"]]),e=>e.safeToUnlock===true);assert.equal(s.calls.length,7);assert.ok(s.waits.reduce((sum,ms)=>sum+ms,0)<=65000);
});
test("Release is retried on quota rejection but scoped to the acquiring owner",async()=>{
 const s=load([429,200]);await s.releaseCopasLock(credentials,"exact-owner");
 assert.equal(s.calls.length,2);assert.deepEqual(s.calls[1],s.calls[0]);
 assert.equal(s.calls[0].body.requests[0].deleteDeveloperMetadata.dataFilter.developerMetadataLookup.metadataValue,"exact-owner");
});
