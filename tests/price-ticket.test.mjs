import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import test from "node:test";
import ts from "typescript";

function load(){
 const source=fs.readFileSync(new URL("../lib/price-ticket.ts",import.meta.url),"utf8");
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const module={exports:{}};
 new Function("require","module","exports",code)(name=>{
  if(name==="@/lib/promo-board-catalog")return{parsePromoSku:product=>product.meta};
  throw new Error(`Unexpected import ${name}`);
 },module,module.exports);
 return module.exports;
}

const {PRICE_TICKETS,resolvePriceTickets}=load();
const hashes={
 "apple-watch.docx":"937c18c21d089898c9220b8069aa183b2a69e226e9b53470a4dd42caeeb01494",
 "apple-watch-se3-series12.docx":"50b9815db154c1f98afec6d31c62ddd10fbf7e7cd265bd7c9060848c64414139",
 "ipad-13.docx":"09d42f389715101c3a3f79528bcccabc84b27b2728f8a17642d272f67988743c",
 "ipad-11.docx":"1f446ac631039a9cb70b58080776b4d29074a92508eac6fcf027db1b47e49955",
 "iphone-16.docx":"2f919d5400e41cd4eacd0c7db0f65b8147846e807ddf217d6cacd4b0c838f03b",
 "iphone-17.docx":"1a57b16c99205dbe0d6b54e8f3803d9225a328750fdfe5368acac76ed99ce855",
 "iphone-15.docx":"1edfe9da5bc30d68576e8c517f701dcc2dd8813cc37f424aa14b684c47352a13",
 "iphone-17-pro-max.docx":"9e37f94c19cee5cee6c06666be2d5042a88b018e4099fe9674577fbb43ecd267",
 "iphone-17e.docx":"2db0bd4d814138e807434f429133006936b1dfd146c80bc714b9dfa766f19fbd",
 "iphone-18-pro.docx":"f7bbd3d6f2d5bb36dd6da6e62a73f80c2ec781e056428b16b238ba5be967c78b",
 "iphone-18-pro-max.docx":"8a0ff400cae137a102fd041d359dc2455abb5b31e48a0864e590522b1ec1bd94",
 "iphone-air.docx":"c4fa557e5a24cebb2cef42d0935d7bc8b23a16d3314971cbb1910cba389894d1",
 "iphone-duo.docx":"3bf714b417b534840cee93c1d4ea00347337dbecfe834f06b0c8622f751bff4a",
 "mac-mini-studio-display.docx":"aaa5eedca58929da51e26c9181174611a170f2cb1d086c486ea48ea6e46bbd9f",
 "macbook-air-13-m5.docx":"2d49741a7136fe7b46f837866bf5e66f4d3dc0f22058c8be5e7fcf3441c446c1",
 "macbook-air-15-m5.docx":"fdd7bbdcfb4a38adecaf61b37579dfd280b14d29ff3351e60cdca2b5f3316a5f",
 "macbook-neo.docx":"a456c02cef99c51d56c472f1ca297929e525fdaf922e5bfc7a49dd16aab03052",
 "macbook-pro-14-m5.docx":"52a8531a24fecc6b413e33f39a5f5527aaf12feb7bd8bf3f2b663cdc757a469e",
 "macbook-pro-16-m5.docx":"c87340702e99af0cbaa59fb6fb6894d5284179fda2a87a004a5d5f2d015e02c0",
};

test("all nineteen approved DOCX masters are fixed and tracked",()=>{
 assert.equal(PRICE_TICKETS.length,19);
 for(const [file,expected] of Object.entries(hashes)){
  const bytes=fs.readFileSync(new URL(`../public/price-tickets/master/${file}`,import.meta.url));
  assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),expected,file);
 }
});

