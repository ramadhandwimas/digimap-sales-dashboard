"use client";
import {useEffect,useRef,useState,type CSSProperties} from "react";
import {createPortal} from "react-dom";
import {Printer,X} from "lucide-react";
import styles from "@/app/price-ticket/price-ticket.module.css";

export type TicketPrintJob={src:string;title:string;word?:string;trigger:HTMLElement|null};
type PrintPage={url:string;width:number;height:number;inkHeight:number};
const ROOT="data-pt-printing";
const POINT_MM=25.4/72;
const mm=(value:number)=>`${value.toFixed(4)}mm`;
const PRINTABLE_LIMIT=12;

// This is a client-only copy of the existing PDF, including the original page
// geometry. Never use the cropped thumbnail or rebuild the ticket from prices.
async function preparePages(src:string,signal:AbortSignal,onProgress:(count:number,total:number)=>void){
 const pdfjs=await import("pdfjs-dist/legacy/build/pdf.mjs");
 const assets=`/pdf-assets/${pdfjs.version}/`;
 pdfjs.GlobalWorkerOptions.workerSrc=assets+"pdf.worker.min.mjs";
 const response=await fetch(src,{cache:"no-store",signal});
 if(!response.ok||!response.headers.get("content-type")?.includes("application/pdf")){
  const info=await response.json().catch(()=>null);
  throw new Error(info?.error||"PDF Price Ticket belum bisa dimuat.");
 }
 const task=pdfjs.getDocument({
  data:new Uint8Array(await response.arrayBuffer()),cMapUrl:assets+"cmaps/",cMapPacked:true,
  standardFontDataUrl:assets+"standard_fonts/",wasmUrl:assets+"wasm/",iccUrl:assets+"iccs/",
  enableXfa:false,stopAtErrors:true,
 });
 const abort=()=>void task.destroy().catch(()=>{});
 signal.addEventListener("abort",abort,{once:true});
 const urls:string[]=[];
 try{
  signal.throwIfAborted();
  const doc=await task.promise;
  if(!doc.numPages||doc.numPages>PRINTABLE_LIMIT)throw new Error("Cetak langsung maksimal 12 halaman. Untuk set yang lebih besar, cetak dari PDF asli.");
  const pages:PrintPage[]=[];
  for(let n=1;n<=doc.numPages;n++){
   signal.throwIfAborted();
   const page=await doc.getPage(n),original=page.getViewport({scale:1});
   const width=original.width*POINT_MM,height=original.height*POINT_MM;
   if(width<30||height<30||width>430||height>600)throw new Error("Ukuran kertas ini perlu dipilih dari PDF asli.");
   if(pages.length&&(Math.abs(width-pages[0].width)>.25||Math.abs(height-pages[0].height)>.25))
    throw new Error("Ukuran kertas bercampur. Cetak set ini dari PDF asli atau pilih tiket dengan ukuran yang sama.");
   const scale=Math.min(3.25,Math.sqrt(72_000_000/(doc.numPages*original.width*original.height)));
   const viewport=page.getViewport({scale});
   const canvas=document.createElement("canvas");
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   const context=canvas.getContext("2d",{willReadFrequently:true});
   if(!context)throw new Error("Perangkat ini belum bisa menyiapkan cetak langsung.");
   try{
    await page.render({canvas,canvasContext:context,viewport,background:"#fff"}).promise;
    // Find the last printed pixel, so a completely white tail won't spill
    // onto a second sheet. Clip only below the artwork, at identical scale.
    let last=0;
    outer:for(let end=canvas.height;end>0;){
     const start=Math.max(0,end-64),pixels=context.getImageData(0,start,canvas.width,end-start).data;
     for(let p=pixels.length-4;p>=0;p-=4){
      if(pixels[p+3]>0&&(pixels[p]<254||pixels[p+1]<254||pixels[p+2]<254)){
       last=start+Math.floor((p/4)/canvas.width)+1;break outer;
      }
     }
     end=start;
    }
    if(!last)throw new Error(`Halaman ${n} terlihat kosong. Periksa PDF aslinya.`);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Gambar cetak gagal dibuat.")),"image/png"));
    signal.throwIfAborted();
    const url=URL.createObjectURL(blob);
    urls.push(url);
    const image=new Image();image.src=url;await image.decode();signal.throwIfAborted();
    pages.push({url,width,height,inkHeight:Math.min(height,(last+2)/canvas.height*height)});
    onProgress(n,doc.numPages);
   }finally{canvas.width=1;canvas.height=1;page.cleanup()}
  }
  return pages;
 }catch(error){
  for(const url of urls)URL.revokeObjectURL(url);
  throw error;
 }finally{signal.removeEventListener("abort",abort);await task.destroy().catch(()=>{})}
}

