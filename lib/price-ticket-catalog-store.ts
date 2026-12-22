import {PRICE_TICKETS,ticketById} from "@/lib/price-ticket";
import {netlifyTicketCatalog} from "@/lib/price-ticket-netlify";
import {type PriceTicketBlobCatalog} from "@/lib/price-ticket-blob-store";

export const validTicketId=(id:string)=>/^[a-z0-9-]{1,80}$/.test(id);
export const isUploaded=(id:string)=>/^upload-[a-f0-9-]{36}$/.test(id);
export const maxTicketBytes=768*1024;
export class TicketCatalogError extends Error{constructor(message:string,readonly status:number){super(message)}}
const builtInIds=new Set(PRICE_TICKETS.map(t=>t.id));
export function requireCatalog(){
 try{return netlifyTicketCatalog();}catch{throw new TicketCatalogError("Penyimpanan template belum tersambung.",503);}
}

export async function listCatalog(db=requireCatalog()){
 const entries=Object.values((await db.manifest()).manifest.entries).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
 const archived=new Set(entries.filter(x=>x.archived).map(x=>x.id));
 const uploaded=entries.filter(x=>isUploaded(x.id)&&x.docx);
 return {
  tickets:[
   ...uploaded.filter(x=>!x.archived).map(x=>({id:x.id,title:x.title,subtitle:x.filename,uploaded:true,hasPdf:Boolean(x.pdf),previewFile:"",status:"UPLOADED" as const,changedCount:0,warningCount:0,slots:[]})),
   ...PRICE_TICKETS.filter(x=>!archived.has(x.id)).map(x=>({...x,uploaded:false,hasPdf:true,status:"PENDING" as const,changedCount:0,warningCount:0,slots:x.slots.map(s=>({...s,currentFullPrice:null,status:"MISSING" as const,articles:[]}))})),
  ],
  archives:[...PRICE_TICKETS.filter(x=>archived.has(x.id)).map(x=>({id:x.id,title:x.title})),...uploaded.filter(x=>x.archived).map(x=>({id:x.id,title:x.title}))],
 };
}
export async function activeTemplate(id:string,db=requireCatalog()){
 if(!validTicketId(id))return null;
 const row=(await db.manifest()).manifest.entries[id];
 if(row?.archived)return null;
 const builtIn=ticketById(id);
 if(builtIn)return{kind:"built-in" as const,ticket:builtIn};
 return row&&isUploaded(id)&&row.docx?{kind:"uploaded" as const,id,title:row.title,filename:row.filename,hasPdf:Boolean(row.pdf)}:null;
}
export async function uploadedBytes(id:string,kind:"docx"|"pdf",db=requireCatalog()){
 const row=(await db.manifest()).manifest.entries[id],ref=row?.[kind];
 if(!row||row.archived||!row.docx||!ref)throw new TicketCatalogError(kind==="pdf"?"PDF belum dilampirkan. Gunakan dokumen Word asli.":"File Word tidak ditemukan.",404);
 return new Uint8Array(await db.readBytes(ref));
}
export async function storeTemplate(data:{title:string;filename:string;docx:ArrayBuffer;pdf:ArrayBuffer|null;replaceId:string},db:PriceTicketBlobCatalog){
 return db.add(data,builtInIds);
}
export async function setTemplateArchived(id:string,archived:boolean,db:PriceTicketBlobCatalog){
 if(!validTicketId(id))throw new TicketCatalogError("Template tidak ditemukan.",404);
 return db.archive(id,archived,builtInIds);
}