test("inactive wording is replaced without leaving stale labels",async()=>{
 const JSZip=(await import("jszip")).default;
 const affected=new Set(["iphone-17e.docx","iphone-air.docx","iphone-18-pro.docx","iphone-18-pro-max.docx"]);
 for(const file of Object.keys(hashes)){
  const bytes=fs.readFileSync(new URL(`../public/price-tickets/master/${file}`,import.meta.url));
  const archive=await JSZip.loadAsync(bytes);
  const xml=await archive.file("word/document.xml").async("string");
  const text=xml.replace(/<[^>]+>/g,"");
  assert.doesNotMatch(text,/Belum diaktifkan/,file);
  if(affected.has(file))assert.match(text,/Mulai dari/,file);
 }
});

test("price matching is strict, color variants may repeat only one identical price",()=>{
 const duo=PRICE_TICKETS.find(item=>item.id==="iphone-duo");
 const products=duo.slots.flatMap(slot=>["Star White","Night Sky"].map((color,index)=>({
  sapArticle:`${slot.id}-${index}`,normalPrice:slot.oldFullPrice,promotionPrice:slot.oldFullPrice,meta:{...slot.match,color},
 })));
 const result=resolvePriceTickets(products).find(item=>item.id==="iphone-duo");
 assert.equal(result.status,"CURRENT");assert.equal(result.warningCount,0);assert.equal(result.changedCount,0);
});

test("changed price is reported and conflicting prices block publication",()=>{
 const ticket=PRICE_TICKETS.find(item=>item.id==="iphone-17e"),[a,b]=ticket.slots;
 const changed=resolvePriceTickets([
  {sapArticle:"A",normalPrice:a.oldFullPrice+1_000_000,meta:a.match},
  {sapArticle:"B",normalPrice:b.oldFullPrice,meta:b.match},
 ]).find(item=>item.id==="iphone-17e");
 assert.equal(changed.status,"CHANGED");assert.equal(changed.changedCount,1);
 const blocked=resolvePriceTickets([
  {sapArticle:"A1",normalPrice:a.oldFullPrice,meta:a.match},
  {sapArticle:"A2",normalPrice:a.oldFullPrice+500_000,meta:a.match},
  {sapArticle:"B",normalPrice:b.oldFullPrice,meta:b.match},
 ]).find(item=>item.id==="iphone-17e");
 assert.equal(blocked.status,"BLOCKED");assert.equal(blocked.slots[0].status,"CONFLICT");
});

test("UI contains no create, template editor, or extra pricelist upload",()=>{
 const source=fs.readFileSync(new URL("../components/price-ticket-workspace.tsx",import.meta.url),"utf8");
 assert.doesNotMatch(source,/Create Price Ticket|Template Editor|Upload Pricelist/i);
 assert.match(source,/print tetap 100% Actual Size/);
 assert.match(source,/Print multiple/);
 assert.match(source,/apiRoot}\/batch/);
 assert.match(source,/demo\?"\/api\/price-ticket-preview":"\/api\/price-ticket"/);
 assert.doesNotMatch(source,/<iframe/);
});

test("changed prices update the original Word before PDF conversion, never redraw text",()=>{
 const pdf=fs.readFileSync(new URL("../lib/price-ticket-pdf.ts",import.meta.url),"utf8");
 const docx=fs.readFileSync(new URL("../lib/price-ticket-docx.ts",import.meta.url),"utf8");
 const ui=fs.readFileSync(new URL("../components/price-ticket-workspace.tsx",import.meta.url),"utf8");
 assert.doesNotMatch(pdf,/StandardFonts|drawText|drawRectangle|drawLine/);
 assert.match(pdf,/findReadyPdf/);
 assert.doesNotMatch(pdf,/convertDocxToPdf/);
 assert.match(docx,/word\/document\.xml/);
 assert.match(docx,/replaceAcrossTextRuns/);
 assert.match(docx,/if\(!seen\.has\(before\)\)/);
 assert.match(ui,/signature\.join/);
 assert.match(ui,/Word Format Asli/);
 assert.match(ui,/Edit harga manual/);
 assert.match(ui,/Terapkan ke preview/);
});

