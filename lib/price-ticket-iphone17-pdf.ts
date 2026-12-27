import {createHash} from "node:crypto";
import {PDFDocument,PDFDict,PDFName,PDFObjectCopier,PDFRawStream,PDFArray,PDFNumber,decodePDFRawStream} from "pdf-lib";
import {readOriginalTicket} from "@/lib/price-ticket-platform";
import {idr,ticketMonthly,type PriceTicketTemplate,type TicketSlotResult,type TicketSyncResult} from "@/lib/price-ticket";

import mappedFields from "@/lib/price-ticket-pdf-fields.json";

const masterDigest="59b7632440144fabad6e4d390aa51ecbfe0137bdbff39c9b2253d4909540b4db";
const fonts=[
 {file:"apple-watch-se3-series12.pdf",digest:"dda54848ce958e90b2d915ba81e69ba8eb49710c34998937d4cd6907c6410e3a",source:"F3",target:"TicketRegular",alphabet:{" ":"08",a:"05",l:"06",p:"0B",n:"10",u:"14","/":"16",R:"1C",1:"1D",9:"1E",5:"1F",".":"20",7:"21",2:"22",0:"23",4:"2B",6:"2D",8:"2F",3:"30",b:"35"}},
 {file:"mac-mini-studio-display.pdf",digest:"0701df2d8e2713c5ab655c82bf53a530d97693ffcfdd6d11ce2bfa6fe3e0bf1a",source:"F2",target:"TicketBold",alphabet:{" ":"05",p:"04",6:"07",n:"0D",a:"10",u:"14",l:"15",R:"18",7:"19",2:"1A",9:"1B",".":"1C",1:"1D",5:"1E","/":"1F",b:"20",4:"21",0:"22",8:"23",3:"24"}},
] as const;

const hash=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
function required<T>(value:T|null|undefined):T{
 if(value==null)throw new Error("Unexpected PDF master structure");
 return value;
}
const name=PDFName.of;
const pageFonts=(doc:PDFDocument)=>required(doc.getPage(0).node.Resources()).lookup(name("Font"),PDFDict);

async function addDigitFonts(doc:PDFDocument){
  const mainFonts=pageFonts(doc);
  return Promise.all(fonts.map(async font=>{
   const bytes=await readOriginalTicket("pdf",font.file);
   if(hash(bytes)!==font.digest)throw new Error("Unexpected embedded font");
   const source=await PDFDocument.load(bytes,{updateMetadata:false});
   const dictionary=pageFonts(source).lookup(name(font.source),PDFDict);
   const first=dictionary.lookup(name("FirstChar"),PDFNumber).asNumber();
   const widths=dictionary.lookup(name("Widths"),PDFArray);
   const copy=PDFObjectCopier.for(source.context,doc.context).copy(dictionary);
   mainFonts.set(name(font.target),doc.context.register(copy));
   return {
    target:font.target,
    encode(text:string,spacing:number){
     let total=0;
     const hex=[...text].map(char=>{
      const glyph=required((font.alphabet as Record<string,string>)[char]);
      total+=widths.lookup(parseInt(glyph,16)-first,PDFNumber).asNumber();
      return `<${glyph}>`;
     });
     return {operator:`[${hex.join(spacing?String(spacing):"")}]TJ`,units:total-Math.max(0,hex.length-1)*spacing};
    },
   };
  }));
}

