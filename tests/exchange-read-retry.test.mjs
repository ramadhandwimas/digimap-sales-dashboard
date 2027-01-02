import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {generateKeyPairSync} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
function load(file,resolve=require){const mod={exports:{}},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;new Function('require','module','exports',code)(resolve,mod,mod.exports);return mod.exports}
const privateKey=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'});
test('exchange metadata GET retries temporary failures, keeps concurrent reads independent and refreshes on the next call',async()=>{const fetch=globalThis.fetch,timer=globalThis.setTimeout;let metadataCalls=0;globalThis.setTimeout=fn=>{queueMicrotask(fn);return 0};globalThis.fetch=async url=>{if(String(url).includes('oauth2'))return Response.json({access_token:'fixture-token'});metadataCalls++;return metadataCalls===1?new Response('',{status:429}):Response.json({sheets:[{properties:{title:'RAW SalesPerson'}}]})};try{const sheets=load('lib/google-sheets.ts');const responses=await Promise.all([sheets.sheetReadRequest('test','?fields=sheets.properties','fixture',privateKey),sheets.sheetReadRequest('test','?fields=sheets.properties','fixture',privateKey)]);assert.equal(metadataCalls,3);for(const response of responses)assert.equal((await response.json()).sheets[0].properties.title,'RAW SalesPerson');await sheets.sheetReadRequest('test','?fields=sheets.properties','fixture',privateKey);assert.equal(metadataCalls,4)}finally{globalThis.fetch=fetch;globalThis.setTimeout=timer}});
test('permanent read failures are not retried and writes still execute only once',async()=>{const fetch=globalThis.fetch;let calls=0;globalThis.fetch=async url=>String(url).includes('oauth2')?Response.json({access_token:'fixture-token'}):(calls++,new Response('',{status:403}));try{const sheets=load('lib/google-sheets.ts');assert.equal((await sheets.sheetReadRequest('test','?fields=sheets.properties','fixture',privateKey)).status,403);assert.equal(calls,1);globalThis.fetch=async()=>{calls++;return new Response('',{status:503})};assert.equal((await sheets.sheetRequestOnce('test',':batchUpdate','fixture',privateKey,{method:'POST',body:'{}'})).status,503);assert.equal(calls,2)}finally{globalThis.fetch=fetch}});
test('an unavailable exchange source stops reporting instead of using an empty exchange ledger',async()=>{class SourceError extends Error{}const store=load('lib/exchange-archive-store.ts',name=>name==='./google-sheets'?{sheetReadRequest:async()=>new Response('',{status:429})}:name==='./copas-invoice-store'?{COPAS_ID:'test',CopasInvoiceError:SourceError}:name==='./exchange-archive'?{}:require(name));await assert.rejects(store.readExchangeHistory({email:'fixture',key:'fixture'}),/Google Sheets 429/)});

test('Vercel reuses a warm in-flight read and stops immediately on an explicit read quota rejection',async()=>{
 const previous=process.env.VERCEL,previousFetch=globalThis.fetch;process.env.VERCEL='1';let calls=0,quota=false;
 globalThis.fetch=async url=>{if(String(url).includes('oauth2'))return Response.json({access_token:'fixture-token'});calls++;return quota?new Response('',{status:429}):Response.json({valueRanges:[{values:[['ok']]}]})};
 try{
  const sheets=load('lib/google-sheets.ts');assert.equal(sheets.canShareNetlifyReads(),true);
  const reads=await Promise.all([sheets.getSheetRanges('fixture',['A1'],'fixture',privateKey),sheets.getSheetRanges('fixture',['A1'],'fixture',privateKey)]);
  assert.deepEqual(reads,[[[['ok']]],[[['ok']]]]);assert.equal(calls,1);
  quota=true;
  await assert.rejects(sheets.getSheetRanges('fixture',['A2'],'fixture',privateKey,false,true),/429/);
  await assert.rejects(sheets.getSheetRanges('fixture',['A2'],'fixture',privateKey,false,true),/429/);
  assert.equal(calls,2);
 }finally{globalThis.fetch=previousFetch;if(previous===undefined)delete process.env.VERCEL;else process.env.VERCEL=previous}
});
