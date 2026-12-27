import {PDFDocument} from "pdf-lib";
import {PRICE_TICKETS,ticketById,type PriceTicketTemplate} from "@/lib/price-ticket";
import {requireCatalog,TicketCatalogError} from "@/lib/price-ticket-catalog-store";
import {loadTicketPrices} from "@/lib/price-ticket-pricelist";
import {applyPriceOverrides} from "@/lib/price-ticket-overrides";
import {renderPriceTicketDocx,PriceTicketDocxError} from "@/lib/price-ticket-docx";
import {renderPriceTicketPdf,PriceTicketPdfError} from "@/lib/price-ticket-pdf";

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"cache-control":"private, no-store"}});
const document=(body:Uint8Array,type:string,name:string,download=false)=>new Response(Uint8Array.from(body),{headers:{"content-type":type,"content-disposition":`${download?"attachment":"inline"}; filename="${name}"`,"cache-control":"private, no-store","x-content-type-options":"nosniff","content-security-policy":"sandbox"}});
const pdfType="application/pdf",wordType="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const recoveryEnabled=(hostname:string,env=process.env)=>env.VERCEL_ENV==="production"&&!env.CONTEXT&&hostname==="m238-dashboard.vercel.app";
export async function assertRecoveryCatalogUnavailable(read=()=>requireCatalog().manifest()){
 let error:unknown;
 try{await read()}catch(e){error=e}
 if(!error)throw new TicketCatalogError("Katalog aktif dapat dibaca. Kembali ke daftar aktif; master arsip tidak boleh dipulihkan melalui mode ini.",409);
 if(error instanceof Error&&error.message==="Manifest Price Ticket tidak valid.")throw new TicketCatalogError("Manifest katalog tidak valid. Pemulihan ditahan sampai status template diverifikasi.",409);
}
const pendingTickets=()=>PRICE_TICKETS.map(t=>({...t,uploaded:false,hasPdf:true,status:"PENDING",changedCount:0,warningCount:0,slots:t.slots.map(s=>({...s,currentFullPrice:null,status:"MISSING",articles:[]}))}));
async function prices(templates?:PriceTicketTemplate[],preview=false){
 const base=await loadTicketPrices(templates);
 // Isolated synthetic change tests the mapped renderer without touching real prices.
 return preview?{...base,source:{...base.source,fileName:"PREVIEW · Simulasi harga master"},tickets:base.tickets.map(t=>t.id==="iphone-17"?applyPriceOverrides(t,t,{"256":19_999_000,"512":23_499_000}):t)}:base;
}
export async function recoveryResponse(parts:string[],search:URLSearchParams,{preview=false,hostname=""}: {preview?:boolean;hostname?:string}={}){
 try{
  if(!preview){if(!recoveryEnabled(hostname))return json({error:"Mode pemulihan belum tersedia untuk host ini."},404);await assertRecoveryCatalogUnavailable()}
  if(search.has("prices"))return json({error:"Mode pemulihan tidak menerima harga manual. Gunakan Pricelist aktif yang terverifikasi."},400);
  if(!parts.length)return json({ok:true,recovery:true,preview,tickets:pendingTickets(),canManage:false,archives:[]});
  if(parts.length===1&&parts[0]==="sync")return json({ok:true,recovery:true,preview,...await prices(undefined,preview)});
  if(parts.length===1&&parts[0]==="batch"){
   const ids=[...new Set((search.get("ids")||"").split(",").filter(Boolean))];
   if(!ids.length||ids.length>19)return json({error:"Pilih 1–19 master bawaan."},400);
   const tickets=ids.map(ticketById);
   if(tickets.some(t=>!t))return json({error:"Hanya master bawaan diizinkan."},404);
   const {tickets:resolved}=await prices(tickets as PriceTicketTemplate[],preview);
   const merged=await PDFDocument.create();
   for(const ticket of tickets){if(!ticket)continue;const result=resolved.find(r=>r.id===ticket.id)!;
    const raw=await renderPriceTicketPdf(ticket,result,{skipReadyPdf:true}),source=await PDFDocument.load(raw);
    for(const p of await merged.copyPages(source,source.getPageIndices()))merged.addPage(p);
   }
   return document(await merged.save({useObjectStreams:false}),pdfType,"price-ticket-master-pemulihan.pdf");
  }
  if(parts.length!==2||!["docx","pdf"].includes(parts[1]))return json({error:"Tidak tersedia di mode pemulihan."},404);
  const ticket=ticketById(parts[0]);if(!ticket)return json({error:"Hanya master bawaan diizinkan."},404);
  const {tickets:[resolved]}=await prices([ticket],preview);
  return parts[1]==="docx"?document(await renderPriceTicketDocx(ticket,resolved),wordType,ticket.id+(preview?"-contoh":"-pemulihan")+".docx",true):document(await renderPriceTicketPdf(ticket,resolved,{skipReadyPdf:true}),pdfType,ticket.id+(preview?"-contoh":"-pemulihan")+".pdf",search.get("download")==="1");
 }catch(error){
  const known=error instanceof TicketCatalogError||error instanceof PriceTicketDocxError||error instanceof PriceTicketPdfError;
  return json({error:known?error.message:"Harga aktif atau format cetak belum terverifikasi. Tidak ada file diterbitkan; coba lagi."},known?error.status:503);
 }
}
