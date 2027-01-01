"use client";
import {useState} from "react";
import {Share2,FileDown} from "lucide-react";
import {renderReminderPhoto,type ReminderPhotoData} from "@/lib/reminder-whatsapp";

export default function ReminderPhotoShare({data}:{data:ReminderPhotoData}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const download=()=>{
  try{
   const {url,file}=renderReminderPhoto(data),link=document.createElement("a");
   link.href=url;link.download=file.name;document.body.appendChild(link);link.click();link.remove();
   setNotice("PNG dibuat. Pilih foto tersebut saat mengirim ke grup WhatsApp.");
  }catch{setNotice("Foto belum bisa dibuat. Coba lagi.")}
 };
 const share=async()=>{
  if(busy)return;
  setNotice("");
  try{
   const {file}=renderReminderPhoto(data);
   if(!navigator.share||!navigator.canShare?.({files:[file]})){
    setNotice("Share foto langsung tidak didukung browser ini. Gunakan Unduh PNG.");
    return;
   }
   setBusy(true);
   // Files only: WhatsApp receives a real PNG rather than a text message/link.
   await navigator.share({files:[file]});
  }catch(error){
   if(!(error instanceof Error&&error.name==="AbortError"))setNotice("Share foto belum berhasil. Coba lagi atau Unduh PNG.");
  }finally{setBusy(false)}
 };
 return <div style={{display:"grid",gap:6,marginTop:10,flexShrink:0}}>
  <button type="button" disabled={busy} onClick={()=>void share()} style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,minHeight:44,width:"100%",padding:"9px 12px",borderRadius:12,border:"none",background:"#16794b",color:"#fff",font:"inherit",fontWeight:750,cursor:"pointer"}}><Share2 size={17} aria-hidden="true"/>{busy?"Membuka share…":"Share Foto ke WhatsApp"}</button>
  <button type="button" disabled={busy} onClick={download} style={{display:"flex",alignItems:"center",justifyContent:"center",gap:7,minHeight:34,border:0,background:"transparent",color:"inherit",font:"inherit",fontWeight:650,cursor:"pointer"}}><FileDown size={15} aria-hidden="true"/>Unduh PNG</button>
  {notice?<small role="status" style={{fontSize:12,lineHeight:1.35}}>{notice}</small>:null}
 </div>
}
