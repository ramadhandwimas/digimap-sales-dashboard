import {maxTicketBytes,TicketCatalogError} from "@/lib/price-ticket-catalog-store";

// Inspect only the bounded ZIP directory, never inflate or render an uploaded Word file.
function looksLikeDocx(buffer:ArrayBuffer){
 const view=new DataView(buffer),length=view.byteLength;
 if(length<22||view.getUint32(0,true)!==0x04034b50)return false;
 let end=length-22;
 for(;end>=Math.max(0,length-65557);end--){
  if(view.getUint32(end,true)===0x06054b50&&end+22+view.getUint16(end+20,true)===length)break;
 }
 if(end<0||end<length-65557||view.getUint16(end+4,true)!==0||view.getUint16(end+6,true)!==0)return false;
 const count=view.getUint16(end+10,true),size=view.getUint32(end+12,true);
 let offset=view.getUint32(end+16,true),document=false,content=false;
 if(count<2||count>512||offset+size!==end)return false;
 for(let i=0;i<count;i++){
  if(offset+46>end||view.getUint32(offset,true)!==0x02014b50||(view.getUint16(offset+8,true)&1))return false;
  const nameLen=view.getUint16(offset+28,true),next=offset+46+nameLen+view.getUint16(offset+30,true)+view.getUint16(offset+32,true);
  if(!nameLen||nameLen>512||next>end)return false;
  const name=new TextDecoder().decode(new Uint8Array(buffer,offset+46,nameLen));
  if(/(?:^|\/)vbaProject\.bin$|\/embeddings\//i.test(name))return false;
  document||=name==="word/document.xml";content||=name==="[Content_Types].xml";
  offset=next;
 }
 return document&&content&&offset===end;
}

export async function validateTemplateFiles(form:FormData){
 const doc=form.get("docx"),pdfFile=form.get("pdf");
 if(!(doc instanceof File)||!doc.size||!/\.docx$/i.test(doc.name))throw new TicketCatalogError("Pilih master Word .docx.",400);
 const hasPdf=pdfFile instanceof File&&Boolean(pdfFile.size);
 if(hasPdf&&!/\.pdf$/i.test(pdfFile.name))throw new TicketCatalogError("Lampiran untuk Preview harus PDF.",400);
 if(doc.size>maxTicketBytes||(hasPdf&&pdfFile.size>maxTicketBytes))throw new TicketCatalogError("Maksimal 768 KB untuk setiap file.",413);
 const bytes=await doc.arrayBuffer();
 if(!looksLikeDocx(bytes))throw new TicketCatalogError("File bukan DOCX yang valid atau mengandung makro/objek tertanam.",422);
 const pdf=hasPdf?await pdfFile.arrayBuffer():null;
 if(pdf&&new TextDecoder().decode(new Uint8Array(pdf,0,Math.min(5,pdf.byteLength)))!=="%PDF-")throw new TicketCatalogError("Lampiran bukan PDF yang valid.",422);
 const filename=doc.name.replace(/[\u0000-\u001f\u007f/\\]/g,"").slice(0,150);
 const title=(String(form.get("title")||"").trim()||filename.replace(/\.docx$/i,"")).slice(0,100);
 if(!title)throw new TicketCatalogError("Isi nama Price Ticket.",400);
 return {title,filename,docx:bytes,pdf,replaceId:String(form.get("replaceId")||"").trim()};
}