const css=`
@media screen {
 [data-pt-sheet]{margin:12px auto;width:min(95%,34rem);background:white}
 [data-pt-sheet] img{display:block;width:100%;height:auto}
}
@media print {
 html[data-pt-printing],html[data-pt-printing] body{margin:0!important;padding:0!important;min-height:0!important;height:auto!important;overflow:visible!important;background:#fff!important}
 html[data-pt-printing] body > :not([data-pt-print-root]){display:none!important}
 html[data-pt-printing] [data-pt-print-root],html[data-pt-printing] [data-pt-paper]{
  position:static!important;display:block!important;inset:auto!important;background:white!important;
  width:auto!important;max-width:none!important;margin:0!important;padding:0!important;min-height:0!important;
  height:auto!important;max-height:none!important;border:0!important;border-radius:0!important;box-shadow:none!important;overflow:visible!important
 }
 html[data-pt-printing] [data-pt-controls]{display:none!important}
 html[data-pt-printing] [data-pt-sheet]{
  position:relative!important;display:block!important;width:var(--pt-w)!important;height:var(--pt-ink)!important;
  margin:0!important;padding:0!important;overflow:hidden!important;break-inside:avoid
 }
 html[data-pt-printing] [data-pt-sheet]+[data-pt-sheet]{break-before:page;page-break-before:always}
 html[data-pt-printing] [data-pt-sheet] img{
  position:absolute!important;inset:0 auto auto 0!important;display:block!important;
  width:var(--pt-w)!important;height:var(--pt-h)!important;max-width:none!important;max-height:none!important;
  margin:0!important;padding:0!important;object-fit:fill!important;
 }
}
`;

export default function PriceTicketNativePrint({job,onClose}:{job:TicketPrintJob;onClose:()=>void}){
 const [pages,setPages]=useState<PrintPage[]|null>(null),[error,setError]=useState(""),[progress,setProgress]=useState("");
 const paper=useRef<HTMLDivElement>(null),started=useRef(false),style=useRef<HTMLStyleElement|null>(null);
 useEffect(()=>{
  const ctrl=new AbortController();let result:PrintPage[]=[];
  preparePages(job.src,ctrl.signal,(n,total)=>setProgress(`${n}/${total} halaman`)).then(next=>{
   result=next;
   if(!ctrl.signal.aborted)setPages(next);else for(const page of next)URL.revokeObjectURL(page.url);
  }).catch(e=>{if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:"Gagal menyiapkan cetak langsung.")});
  return()=>{
   ctrl.abort();for(const page of result)URL.revokeObjectURL(page.url);
   document.documentElement.removeAttribute(ROOT);style.current?.remove();
   if(job.trigger?.isConnected)job.trigger.focus({preventScroll:true});
  };
 },[job]);
 function showOptions(){
  if(!pages?.length||!paper.current)return;
  if(typeof window.print!=="function"){setError("Cetak langsung tidak tersedia di browser ini.");return;}
  if(!style.current){
   const rule=document.createElement("style");
   rule.textContent=`@page { size:${mm(pages[0].width)} ${mm(pages[0].height)}; margin:0; }`;
   document.head.append(rule);style.current=rule;
  }
  document.documentElement.setAttribute(ROOT,"");
  paper.current.getBoundingClientRect();
  try{window.print()}catch{setError("Menu cetak belum terbuka. Coba tombol Print atau buka PDF asli.")}
 }
 useEffect(()=>{
  if(!pages||started.current)return;
  const frame=requestAnimationFrame(()=>{started.current=true;showOptions()});
  return()=>cancelAnimationFrame(frame);
 // Use the freshly rendered, decoded document once per request.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[pages]);
 useEffect(()=>{
  function onKey(event:KeyboardEvent){if(event.key==="Escape")onClose()}
  window.addEventListener("keydown",onKey);
  return()=>window.removeEventListener("keydown",onKey);
 },[onClose]);
 return createPortal(<div className={styles.modal} data-pt-print-root role="dialog" aria-modal="true" aria-label="Cetak Price Ticket">
  <div className={styles.modalCard} data-pt-paper ref={paper}>
   <header data-pt-controls><div><strong>{job.title}</strong><span>{pages?`${pages.length} halaman · ukuran dokumen asli`:"Cetak Price Ticket"}</span></div><button type="button" aria-label="Tutup cetak" onClick={onClose}><X size={20}/></button></header>
   {!pages&&!error?<p data-pt-controls role="status" style={{padding:"18px"}}>Menyiapkan cetak… {progress}</p>:null}
   {error?<p data-pt-controls role="alert" style={{padding:"18px"}}>{error}</p>:null}
   {pages?.map((page,i)=><div key={page.url} data-pt-sheet style={{"--pt-w":mm(page.width),"--pt-h":mm(page.height),"--pt-ink":mm(page.inkHeight)} as CSSProperties}><img loading="eager" src={page.url} alt={`Price Ticket halaman ${i+1}`}/></div>)}
   <footer data-pt-controls>
    {pages||/PDF asli|PDF aslinya/.test(error)?<a href={job.src} target="_blank" rel="noopener noreferrer">Buka PDF</a>:error&&job.word?<a href={job.word}>Unduh Word terbaru</a>:null}
    <button type="button" disabled={!pages} onClick={showOptions}><Printer size={18}/> Print</button>
   </footer>
  </div>
  <style>{css}</style>
 </div>,document.body)
}
