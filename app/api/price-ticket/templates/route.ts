import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {listCatalog,maxTicketBytes,requireCatalog,setTemplateArchived,storeTemplate,TicketCatalogError} from "@/lib/price-ticket-catalog-store";
import {validateTemplateFiles} from "@/lib/price-ticket-upload";

const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
function guard(request:NextRequest){
 const session=verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
 if(!session)throw new TicketCatalogError("Sesi login berakhir. Silakan login kembali.",401);
 if(isLoginDesignPreview())throw new TicketCatalogError("Preview hanya untuk memeriksa format. Perubahan tidak disimpan.",403);
 if(!session.isSpv)throw new TicketCatalogError("Hanya SPV boleh mengelola template Price Ticket.",403);
 if(request.headers.get("origin")!==request.nextUrl.origin)throw new TicketCatalogError("Asal permintaan tidak valid.",403);
}
function failed(error:unknown){
 if(error instanceof TicketCatalogError)return json({error:error.message},error.status);
 console.warn("M238_PRICE_TICKET_CATALOG_WRITE_FAILED");
 return json({error:"Perubahan belum terkonfirmasi. Cek daftar sebelum mencoba lagi."},503);
}

export async function POST(request:NextRequest){
 try{
  guard(request);
  const db=requireCatalog();
  if(Number(request.headers.get("content-length"))>maxTicketBytes*2+32768)throw new TicketCatalogError("Maksimal 768 KB untuk setiap file.",413);
  if(!request.headers.get("content-type")?.startsWith("multipart/form-data"))throw new TicketCatalogError("Form upload tidak valid.",400);
  const payload=await validateTemplateFiles(await request.formData());
  const id=await storeTemplate(payload,db);
  return json({ok:true,id,...await listCatalog(db)},201);
 }catch(error){return failed(error)}
}

export async function PATCH(request:NextRequest){
 try{
  guard(request);
  const db=requireCatalog();
  if(Number(request.headers.get("content-length"))>2048||!request.headers.get("content-type")?.startsWith("application/json"))throw new TicketCatalogError("Permintaan tidak valid.",400);
  let values:{id?:unknown;archived?:unknown};
  try{values=await request.json()}catch{throw new TicketCatalogError("Permintaan tidak valid.",400)}
  if(!values||typeof values.id!=="string"||typeof values.archived!=="boolean")throw new TicketCatalogError("Permintaan tidak valid.",400);
  await setTemplateArchived(values.id,values.archived,db);
  return json({ok:true,...await listCatalog(db)});
 }catch(error){return failed(error)}
}