// Patch only the five price fields in the verified master PDF. The source fonts
// are the same embedded Nimbus Sans faces from other original tickets, with all
// the digits present. No drawn overlays, reflow, or changes to the page geometry.
export async function renderIphone17Pdf(ticket:PriceTicketTemplate,result:TicketSyncResult){
 if(ticket.id!=="iphone-17"||ticket.pdfFile!=="iphone-17.pdf")return null;
 const price=(id:string)=>required((result.slots as TicketSlotResult[]).find(slot=>slot.id===id)?.currentFullPrice);
 const full256=price("256"),full512=price("512");
 if(![full256,full512].every(value=>Number.isSafeInteger(value)&&value>0))return null;
 try{
  const master=await readOriginalTicket("pdf",ticket.pdfFile);
  if(hash(master)!==masterDigest)return null;
  const doc=await PDFDocument.load(master,{updateMetadata:false}),page=doc.getPage(0);
  const old=doc.context.lookup(page.node.get(name("Contents")));
  if(!(old instanceof PDFRawStream))return null;
  let content=Buffer.from(decodePDFRawStream(old).decode()).toString("latin1");
  const [regular,bold]=await addDigitFonts(doc);
  const edit=(x:string,y:string,source:string,target:typeof regular,pt:number,value:string,right:number,spacing=0)=>{
   const prefix=`${x} ${y} Td /${source} ${pt} Tf`;
   const lines=content.split("\n"),matches=lines.map((line,i)=>line.startsWith(prefix)?i:-1).filter(i=>i>=0);
   const [i]=matches;
   if(matches.length!==1||!/^\[[0-9A-F<>. \-]+\]TJ$/.test(lines[i].slice(prefix.length)))throw new Error("Price field not found");
   const out=target.encode(value,spacing),end=Number(x)+out.units*pt/1000;
   if(end>right)throw new Error("Price does not fit master");
   lines[i]=`${x} ${y} Td /${target.target} ${pt} Tf${out.operator}`;
   content=lines.join("\n");
   return end;
  };
  const m256=idr(ticketMonthly(ticket,full256)),m512=idr(ticketMonthly(ticket,full512));
  edit("386.75","708.239","F8",regular,16,`${m256}/bulan`,508,25);
  edit("373.85","680.289","F12",bold,8,`Rp${m256}/bln`,430);
  edit("431.45","680.289","F11",regular,8,`Rp${idr(full256)}`,491);
  const end=edit("384.5","668.039","F9",bold,7,m512,418);
  const suffix="415.6 668.039 Td /F12 8 Tf";
  if(content.split(suffix).length!==2)throw new Error("Unexpected suffix");
  content=content.replace(suffix,`${(end+0.15).toFixed(3)} 668.039 Td /F12 8 Tf`);
  edit("431.45","668.039","F11",regular,8,`Rp${idr(full512)}`,491);
  page.node.set(name("Contents"),doc.context.register(doc.context.flateStream(Buffer.from(content,"latin1"))));
  return Buffer.from(await doc.save({useObjectStreams:false,updateFieldAppearances:false}));
 }catch{return null}
}


type PriceField=[line:number,slotId:string,monthly:boolean,before:string,text:string,bold:boolean,right:number,tracking:number];
const maps=mappedFields as unknown as Record<string,{digest:string;fields:PriceField[]}>;

// Positions and old values are from the approved master. Do not generate a
// lookalike, and do not publish a partial overlay when the source changes.
export async function renderMappedTicketPdf(ticket:PriceTicketTemplate,result:TicketSyncResult){
 const config=maps[ticket.id];
 if(!config||ticket.pdfFile!==`${ticket.id}.pdf`)return null;
 // Refuse partial output if any changed slot has an unmapped price.
 if((result.slots as TicketSlotResult[]).some(slot=>slot.status==="CHANGED"&&(!config.fields.some(f=>f[1]===slot.id&&f[2])&&!ticket.id.startsWith("ipad")||!config.fields.some(f=>f[1]===slot.id&&!f[2])&&!ticket.id.startsWith("apple-watch"))))return null;
 try{
  const source=await readOriginalTicket("pdf",ticket.pdfFile);
  if(hash(source)!==config.digest)return null;
  const doc=await PDFDocument.load(source,{updateMetadata:false}),page=doc.getPage(0);
  const stream=doc.context.lookup(page.node.get(name("Contents")));
  if(!(stream instanceof PDFRawStream))return null;
  const [regular,bold]=await addDigitFonts(doc);
  const lines=Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1").split("\n");
  const prices=new Map((result.slots as TicketSlotResult[]).map(slot=>[slot.id,slot.currentFullPrice]));
  for(const [line,slotId,monthly,before,text,isBold,right,tracking] of config.fields){
   const full=prices.get(slotId);
   if(full==null||!Number.isSafeInteger(full)||full<=0)return null;
   const after=idr(monthly?ticketMonthly(ticket,full):full);
   if(after===before)continue;
   const op=/^([.\d]+) ([.\d]+) Td \/F\d+ ([.\d]+) Tf\s*(?:\[[^\]]*\]TJ|<[^>]*>Tj)\s*$/.exec(lines[line]||"");
   if(!op)return null;
   const [,x,y,size]=op;
   const font=isBold?bold:regular;
   const {operator,units}=font.encode(text.replace(before,after),tracking);
   if(Number(x)+units*Number(size)/1000>right)return null;
   lines[line]=`${x} ${y} Td /${font.target} ${size} Tf${operator}`;

  }
  page.node.set(name("Contents"),doc.context.register(doc.context.flateStream(Buffer.from(lines.join("\n"),"latin1"))));
  return Buffer.from(await doc.save({useObjectStreams:false,updateFieldAppearances:false}));
 }catch{return null}
}