test("all print PDFs preserve one A4 page at actual physical size",async()=>{
 const {PDFDocument}=await import("pdf-lib");
 for(const ticket of PRICE_TICKETS){
  const bytes=fs.readFileSync(new URL(`../public/price-tickets/pdf/${ticket.pdfFile}`,import.meta.url));
  const pdf=await PDFDocument.load(bytes),pages=pdf.getPages();
  assert.equal(pages.length,1,ticket.pdfFile);
  const {width,height}=pages[0].getSize();
  assert.ok(Math.abs(width-595.304)<0.02,`${ticket.pdfFile} width ${width}`);
  assert.ok(Math.abs(height-841.89)<0.02,`${ticket.pdfFile} height ${height}`);
 }
});

test("iPhone 17 Word updates shorter and longer installments without modifying template parts",async()=>{
 const {default:JSZip}=await import("jszip");
 const {createRequire}=await import("node:module");
 const req=createRequire(import.meta.url);
 const file=new URL("../lib/price-ticket-docx.ts",import.meta.url);
 const compiled=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const ticket=PRICE_TICKETS.find(t=>t.id==="iphone-17");
 const original=fs.readFileSync(new URL(`../public/price-tickets/master/${ticket.masterFile}`,import.meta.url));
 const module={exports:{}};
 new Function("require","module","exports",compiled)(name=>{
  if(name==="@/lib/price-ticket-platform")return{readOriginalTicket:async()=>original};
  if(name==="@/lib/price-ticket")return load();
  if(name==="@/lib/price-ticket-ipad-word-fields.json")return JSON.parse(fs.readFileSync(new URL("../lib/price-ticket-ipad-word-fields.json",import.meta.url),"utf8"));
  return req(name);
 },module,module.exports);
 const {renderPriceTicketDocx}=module.exports;
 const run=async prices=>{
  const slots=ticket.slots.map((slot,index)=>({...slot,status:"CHANGED",currentFullPrice:prices[index]}));
  const output=await renderPriceTicketDocx(ticket,{slots,status:"CHANGED",changedCount:slots.length});
  const first=await JSZip.loadAsync(original,{checkCRC32:true}),second=await JSZip.loadAsync(output,{checkCRC32:true});
  const parts=zip=>Object.keys(zip.files).filter(n=>!zip.files[n].dir).sort();
  assert.deepEqual(parts(first),parts(second));
  for(const name of parts(first))if(name!=="word/document.xml")assert.deepEqual(await first.file(name).async("nodebuffer"),await second.file(name).async("nodebuffer"));
  const oldXml=await first.file("word/document.xml").async("string"),xml=await second.file("word/document.xml").async("string");
  const noRunText=x=>x.replace(/(<w:t(?:\s[^>]*)?>)[\s\S]*?(<\/w:t>)/g,"$1$2");
  assert.equal(noRunText(xml),noRunText(oldXml));
  return xml;
 };
 const shorter=await run([18_000_000,23_400_000]);
 assert.equal((shorter.match(/975\.000/g)||[]).length,2);
 const longer=await run([25_200_000,25_680_000]);
 assert.equal((longer.match(/1\.050\.000/g)||[]).length,4);
});

