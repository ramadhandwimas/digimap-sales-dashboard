import {createHash,randomUUID} from "node:crypto";

export type TicketBlobRef={key:string;sha256:string;size:number};
export type TicketBlobEntry={id:string;title:string;filename:string;archived:boolean;updatedAt:string;docx:TicketBlobRef|null;pdf:TicketBlobRef|null};
export type ReadyBlobEntry={id:string;version:string;updatedAt:string;pdf:TicketBlobRef};
export type TicketBlobManifest={schema:1;entries:Record<string,TicketBlobEntry>;ready:Record<string,ReadyBlobEntry>};
export interface AtomicBlobStore{
 getWithMetadata(key:string,options:{consistency:"strong";type:"json"|"arrayBuffer"}):Promise<{data:unknown;etag:string}|null>;
 set(key:string,value:ArrayBuffer,options:{onlyIfNew:true}):Promise<{modified:boolean}>;
 setJSON(key:string,value:TicketBlobManifest,options:{onlyIfNew:true}|{onlyIfMatch:string}):Promise<{modified:boolean}>;
}
const manifestKey="catalog-v1";
export const sha256=(bytes:ArrayBuffer)=>createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
const blank=():TicketBlobManifest=>({schema:1,entries:{},ready:{}});
export function validateManifest(value:unknown):TicketBlobManifest{
 const data=value as Partial<TicketBlobManifest>|null;
 if(!data||data.schema!==1||!data.entries||!data.ready)throw new Error("Manifest Price Ticket tidak valid.");
 return data as TicketBlobManifest;
}
export class PriceTicketBlobCatalog{
 constructor(readonly store:AtomicBlobStore){}
 async manifest(){
  const r=await this.store.getWithMetadata(manifestKey,{type:"json",consistency:"strong"});
  if(!r)throw new Error("Migrasi Price Ticket belum diverifikasi.");
  return {manifest:validateManifest(r.data),etag:r.etag};
 }
 async putBytes(bytes:ArrayBuffer):Promise<TicketBlobRef>{
  const hash=sha256(bytes),key="sha256/"+hash;
  await this.store.set(key,bytes,{onlyIfNew:true});
  const ref={key,sha256:hash,size:bytes.byteLength};
  await this.readBytes(ref);
  return ref;
 }
 async readBytes(ref:TicketBlobRef){
  const row=await this.store.getWithMetadata(ref.key,{type:"arrayBuffer",consistency:"strong"});
  if(!(row?.data instanceof ArrayBuffer)||row.data.byteLength!==ref.size||sha256(row.data)!==ref.sha256)throw new Error("File Price Ticket belum cocok dengan arsip.");
  return row.data;
 }
 async update(mutator:(m:TicketBlobManifest)=>void){
  for(let n=0;n<5;n++){
   const old=await this.manifest();const next=structuredClone(old.manifest);mutator(next);
   if((await this.store.setJSON(manifestKey,next,{onlyIfMatch:old.etag})).modified)return;
  }
  throw new Error("Katalog berubah bersamaan. Muat ulang sebelum mencoba lagi.");
 }
 async add(data:{title:string;filename:string;docx:ArrayBuffer;pdf:ArrayBuffer|null;replaceId:string},builtInIds:ReadonlySet<string>){
  const id="upload-"+randomUUID(),updatedAt=new Date().toISOString();
  const [docx,pdf]=await Promise.all([this.putBytes(data.docx),data.pdf?this.putBytes(data.pdf):null]);
  await this.update(m=>{
   if(data.replaceId){
    const current=m.entries[data.replaceId];
    if(current?.archived||(!current&&!builtInIds.has(data.replaceId))||(current&&!current.docx&&!builtInIds.has(data.replaceId)))throw new Error("Template lama tidak aktif.");
    m.entries[data.replaceId]={...(current??{id:data.replaceId,title:"",filename:"",docx:null,pdf:null}),archived:true,updatedAt};
   }
   m.entries[id]={id,title:data.title,filename:data.filename,docx,pdf,archived:false,updatedAt};
  });
  return id;
 }
 async archive(id:string,archived:boolean,builtInIds:ReadonlySet<string>){
  await this.update(m=>{
   const row=m.entries[id];if((!row&&!builtInIds.has(id))||(row&&!row.docx&&!builtInIds.has(id)))throw new Error("Template tidak ditemukan.");
   m.entries[id]={...(row??{id,title:"",filename:"",docx:null,pdf:null}),archived,updatedAt:new Date().toISOString()};
  });
 }
 async readyPdf(id:string,version:string){
  const row=(await this.manifest()).manifest.ready[id];return row?.version===version?new Uint8Array(await this.readBytes(row.pdf)):null;
 }
 async saveReady(id:string,version:string,bytes:ArrayBuffer){
  const pdf=await this.putBytes(bytes);
  await this.update(m=>{if(m.entries[id]?.archived)throw new Error("Master sudah diarsipkan.");m.ready[id]={id,version,pdf,updatedAt:new Date().toISOString()}});
 }
 // Initial migration is deliberately create-only. A second export cannot overwrite active data.
 async importVerified(data:{entries:Array<Omit<TicketBlobEntry,"docx"|"pdf">&{docx:ArrayBuffer|null;pdf:ArrayBuffer|null}>;ready:Array<Omit<ReadyBlobEntry,"pdf">&{pdf:ArrayBuffer}>}){
  if(await this.store.getWithMetadata(manifestKey,{type:"json",consistency:"strong"}))throw new Error("Katalog tujuan sudah ada; tidak ditimpa.");
  const m=blank();
  for(const e of data.entries){
   if(!/^[a-z0-9-]{1,80}$/.test(e.id)||Object.hasOwn(m.entries,e.id))throw new Error("ID sumber tidak valid atau duplikat.");
   const docx=e.docx?await this.putBytes(e.docx):null,pdf=e.pdf?await this.putBytes(e.pdf):null;
   m.entries[e.id]={...e,docx,pdf};
  }
  for(const e of data.ready){
   if(!/^[a-z0-9-]{1,80}$/.test(e.id)||Object.hasOwn(m.ready,e.id))throw new Error("ID PDF siap cetak tidak valid atau duplikat.");
   m.ready[e.id]={...e,pdf:await this.putBytes(e.pdf)};
  }
  if(!(await this.store.setJSON(manifestKey,m,{onlyIfNew:true})).modified)throw new Error("Katalog tujuan sudah dibuat; tidak ditimpa.");
  const actual=(await this.manifest()).manifest;
  if(JSON.stringify(actual)!==JSON.stringify(m))throw new Error("Manifest tujuan tidak cocok.");
  for(const e of Object.values(actual.entries))for(const ref of [e.docx,e.pdf])if(ref)await this.readBytes(ref);
  for(const e of Object.values(actual.ready))await this.readBytes(e.pdf);
  return {entries:Object.keys(actual.entries).length,ready:Object.keys(actual.ready).length};
 }
}
