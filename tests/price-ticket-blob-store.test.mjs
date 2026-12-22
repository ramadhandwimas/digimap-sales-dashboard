import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const mod={exports:{}};
new Function('require','module','exports',ts.transpileModule(fs.readFileSync(new URL('../lib/price-ticket-blob-store.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(require,mod,mod.exports);
const {PriceTicketBlobCatalog}=mod.exports;
const bytes=s=>new TextEncoder().encode(s).buffer;
class MockStore{
 map=new Map();version=0;race=false;
 async getWithMetadata(k){return this.map.has(k)?structuredClone(this.map.get(k)):null;}
 async set(k,data,{onlyIfNew}){if(onlyIfNew&&this.map.has(k))return {modified:false};this.map.set(k,{data:structuredClone(data),etag:String(++this.version)});return {modified:true};}
 async setJSON(k,data,options){
  if(this.race&&k==='catalog-v1'){this.race=false;const cur=this.map.get(k);this.map.set(k,{data:{...cur.data,ready:{...cur.data.ready}},etag:String(++this.version)});return {modified:false};}
  const existing=this.map.get(k);
  if(options.onlyIfNew&&existing||options.onlyIfMatch&&existing?.etag!==options.onlyIfMatch)return {modified:false};
  this.map.set(k,{data:structuredClone(data),etag:String(++this.version)});return {modified:true};
 }
}
const row={id:'upload-00000000-0000-0000-0000-000000000001',title:'Archived',filename:'one.docx',archived:true,updatedAt:'2026-12-01T00:00:00Z',docx:bytes('word-file'),pdf:bytes('pdf-file')};
const ready={id:'iphone',version:'v1',updatedAt:'2026-12-01T00:00:00Z',pdf:bytes('ready-pdf')};
test('migration preserves archived Word/PDF, ready PDF bytes and metadata; refuses overwrite',async()=>{
 const store=new MockStore(),catalog=new PriceTicketBlobCatalog(store);
 await assert.rejects(catalog.manifest(),/belum diverifikasi/);
 assert.deepEqual(await catalog.importVerified({entries:[row],ready:[ready]}),{entries:1,ready:1});
 const m=(await catalog.manifest()).manifest,e=m.entries[row.id];
 assert.equal(e.archived,true);assert.equal(e.filename,row.filename);
 assert.deepEqual(await catalog.readBytes(e.docx),row.docx);assert.deepEqual(await catalog.readBytes(e.pdf),row.pdf);
 assert.deepEqual(await catalog.readyPdf('iphone','v1'),new Uint8Array(ready.pdf));assert.equal(await catalog.readyPdf('iphone','v2'),null);
 await assert.rejects(catalog.importVerified({entries:[],ready:[]}),/tidak ditimpa/);
});
test('replace uses a single CAS for archive and new entry and retries on conflict',async()=>{
 const store=new MockStore(),catalog=new PriceTicketBlobCatalog(store);await catalog.importVerified({entries:[],ready:[]});
 store.race=true;const id=await catalog.add({title:'New',filename:'new.docx',docx:bytes('master'),pdf:null,replaceId:'iphone'},new Set(['iphone']));
 const m=(await catalog.manifest()).manifest;assert.equal(m.entries.iphone.archived,true);assert.equal(m.entries[id].archived,false);
 await assert.rejects(catalog.add({title:'Second',filename:'next.docx',docx:bytes('new master'),pdf:null,replaceId:'iphone'},new Set(['iphone'])),/tidak aktif/);
});
test('hash verification detects bad blob before showing it as valid',async()=>{
 const store=new MockStore(),catalog=new PriceTicketBlobCatalog(store);await catalog.importVerified({entries:[row],ready:[]});
 const e=(await catalog.manifest()).manifest.entries[row.id];store.map.get(e.docx.key).data=bytes('corrupt');
 await assert.rejects(catalog.readBytes(e.docx),/belum cocok/);
});