test("active sale prices are used by configuration; upcoming, expired, and mixed-color prices are not guessed",()=>{
 const t=PRICE_TICKETS.find(ticket=>ticket.id==="iphone-17"),[a,b]=t.slots;
 const row=(slot,sapArticle,promoStatus,promotionPrice)=>({sapArticle,meta:slot.match,normalPrice:slot.oldFullPrice,promotionPrice,promoStatus});
 const sample=(status,otherPrice=18_900_000)=>resolvePriceTickets([
   row(a,"BLACK",status,18_900_000),row(a,"WHITE",status,otherPrice),row(b,"BLUE","EXPIRED",19_900_000),
 ],[t])[0];
 for(const status of ["ACTIVE","ENDING_SOON","FURTHER_NOTICE"])assert.equal(sample(status).slots[0].currentFullPrice,18_900_000);
 for(const status of ["UPCOMING","EXPIRED","UNKNOWN"])assert.equal(sample(status).slots[0].currentFullPrice,a.oldFullPrice);
 assert.equal(sample("ACTIVE").slots[1].currentFullPrice,b.oldFullPrice);
 assert.equal(sample("ACTIVE",19_000_000).slots[0].status,"CONFLICT");
});


test("changed Price Ticket cards render the same live PDF as Preview, never the stale master picture",()=>{
 const ui=fs.readFileSync(new URL("../components/price-ticket-workspace.tsx",import.meta.url),"utf8");
 const canvas=fs.readFileSync(new URL("../components/price-ticket-pdf-preview.tsx",import.meta.url),"utf8");
 assert.match(ui,/showOriginal=priceReady&&!ticket.uploaded&&ticket.status==="CURRENT"&&!manual/);
 assert.match(ui,/<PriceTicketCardArt ticket=\{ticket\} src=\{pdf\(ticket\)\}/);
 assert.match(ui,/showLive&&visible\?<PriceTicketPdfPreview[^>]*thumbnailFallback=\{summary\}/);
 assert.match(ui,/new IntersectionObserver/);
 assert.match(canvas,/painted===src/);
 assert.match(canvas,/hidden=\{!ready\}/);
});

test("mapped template fields have the approved PDF digest and cover every configured price",()=>{
 const maps=JSON.parse(fs.readFileSync(new URL("../lib/price-ticket-pdf-fields.json",import.meta.url),"utf8"));
 assert.equal(Object.keys(maps).length,18);
 for(const [id,{digest,fields}] of Object.entries(maps)){
  const t=PRICE_TICKETS.find(x=>x.id===id);
  const bytes=fs.readFileSync(new URL(`../public/price-tickets/pdf/${t.pdfFile}`,import.meta.url));
  assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),digest,id);
  assert.equal(new Set(fields.map(f=>f[0])).size,fields.length,id);
  for(const slot of t.slots){
   if(id==="mac-mini-studio-display"&&slot.id!=="studio-display"){assert.ok(!fields.some(f=>f[1]===slot.id));continue;}
   if(!id.startsWith("ipad"))assert.ok(fields.some(f=>f[1]===slot.id&&f[2]),`${id} ${slot.id} monthly`);
   if(!id.startsWith("apple-watch"))assert.ok(fields.some(f=>f[1]===slot.id&&!f[2]),`${id} ${slot.id} full`);
  }
 }
});

