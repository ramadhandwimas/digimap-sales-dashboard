import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source=fs.readFileSync(new URL('../lib/google-sheets.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const fakeCrypto={subtle:{importKey:async()=>({}),sign:async()=>new Uint8Array([1,2,3]).buffer}};
function load(fetch){
 const mod={exports:{}};
 new Function('exports','fetch','crypto',js)(mod.exports,fetch,fakeCrypto);
 return mod.exports;
}
function stalled(){let started,fail;const beginning=new Promise(r=>{started=r}),promise=new Promise((_r,reject)=>{fail=reject});return {started,beginning,promise,fail};}
const email='test@example.invalid',key='AA==',id='fixture',range=['A1:A1'];
const oauth=()=>Response.json({access_token:'fixture-token'});
const rows=(v=42)=>Response.json({valueRanges:[{values:[[v]]}]});

test('a later Worker request obtains its own OAuth token even if cold request ended',async()=>{
 const first=stalled();let tokens=0;
 const sheets=load(async input=>{
  if(String(input).includes('oauth2.googleapis.com')){if(++tokens===1){first.started();return first.promise}return oauth();}
  return rows();
 });
 const cancelled=sheets.getSheetRanges(id,range,email,key).catch(e=>e);
 await first.beginning;
 assert.deepEqual(await sheets.getSheetRanges(id,range,email,key),[[[42]]]);
 first.fail(new Error('original request ended'));
 await cancelled;
 assert.equal(tokens,2);
});

test('later Worker requests do not await an earlier Sheets fetch or Response body',async()=>{
 const first=stalled(),firstMeta=stalled();let ranges=0,metas=0,tokens=0;
 const sheets=load(async input=>{
  const u=String(input);
  if(u.includes('oauth2.googleapis.com')){tokens++;return oauth();}
  if(u.includes('values:batchGet')){if(++ranges===1){first.started();return first.promise}return rows();}
  if(++metas===1){firstMeta.started();return firstMeta.promise}
  return Response.json({fixture:true});
 });
 const abandoned=sheets.getSheetRanges(id,range,email,key).catch(e=>e);
 await first.beginning;
 assert.deepEqual(await sheets.getSheetRanges(id,range,email,key),[[[42]]]);
 assert.deepEqual(await sheets.getSheetRanges(id,range,email,key),[[[42]]]);
 first.fail(new Error('original request ended'));await abandoned;
 assert.equal(ranges,2);
 const meta=sheets.sheetReadRequest(id,'?fields=sheets.properties',email,key).catch(e=>e);
 await firstMeta.beginning;
 assert.deepEqual(await (await sheets.sheetReadRequest(id,'?fields=sheets.properties',email,key)).json(),{fixture:true});
 firstMeta.fail(new Error('original request ended'));await meta;
 assert.equal(tokens,1);
 assert.equal(metas,2);
});
