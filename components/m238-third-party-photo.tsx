"use client";

import {useEffect,useRef,useState} from "react";
import {FileDown,Share2,X} from "lucide-react";
import {shareWasCancelled} from "@/lib/m238-share-cancelled";
import {thirdPartyPicture,type ThirdPartyPhotoData} from "@/lib/m238-third-party-picture";

export default function ThirdPartyPhoto({data}:{data:ThirdPartyPhotoData}){
 const [photo,setPhoto]=useState<{file:File;url:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const dialog=useRef<HTMLDialogElement>(null),url=useRef<string|null>(null),epoch=useRef(0);
 useEffect(()=>()=>{epoch.current++;if(url.current)URL.revokeObjectURL(url.current)},[]);
 useEffect(()=>{
  if(!photo)return;
  const node=dialog.current;if(!node)return;
  if(typeof node.showModal==="function")node.showModal();
  else{node.setAttribute("open","");node.classList.add("m238m-target-photo-fallback")}
  return()=>{if(node.open&&typeof node.close==="function")node.close()};
 },[photo]);
 const close=()=>{if(url.current)URL.revokeObjectURL(url.current);url.current=null;setPhoto(null);setError("")};
 const prepare=async()=>{
  if(busy)return;
  const id=++epoch.current;
  setBusy(true);setError("");
  try{
   const blob=await thirdPartyPicture(data);
   if(id!==epoch.current)return;
   const slug=(data.supplier||"semua-vendor").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50)||"vendor";
   const period=data.periodLabel.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,80);
   const file=new File([blob],`M238-Third-Party-${data.mode==="week"?"weekly":"monthly"}-${period}-${slug}.png`,{type:"image/png"});
   if(url.current)URL.revokeObjectURL(url.current);
   url.current=URL.createObjectURL(blob);
   setPhoto({file,url:url.current});
  }catch{if(id===epoch.current)setError("Foto belum berhasil dibuat. Coba lagi.")}
  finally{if(id===epoch.current)setBusy(false)}
 };
 const download=()=>{if(!photo)return;const a=document.createElement("a");a.href=photo.url;a.download=photo.file.name;a.click()};
 const share=async()=>{
  if(!photo)return;
  setError("");
  try{
   const files=[photo.file];
   if(navigator.share&&(!navigator.canShare||navigator.canShare({files})))await navigator.share({files});
   else{download();setError("Foto diunduh. Lampirkan fotonya di WhatsApp.")}
  }catch(e){if(!shareWasCancelled(e))setError("Foto belum bisa dibagikan. Pakai Unduh PNG.")}
 };
 return <>
  <button type="button" className="m238m-primary" disabled={busy||!data.rows.length} onClick={()=>void prepare()}><Share2 size={17}/>{busy?"Menyiapkan foto…":data.supplier?"Share foto staff ke WhatsApp":"Share foto semua vendor ke WhatsApp"}</button>
  {photo?<dialog ref={dialog} className="m238m-target-photo-dialog" aria-label="Preview foto Third Party" onCancel={e=>{e.preventDefault();close()}}>
   <header><div><strong>Preview foto Third Party</strong><small>{data.supplier||"Semua vendor"} · {data.periodLabel}</small></div><button type="button" className="m238m-mini-action" aria-label="Tutup preview foto" onClick={close}><X size={18}/></button></header>
   <div className="m238m-target-photo-body"><img src={photo.url} alt={data.supplier?`Tabel penjualan staff ${data.supplier}`:"Tabel penjualan semua vendor"}/></div>
   <footer><div className="m238m-form-actions"><button type="button" className="m238m-primary" onClick={()=>void share()}><Share2 size={15}/>Bagikan ke WA</button><button type="button" className="m238m-cancel" onClick={download}><FileDown size={15}/>Unduh PNG</button></div>{error?<p role="status" className="m238m-notice">{error}</p>:null}</footer>
  </dialog>:error?<p role="status" className="m238m-notice">{error}</p>:null}
 </>;
}