test("Word output recognizes the iPhone 17e master installment and Watch masters without full prices",async()=>{
 const {default:JSZip}=await import("jszip");
 const {createRequire}=await import("node:module");
 const req=createRequire(import.meta.url);
 const compiled=ts.transpileModule(fs.readFileSync(new URL("../lib/price-ticket-docx.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const module={exports:{}};
 new Function("require","module","exports",compiled)(name=>{
  if(name==="@/lib/price-ticket-platform")return{readOriginalTicket:async(_,file)=>fs.readFileSync(new URL(`../public/price-tickets/master/${file}`,import.meta.url))};
  if(name==="@/lib/price-ticket")return load();
  if(name==="@/lib/price-ticket-ipad-word-fields.json")return JSON.parse(fs.readFileSync(new URL("../lib/price-ticket-ipad-word-fields.json",import.meta.url),"utf8"));
  return req(name);
 },module,module.exports);
 for(const id of ["iphone-17e","apple-watch","apple-watch-se3-series12"]){
  const ticket=PRICE_TICKETS.find(t=>t.id===id);
  const resolved={status:"CHANGED",changedCount:ticket.slots.length,slots:ticket.slots.map(slot=>({...slot,currentFullPrice:slot.oldFullPrice+300_000,status:"CHANGED"}))};
  const archive=await JSZip.loadAsync(await module.exports.renderPriceTicketDocx(ticket,resolved),{checkCRC32:true});
  const xml=await archive.file("word/document.xml").async("string");
  const text=[...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join("");
  if(id==="iphone-17e"){assert.doesNotMatch(text,/666[.]250/);assert.match(text,/679[.]125/);}
  else for(const slot of resolved.slots)assert.ok(text.includes(load().idr(load().ticketMonthly(ticket,slot.currentFullPrice))),slot.id);
 }
});

test("iPad Word patches each Wifi and Cellular position instead of guessing by amount or requiring installments",async()=>{
 const {default:JSZip}=await import("jszip");
 const {createRequire}=await import("node:module");
 const req=createRequire(import.meta.url);
 const fieldMaps=JSON.parse(fs.readFileSync(new URL("../lib/price-ticket-ipad-word-fields.json",import.meta.url),"utf8"));
 const code=ts.transpileModule(fs.readFileSync(new URL("../lib/price-ticket-docx.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const mod={exports:{}};
 const master=async(_,file)=>fs.readFileSync(new URL(`../public/price-tickets/master/${file}`,import.meta.url));
 new Function("require","module","exports",code)(name=>name==="@/lib/price-ticket-platform"?{readOriginalTicket:master}:name==="@/lib/price-ticket"?load():name==="@/lib/price-ticket-ipad-word-fields.json"?fieldMaps:req(name),mod,mod.exports);
 for(const id of ["ipad-11","ipad-13"]){
  const t=PRICE_TICKETS.find(t=>t.id===id),slots=t.slots.map((slot,i)=>({...slot,currentFullPrice:slot.oldFullPrice+(i+1)*10_000,status:"CHANGED"}));
  const original=await JSZip.loadAsync(await master("master",t.masterFile));
  const word=await JSZip.loadAsync(await mod.exports.renderPriceTicketDocx(t,{status:"CHANGED",changedCount:slots.length,slots}),{checkCRC32:true});
  const xml=await word.file("word/document.xml").async("string"),old=await original.file("word/document.xml").async("string");
  const segments=xml.split(/(<\/?w:p(?=[\s/>])[^>]*>)/g);
  const removeText=x=>x.replace(/(<w:t(?:\s[^>]*)?>)[\s\S]*?(<\/w:t>)/g,"$1$2");
  assert.equal(removeText(xml),removeText(old),id);
  assert.equal(fieldMaps[id].fields.length,t.slots.length,id);
  assert.deepEqual(Object.keys(original.files).filter(f=>!original.files[f].dir).sort(),Object.keys(word.files).filter(f=>!word.files[f].dir).sort());
  for(const [slotId,_,...idxs] of fieldMaps[id].fields){
   const slot=slots.find(s=>s.id===slotId); assert.ok(slot);
   const formatted=load().idr(slot.currentFullPrice);
   for(const idx of idxs){
    const text=[...segments[idx].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join("");
    assert.ok(text.includes(formatted),`${id}/${slotId}: ${formatted}`);
   }
  }
 }
});
test("standard iPad Pro ticket excludes the differently priced Nano-Glass variant",()=>{
 const t=PRICE_TICKETS.find(t=>t.id==="ipad-13"),s=t.slots.find(s=>s.id==="pro-1tb-wifi");
 const products=[{sapArticle:"STD",sapDescription:"iPad Pro 13 M5 1TB Space Black",normalPrice:43_500_000,meta:s.match},{sapArticle:"NANO",sapDescription:"iPad Pro 13 M5 1TB Space Black Nano-Glass",normalPrice:45_500_000,meta:s.match}];
 assert.equal(resolvePriceTickets(products,[t])[0].slots.find(x=>x.id===s.id).currentFullPrice,43_500_000);
});


test("outer cards clip the updated full page like the original template image, without changing modal or print",()=>{
 const ui=fs.readFileSync(new URL("../components/price-ticket-workspace.tsx",import.meta.url),"utf8");
 const css=fs.readFileSync(new URL("../app/price-ticket/price-ticket.module.css",import.meta.url),"utf8");
 const card=ui.slice(ui.indexOf("function PriceTicketCardArt"),ui.indexOf("export default function PriceTicketWorkspace"));
 assert.match(card,/data-original-frame=\{!ticket\.uploaded/);
 assert.match(card,/<PriceTicketPdfPreview[^>]*fullPage thumbnailFallback/);
 assert.match(css,/\.ticketFrame img\{[^}]*width:100%[^}]*height:auto[^}]*translateY\(-4%\)/);
 assert.match(css,/\.cardTicketFrame\[data-original-frame\] canvas:not\(\[hidden\]\)\{width:100%;height:auto;max-height:none;transform:translateY\(-4%\)/);
 assert.match(ui,/title=\{selected.title\} fullPage=\{selected.uploaded\}/);
});

test("only explicit iPhone 18 Pro starting-price masters accept priced colors that differ",()=>{
 const templates=PRICE_TICKETS.filter(t=>/^iphone-18-pro(?:-max)?$/.test(t.id));
 assert.equal(templates.length,2);
 for(const ticket of templates){
  const products=ticket.slots.flatMap((slot,i)=>["Black","Silver","Burgundy","Glacier"].map((color,j)=>({
   sapArticle:`QA-${i}-${j}`,normalPrice:slot.oldFullPrice+(j<2?0:1_000_000),
   promotionPrice:slot.oldFullPrice-(i===0?500_000:0),promoStatus:j<2?"ACTIVE":"UPCOMING",
   meta:{...slot.match,color},
  })));
  const resolve=(rows)=>resolvePriceTickets(rows,[ticket])[0];
  const ready=resolve(products);
  assert.equal(ready.status,"CHANGED");
  assert.equal(ready.warningCount,0);
  assert.deepEqual(ready.slots.map(s=>s.currentFullPrice),ticket.slots.map((s,i)=>s.oldFullPrice-(i===0?500_000:0)));
  assert.equal(resolve(products.slice(1)).slots[0].status,"MISSING");
  assert.equal(resolve([...products,{...products[0],sapArticle:"QA-CONFLICT",promotionPrice:1_000_000}]).slots[0].status,"CONFLICT");
  assert.equal(resolve([...products,{...products[0],meta:{...products[0].meta,color:"Glacier"}}]).slots[0].status,"CONFLICT");
  assert.equal(resolve([{...products[0],meta:{...products[0].meta,color:"Unknown Color"}},...products.slice(1)]).slots[0].status,"CONFLICT");
 }
});

test("mobile Price Ticket navigation respects the iOS status-bar safe area while scrolling",()=>{
 const css=fs.readFileSync(new URL("../app/price-ticket/price-ticket.module.css",import.meta.url),"utf8");
 const ui=fs.readFileSync(new URL("../components/price-ticket-workspace.tsx",import.meta.url),"utf8");
 const mobile=css.slice(css.lastIndexOf("@media (max-width:720px)"));
 assert.match(mobile,/\.shell\{padding-top:0\}/);
 assert.match(mobile,/\.header\{position:sticky;top:0;z-index:30;/);
 assert.match(mobile,/padding:calc\(14px \+ env\(safe-area-inset-top, 0px\)\)/);
 assert.match(mobile,/background:#f5f7fb/);
 assert.match(ui,/<header className=\{styles\.header\}><a href=\{backPath\} className=\{styles\.back\}/);
});

test("Watch starting price is restricted to model, size, expected network and case/band; duplicate article conflicts block",()=>{
 const t=PRICE_TICKETS.find(x=>x.id==="apple-watch"),byId=id=>t.slots.find(s=>s.id===id).match;
 const row=(id,description,sapArticle,normalPrice)=>({sapDescription:description,sapArticle,normalPrice,meta:byId(id)});
 const valid=[
  row("se-40","APPLE WATCH SE 3 40 S AL S SB SM GPS-IND","SE40-AID/A",5_000_000),
  row("se-40","APPLE WATCH SE 3 40 M AL N SB SM GPS 2027","SE40-B",5_500_000),
  row("se-44","APPLE WATCH SE 3 44 M AL M SB ML GPS-IND","SE44-A",6_000_000),
  row("series-42","APPLE WATCH 12 42 DB AL DB MIL GPS-IND","S42-A",8_000_000),
  row("series-46","APPLE WATCH 12 46 DB AL DB MI SM GPS-IND","S46-A",9_000_000),
  row("ultra-49","APPLE WATCH ULTRA4 49 NT TI TRN G OB-IND","U49-A",17_000_000),
  row("ultra-49","APPLE WATCH ULTRA4 49 BK TI BR TL ML-IND","U49-B",18_000_000),
 ];
 const unrelated=[
  row("se-40","APPLE WATCH SE 3 40 S AL S SB SM CELLULAR-IND","WRONG1",1),
  row("se-40","APPLE WATCH SE 3 40 S TI S SB SM GPS-IND","WRONG2",1),
  row("se-40","APPLE WATCH SE 3 44 S AL S SB SM GPS-IND","WRONG3",1),
  row("se-40","APPLE WATCH SE 3 40 S AL S UNK SM GPS-IND","WRONG4",1),
  row("ultra-49","APPLE WATCH ULTRA4 49 NT AL TRN G OB-IND","WRONG5",1),
  row("ultra-49","APPLE WATCH ULTRA4 49 NT TI TRN G OB GPS-IND","WRONG6",1),
 ];
 const result=resolvePriceTickets([...valid,...unrelated],[t])[0];
 assert.equal(result.status,"CHANGED");assert.equal(result.slots.find(s=>s.id==="se-40").currentFullPrice,5_000_000);
 assert.equal(result.slots.find(s=>s.id==="ultra-49").currentFullPrice,17_000_000);
 assert.ok(result.slots.every(s=>s.articles.every(a=>!a.startsWith("WRONG"))));
 assert.equal(resolvePriceTickets([...valid,{...valid[0],normalPrice:4_000_000}],[t])[0].slots.find(s=>s.id==="se-40").status,"CONFLICT");
 assert.equal(resolvePriceTickets(unrelated,[t])[0].status,"BLOCKED");
});
test("Studio Display uses exact standard tilt description independent of broad section label; differing matching prices block",()=>{
 const t=PRICE_TICKETS.find(x=>x.id==="mac-mini-studio-display"),slot=t.slots.find(s=>s.id==="studio-display");
 const row=(sapDescription,sapArticle,normalPrice)=>({sapDescription,sapArticle,normalPrice,meta:{model:"Mac Studio"}});
 const rows=[row("STUDIO DISPLAY STANDARD/TILT/1M-IND 2022","D1",27_000_000),row("STUDIO DISPLAY STANDARD/TILT/1M 2025","D2",27_000_000),row("STUDIO DISPLAY STANDARD/VESA/1M-IND 2022","VESA",1),row("STUDIO DISPLAY NANO/TILT/1M-IND 2022","NANO",1)];
 const run=products=>resolvePriceTickets(products,[{...t,slots:[slot]}])[0].slots[0];
 assert.equal(run(rows).currentFullPrice,27_000_000);assert.deepEqual(run(rows).articles,["D1","D2"]);
 assert.equal(run([...rows,{...rows[1],sapArticle:"D3",normalPrice:28_000_000}]).status,"CONFLICT");
 assert.equal(run(rows.slice(2)).status,"MISSING");
});
