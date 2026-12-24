"use client";

import {useEffect,useRef,useState} from "react";
import {FileDown,Share2} from "lucide-react";
import {shareWasCancelled} from "@/lib/m238-share-cancelled";

const TTL=60_000;
type Photo={file:File;url:string;started:number;period:string};
const currentDate=()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date());
export default function HomeAchievementShare(){
 const[photo,setPhoto]=useState<Photo|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const sequence=useRef(0),sharing=useRef(false),preparing=useRef(false);
 const reset=()=>{sequence.current++;preparing.current=false;setBusy(false);setPhoto(null);setNotice("")};
 useEffect(()=>{window.addEventListener("m238:data-activity",reset);return()=>{sequence.current++;window.removeEventListener("m238:data-activity",reset)}},[]);
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo.url)},[photo]);
 const expired=(p:Photo)=>Date.now()-p.started>=TTL||p.period!==currentDate();
 function expire(){reset();setNotice("Preview kedaluwarsa. Buat ulang untuk mendapatkan data terbaru.")}
 useEffect(()=>{if(!photo)return;const timer=window.setTimeout(expire,Math.max(0,TTL-(Date.now()-photo.started)));return()=>window.clearTimeout(timer)},[photo]);
 async function prepare(){
  if(preparing.current)return;
  preparing.current=true;
  const token=++sequence.current,started=Date.now(),period=currentDate();
  setBusy(true);setNotice("");setPhoto(null);
  try{
   const {fetchHomeAchievement,makeHomeAchievementPicture}=await import("@/lib/m238-home-achievement-picture");
   const report=await fetchHomeAchievement();
   if(report.period!==period.slice(0,7))throw Error("Periode berubah; buat ulang report.");
   const blob=await makeHomeAchievementPicture(report);
   if(sequence.current!==token)return;
   if(Date.now()-started>=TTL||period!==currentDate()){expire();return}
   const file=new File([blob],`M238-Daily-Achievement-${period}-${started}.png`,{type:"image/png"});
   setPhoto({file,url:URL.createObjectURL(file),started,period});
  }catch(e){if(sequence.current===token)setNotice(e instanceof Error?e.message:"Data terbaru belum berhasil dibaca. Coba lagi.")}
  finally{if(sequence.current===token){preparing.current=false;setBusy(false)}}
 }
 async function share(){
  if(!photo||sharing.current)return;
  if(expired(photo)){expire();return}
  sharing.current=true;setNotice("");
  try{
   if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[photo.file]}))){
    await navigator.share({files:[photo.file],title:"M238 Daily Achievement",text:"Digimap PIM 2 · Daily Achievement"});
   }else setNotice("Share foto belum didukung. Unduh PNG, lalu kirim ke WhatsApp.")
  }catch(e){if(!shareWasCancelled(e))setNotice("Share belum berhasil. Unduh PNG untuk dikirim manual.")}
  finally{sharing.current=false}
 }
 return <div data-home-achievement-share className="space-y-2">
  <button type="button" className="flex w-full items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-3 text-sm font-bold text-blue-800 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-200" disabled={busy} onClick={()=>void prepare()}><Share2 size={18}/>{busy?"Menyiapkan data terbaru…":"Daily Achievement · Bulan berjalan"}</button>
  <p className="px-1 text-xs text-slate-500 dark:text-slate-300">Sales terakhir, MTD, gap, estimasi, target per hari tersisa dan Point Store 60/30/10.</p>
  {photo&&!expired(photo)?<div className="space-y-2 rounded-xl border bg-white p-3 dark:bg-slate-950">
   <img className="w-full rounded-lg border" src={photo.url} alt="Preview Daily Achievement M238"/>
   <button type="button" className="flex w-full items-center gap-2 rounded-lg bg-blue-700 px-3 py-3 font-bold text-white" onClick={()=>void share()}><Share2 size={17}/>Share foto ke WhatsApp</button>
   <a className="inline-flex items-center gap-2 p-2 text-sm font-bold text-blue-700 dark:text-blue-300" href={photo.url} download={photo.file.name} onClick={e=>{if(expired(photo)){e.preventDefault();expire()}}}><FileDown size={17}/>Unduh PNG</a>
  </div>:null}
  {notice?<p role="status" className="text-sm font-semibold text-amber-700 dark:text-amber-300">{notice}</p>:null}
 </div>
}
