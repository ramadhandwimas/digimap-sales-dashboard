import {NextRequest,NextResponse} from "next/server";
import {PDFDocument} from "pdf-lib";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {activeTemplate,maxTicketBytes,requireCatalog,TicketCatalogError} from "@/lib/price-ticket-catalog-store";
import {resolveTicketForOutput} from "@/lib/price-ticket-pricelist";
import {readyPdfName} from "@/lib/price-ticket-ready-pdf";
import {readOriginalTicket} from "@/lib/price-ticket-platform";

const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});

export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  const session=verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if(!session)return json({error:"Sesi login berakhir."},401);
  if(!session.isSpv||request.headers.get("origin")!==request.nextUrl.origin)return json({error:"Hanya SPV boleh menyimpan PDF siap cetak dari dashboard."},403);
  if(!request.headers.get("content-type")?.startsWith("multipart/form-data"))return json({error:"Form upload tidak valid."},400);
  if(Number(request.headers.get("content-length"))>maxTicketBytes+32768)return json({error:"Maksimal 768 KB per PDF."},413);
  const {id}=await params,db=requireCatalog(),entry=await activeTemplate(id,db);
  if(!entry||entry.kind!=="built-in")return json({error:"Master Price Ticket tidak aktif atau tidak ditemukan."},404);
  const form=await request.formData(),pdf=form.get("pdf");
  if(!(pdf instanceof File)||!pdf.size||!pdf.name.toLowerCase().endsWith(".pdf"))return json({error:"Pilih file PDF hasil ekspor Word terbaru."},400);
  if(pdf.size>maxTicketBytes)return json({error:"Maksimal 768 KB per PDF."},413);
  if(form.get("checked")!=="yes")return json({error:"Konfirmasi nominal dan format PDF terlebih dahulu."},400);
  const bytes=await pdf.arrayBuffer();
  try{
   const [file,master]=await Promise.all([PDFDocument.load(bytes),readOriginalTicket("pdf",entry.ticket.pdfFile).then(source=>PDFDocument.load(source))]);
   if(file.getPageCount()!==master.getPageCount()||!file.getPages().every((page,index)=>{
    const expected=master.getPage(index),a=page.getSize(),b=expected.getSize();
    const crop=page.getCropBox(),expectedCrop=expected.getCropBox();
    return page.getRotation().angle===expected.getRotation().angle&&[a.width-b.width,a.height-b.height,crop.x-expectedCrop.x,crop.y-expectedCrop.y,crop.width-expectedCrop.width,crop.height-expectedCrop.height].every(d=>Math.abs(d)<0.75);
   }))return json({error:"Ukuran, orientasi, atau jumlah halaman tidak sama dengan PDF master."},422);
  }catch{return json({error:"PDF tidak valid atau terkunci."},422)}
  const resolved=await resolveTicketForOutput(entry.ticket,null,true);
  if(resolved.status!=="CHANGED")return json({error:"Belum ada perubahan harga yang siap diterbitkan. Muat ulang Pricelist."},409);
  const version=await readyPdfName(entry.ticket,resolved);
  if(pdf.name!==`${version}.pdf`)return json({error:"Nama file tidak cocok dengan versi harga aktif. Unduh ulang Word terbaru dan ekspor ke PDF tanpa mengganti nama dasarnya."},409);
  await db.prepare("INSERT INTO price_ticket_ready_pdfs(id,version,pdf,updated_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,pdf=excluded.pdf,updated_at=excluded.updated_at").bind(id,version,bytes,new Date().toISOString()).run();
  return json({ok:true});
 }catch(error){
  if(error instanceof TicketCatalogError)return json({error:error.message},error.status);
  return json({error:"PDF belum terkonfirmasi tersimpan. Muat ulang dan cek Preview sebelum mencoba lagi."},503);
 }
}
