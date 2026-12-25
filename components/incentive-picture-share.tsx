"use client";
import {useEffect,useRef,useState} from "react";
import {Share2,FileDown} from "lucide-react";
import {makeIncentivePicture,incentiveModeLabels,type IncentiveData,type IncentiveMode} from "@/lib/m238-incentive-picture";
import {shareWasCancelled} from "@/lib/m238-share-cancelled";

type Photo={file:File;url:string;source:IncentiveData;mode:IncentiveMode};
export default function IncentivePictureShare({data}:{data:IncentiveData}){
 const[mode,setMode]=useState<IncentiveMode>("summary"),[photo,setPhoto]=useState<Photo|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const run=useRef(0),preparing=useRef(false),sharing=useRef(false);
 const reset=()=>{run.current++;preparing.current=false;setPhoto(null);setBusy(false);setNotice("")};
 useEffect(()=>{reset();return()=>{run.current++;preparing.current=false}},[data]);
 useEffect(()=>{window.addEventListener("m238:data-activity",reset);return()=>window.removeEventListener("m238:data-activity",reset)},[]);
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo.url)},[photo]);
 const displayed=photo?.source===data&&photo.mode===mode?photo:null;
 async function prepare(){
  if(preparing.current)return;
  preparing.current=true;const token=++run.current;setBusy(true);setNotice("");setPhoto(null);
  try{
   const blob=await makeIncentivePicture(data,mode,new Date().toISOString());
   if(run.current!==token)return;
   const file=new File([blob],`M238-Incentive-${data.from}-${data.to}-${mode}.png`,{type:"image/png"});
   setPhoto({file,url:URL.createObjectURL(file),source:data,mode});
  }catch(e){if(run.current===token)setNotice(e instanceof Error?e.message:"Gambar belum bisa dibuat. Coba lagi.")}
  finally{if(run.current===token){preparing.current=false;setBusy(false)}}
 }
 async function share(){
  if(!displayed||sharing.current)return;sharing.current=true;setNotice("");
  try{const files=[displayed.file];if(navigator.share&&(!navigator.canShare||navigator.canShare({files})))await navigator.share({files,title:"M238 · Estimasi Incentive Staff"});
   else setNotice("Share foto belum didukung. Unduh PNG untuk dikirim lewat WhatsApp.");
  }catch(e){if(!shareWasCancelled(e))setNotice("Share belum berhasil. Unduh PNG untuk dikirim manual.")}
  finally{sharing.current=false}
 }
 return <section className="m238m-card space-y-2" aria-label="Share Incentive">
  <h3 className="text-sm font-bold">Share Incentive Staff</h3>
  <p className="text-xs text-slate-500 dark:text-slate-300">Gambar laporan mengikuti periode dan estimasi yang sedang ditampilkan. Bukan status pencairan.</p>
  <div className="flex flex-wrap gap-2" role="group" aria-label="Tampilan incentive">{Object.entries(incentiveModeLabels).map(([key,label])=><button type="button" key={key} aria-pressed={mode===key} className={`rounded-xl border px-3 py-2 text-xs font-bold ${mode===key?"border-blue-500 bg-blue-50 text-blue-800 dark:bg-slate-800 dark:text-blue-200":"border-slate-200 dark:border-slate-700"}`} onClick={()=>{if(key!==mode){reset();setMode(key as IncentiveMode)}}}>{label}</button>)}</div>
  <button className="m238m-primary" type="button" disabled={busy} onClick={()=>void prepare()}><Share2 size={17}/>{busy?"Menyiapkan gambar…":"Siapkan foto WhatsApp"}</button>
  {displayed?<div className="space-y-2"><img src={displayed.url} alt={`Preview incentive ${incentiveModeLabels[mode]}`} className="w-full rounded-xl border"/><button type="button" className="m238m-primary" onClick={()=>void share()}><Share2 size={17}/>Share foto ke WhatsApp</button><a download={displayed.file.name} href={displayed.url} className="flex items-center gap-2 p-2 text-sm font-bold text-blue-700 dark:text-blue-300"><FileDown size={17}/>Unduh PNG</a></div>:null}
  {notice?<p role="status" className="text-sm text-amber-700 dark:text-amber-300">{notice}</p>:null}
 </section>;
}
