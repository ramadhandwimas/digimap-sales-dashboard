"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";

export default function PriceTicketPdfPreview({src,title,fullPage=false,thumbnailFallback}:{src:string;title:string;fullPage?:boolean;thumbnailFallback?:ReactNode}){
 const canvasRef=useRef<HTMLCanvasElement>(null),[failure,setFailure]=useState<{src:string;message:string}|null>(null),[painted,setPainted]=useState("");
 const thumbnail=thumbnailFallback!=null;
 useEffect(()=>{const controller=new AbortController();let stopped=false,task:{destroy:()=>Promise<void>;promise:Promise<any>}|null=null;(async()=>{try{
  setFailure(null);const pdfjs=await import("pdfjs-dist/legacy/build/pdf.mjs"),base=`/pdf-assets/${pdfjs.version}/`;
  pdfjs.GlobalWorkerOptions.workerSrc=`${base}pdf.worker.min.mjs`;
  if(stopped)return;
  const response=await fetch(src,{cache:"no-store",signal:controller.signal});if(!response.ok||!response.headers.get("content-type")?.includes("application/pdf")){const body=await response.json().catch(()=>({}));throw new Error(body.error||"Preview PDF sementara gagal dimuat.")}
  const bytes=new Uint8Array(await response.arrayBuffer());if(stopped)return;
  task=pdfjs.getDocument({data:bytes,cMapUrl:`${base}cmaps/`,cMapPacked:true,standardFontDataUrl:`${base}standard_fonts/`,wasmUrl:`${base}wasm/`,iccUrl:`${base}iccs/`,enableXfa:false,stopAtErrors:true});
  const pdfDocument=await task.promise,page=await pdfDocument.getPage(1),viewport=page.getViewport({scale:thumbnail?1.15:1.8}),canvas=canvasRef.current;if(stopped||!canvas)return;
  const source=window.document.createElement("canvas"),sourceContext=source.getContext("2d");if(!sourceContext)throw new Error("Canvas preview tidak tersedia.");
  source.width=Math.round(viewport.width);source.height=Math.round(viewport.height);
  await page.render({canvas:source,canvasContext:sourceContext,viewport}).promise;
  if(stopped)return;
  // Seluruh master memakai halaman A4 yang sama, sedangkan object ticket berada
  // pada area atas. Preview hanya memfokuskan object; PDF cetak tetap halaman asli.
  const crop=fullPage?{x:0,y:0,width:source.width,height:source.height}:{x:Math.round(source.width*.045),y:Math.round(source.height*.04),width:Math.round(source.width*.91),height:Math.round(source.height*.52)};
  canvas.width=crop.width;canvas.height=crop.height;const context=canvas.getContext("2d");if(!context)throw new Error("Canvas preview tidak tersedia.");
  context.drawImage(source,crop.x,crop.y,crop.width,crop.height,0,0,crop.width,crop.height);setPainted(src);
 }catch(reason){if(!stopped)setFailure({src,message:reason instanceof Error?reason.message:"Preview PDF gagal dimuat."})}
 finally{const completed=task;task=null;void completed?.destroy().catch(()=>{})}})();
 return()=>{stopped=true;controller.abort();const active=task;task=null;void active?.destroy().catch(()=>{})}},[src,fullPage,thumbnail]);
 const ready=painted===src&&failure?.src!==src;
 return <div aria-label={`Preview ${title}`} data-price-ticket-rendered={ready?"true":undefined}>{!ready&&thumbnail?thumbnailFallback:null}{!thumbnail&&failure?.src===src?<p role="alert">{failure.message}</p>:null}<canvas ref={canvasRef} hidden={!ready}/></div>
}
