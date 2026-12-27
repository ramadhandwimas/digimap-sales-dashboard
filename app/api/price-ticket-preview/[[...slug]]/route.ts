import {masterManagementPost} from "@/lib/price-ticket-master-management";
import {NextRequest,NextResponse} from "next/server";
import {PDFDocument} from "pdf-lib";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {ticketById, type PriceTicketTemplate} from "@/lib/price-ticket";
import {loadTicketPrices} from "@/lib/price-ticket-pricelist";
import {applyPriceOverrides,parsePriceOverrides} from "@/lib/price-ticket-overrides";
import {renderPriceTicketPdf,PriceTicketPdfError} from "@/lib/price-ticket-pdf";
import {renderPriceTicketDocx,PriceTicketDocxError} from "@/lib/price-ticket-docx";
import {fixedResponse} from "@/lib/price-ticket-fixed";
import {recoveryResponse} from "@/lib/price-ticket-recovery";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const bytes=(body:Uint8Array,mime:string,filename:string,download=false)=>new NextResponse(Uint8Array.from(body),{headers:{"content-type":mime,"content-disposition":(download?"attachment":"inline")+'; filename="'+filename+'"',"cache-control":"no-store","x-content-type-options":"nosniff","content-security-policy":"sandbox"}});
const pdfType="application/pdf";
const wordType="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
// One historical master is simulated as repriced so reviewers can check the
// exact updated format without a live spreadsheet.
const sampleChanges={"256":19_999_000,"512":23_499_000};
async function demoPrices(){
 const baseline=await loadTicketPrices();
 return {...baseline,source:{...baseline.source,fileName:"PREVIEW · Simulasi update Pricelist"},tickets:baseline.tickets.map(t=>t.id==="iphone-17"?applyPriceOverrides(t,t,sampleChanges):t)};
}
async function resolveDemoTicket(ticket:PriceTicketTemplate,manual:string|null){
 const {tickets:[base]}=await loadTicketPrices([ticket]);
 return applyPriceOverrides(ticket,base,{...(ticket.id==="iphone-17"?sampleChanges:{}),...parsePriceOverrides(manual)});
}
// Public *preview-only*, built-in immutable master files and illustrative prices.
// No catalog upload, archive, ready-PDF mutation, staff or customer data.
export async function GET(request:NextRequest,{params}:{params:Promise<{slug?:string[]}>}){
 if(!isLoginDesignPreview())return json({error:"Not found"},404);
 const parts=(await params).slug??[],search=request.nextUrl.searchParams;
 if(parts[0]==="fixed")return fixedResponse(parts.slice(1),search,{preview:true,hostname:request.nextUrl.hostname});
 if(parts[0]==="recovery")return recoveryResponse(parts.slice(1),search,{preview:true});
 try{
  if(!parts.length){const {tickets}=await demoPrices();return json({ok:true,preview:true,tickets,canManage:false,archives:[]})}
  if(parts.length===1&&parts[0]==="sync")return json({ok:true,preview:true,...await demoPrices()});
  if(parts.length===1&&parts[0]==="batch"){
   const ids=[...new Set((search.get("ids")||"").split(",").filter(Boolean))];
   if(!ids.length||ids.length>19)return json({error:"Pilih 1–19 master contoh."},400);
   const manual=JSON.parse(search.get("prices")||"{}");
   if(!manual||typeof manual!=="object"||Array.isArray(manual))return json({error:"Harga manual tidak valid."},400);
   const merged=await PDFDocument.create();
   for(const id of ids){
    const ticket=ticketById(id);if(!ticket)return json({error:"Master contoh tidak ditemukan."},404);
    const input=Object.hasOwn(manual,id)&&typeof manual[id]==="string"?manual[id]:null;
    const raw=await renderPriceTicketPdf(ticket,await resolveDemoTicket(ticket,input));const source=await PDFDocument.load(raw);
    for(const p of await merged.copyPages(source,source.getPageIndices()))merged.addPage(p);
   }
   return bytes(await merged.save({useObjectStreams:false}),pdfType,"price-ticket-contoh.pdf");
  }
  if(parts.length!==2||(parts[1]!=="pdf"&&parts[1]!=="docx"))return json({error:"Not found"},404);
  const ticket=ticketById(parts[0]);if(!ticket)return json({error:"Master contoh tidak ditemukan."},404);
  const resolved=await resolveDemoTicket(ticket,search.get("prices"));
  if(parts[1]==="docx")return bytes(await renderPriceTicketDocx(ticket,resolved),wordType,ticket.id+"-contoh.docx",true);
  return bytes(await renderPriceTicketPdf(ticket,resolved),pdfType,ticket.id+"-contoh.pdf",search.get("download")==="1");
 }catch(error){const known=error instanceof PriceTicketPdfError||error instanceof PriceTicketDocxError;return json({error:known?error.message:"File contoh belum dapat dibuat. Coba lagi."},known?error.status:400)}
}

export async function POST(request:NextRequest,{params}:{params:Promise<{slug?:string[]}>}){
 if(!isLoginDesignPreview()||request.headers.get("origin")!==request.nextUrl.origin)return json({error:"Not found"},404);
 const parts=(await params).slug??[];if(parts.join("/")!=="fixed/masters")return json({error:"Not found"},404);
 try{return masterManagementPost(await request.formData(),{preview:true,hostname:request.nextUrl.hostname})}catch{return json({error:"File tidak valid."},400)}
}
