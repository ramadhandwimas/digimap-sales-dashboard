import {PRICE_TICKETS,ticketById} from "@/lib/price-ticket";
import {priceTicketDatabase,type TicketDatabase} from "@/lib/price-ticket-platform";

type Row={id:string;title:string;filename:string;archived:number;hasPdf:number};
const meta="id,title,filename,archived,pdf IS NOT NULL AS hasPdf";
export const validTicketId=(id:string)=>/^[a-z0-9-]{1,80}$/.test(id);
export const isUploaded=(id:string)=>/^upload-[a-f0-9-]{36}$/.test(id);
export const maxTicketBytes=768*1024;
export class TicketCatalogError extends Error{constructor(message:string,readonly status:number){super(message)}}
export function requireCatalog(){
 const db=priceTicketDatabase();
 if(!db)throw new TicketCatalogError("Penyimpanan template belum tersambung.",503);
 return db;
}

export async function listCatalog(db=priceTicketDatabase()){
 const entries=db?(await db.prepare(`SELECT ${meta} FROM price_ticket_entries ORDER BY updated_at DESC`).all<Row>()).results:[];
 const archived=new Set(entries.filter(x=>x.archived).map(x=>x.id));
 const uploaded=entries.filter(x=>isUploaded(x.id));
 return {
  tickets:[
   ...uploaded.filter(x=>!x.archived).map(x=>({id:x.id,title:x.title,subtitle:x.filename,uploaded:true,hasPdf:Boolean(x.hasPdf),previewFile:"",status:"UPLOADED" as const,changedCount:0,warningCount:0,slots:[]})),
   ...PRICE_TICKETS.filter(x=>!archived.has(x.id)).map(x=>({...x,uploaded:false,hasPdf:true,status:"PENDING" as const,changedCount:0,warningCount:0,slots:x.slots.map(s=>({...s,currentFullPrice:null,status:"MISSING" as const,articles:[]}))})),
  ],
  archives:[...PRICE_TICKETS.filter(x=>archived.has(x.id)).map(x=>({id:x.id,title:x.title})),...uploaded.filter(x=>x.archived).map(x=>({id:x.id,title:x.title}))],
 };
}

export async function activeTemplate(id:string,db=priceTicketDatabase()){
 if(!validTicketId(id))return null;
 const row=db?await db.prepare(`SELECT ${meta} FROM price_ticket_entries WHERE id=?`).bind(id).first<Row>():null;
 if(row?.archived)return null;
 const builtIn=ticketById(id);
 if(builtIn)return{kind:"built-in" as const,ticket:builtIn};
 return row&&isUploaded(id)?{kind:"uploaded" as const,id,title:row.title,filename:row.filename,hasPdf:Boolean(row.hasPdf)}:null;
}

export async function uploadedBytes(id:string,kind:"docx"|"pdf",db=requireCatalog()){
 const row=await db.prepare(`SELECT ${kind} AS data FROM price_ticket_entries WHERE id=? AND archived=0 AND docx IS NOT NULL`).bind(id).first<{data:number[]|ArrayBuffer|null}>();
 if(!row?.data)throw new TicketCatalogError(kind==="pdf"?"PDF belum dilampirkan. Gunakan dokumen Word asli.":"File Word tidak ditemukan.",404);
 return new Uint8Array(row.data);
}

export async function storeTemplate(data:{title:string;filename:string;docx:ArrayBuffer;pdf:ArrayBuffer|null;replaceId:string},db:TicketDatabase){
 const {title,filename,docx,pdf,replaceId}=data,id=`upload-${crypto.randomUUID()}`,at=new Date().toISOString();
 if(!replaceId){
  await db.prepare("INSERT INTO price_ticket_entries (id,title,filename,docx,pdf,updated_at) VALUES (?,?,?,?,?,?)").bind(id,title,filename,docx,pdf,at).run();
  return id;
 }
 if(!await activeTemplate(replaceId,db))throw new TicketCatalogError("Template lama sudah tidak aktif. Muat ulang daftar.",409);
 const [insert]=await db.batch([
  db.prepare("INSERT INTO price_ticket_entries (id,title,filename,docx,pdf,updated_at) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM price_ticket_entries WHERE id=? AND archived=1)").bind(id,title,filename,docx,pdf,at,replaceId),
  db.prepare("INSERT INTO price_ticket_entries (id,archived,updated_at) SELECT ?,1,? WHERE EXISTS (SELECT 1 FROM price_ticket_entries WHERE id=?) ON CONFLICT(id) DO UPDATE SET archived=1,updated_at=excluded.updated_at").bind(replaceId,at,id),
 ]);
 if(!insert.meta.changes)throw new TicketCatalogError("Template lama sudah berubah. Muat ulang daftar.",409);
 return id;
}

export async function setTemplateArchived(id:string,archived:boolean,db:TicketDatabase){
 if(!validTicketId(id))throw new TicketCatalogError("Template tidak ditemukan.",404);
 const at=new Date().toISOString();
 if(ticketById(id)){
  await db.prepare("INSERT INTO price_ticket_entries (id,archived,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET archived=excluded.archived,updated_at=excluded.updated_at").bind(id,Number(archived),at).run();
 }else if(isUploaded(id)){
  const changed=await db.prepare("UPDATE price_ticket_entries SET archived=?,updated_at=? WHERE id=? AND docx IS NOT NULL").bind(Number(archived),at,id).run();
  if(!changed.meta.changes)throw new TicketCatalogError("Template tidak ditemukan.",404);
 }else throw new TicketCatalogError("Template tidak ditemukan.",404);
}
