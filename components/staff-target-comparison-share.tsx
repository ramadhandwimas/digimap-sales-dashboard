"use client";
import {useEffect,useRef,useState} from "react";
import {Share2,FileDown} from "lucide-react";
import {shareWasCancelled} from "@/lib/m238-share-cancelled";
import {comparisonLabels,type ComparisonMode} from "@/lib/m238-staff-target-comparison-picture";

const TTL=60_000;
type ShareKind="target"|"comparison";
type Photo={file:File;url:string;at:number;period:string;mode:ComparisonMode;kind:ShareKind};
export default function StaffTargetComparisonShare({period,initialMode="combined",kind="comparison"}:{period:string;initialMode?:ComparisonMode;kind?:ShareKind}){
 const targetOnly=kind==="target",title=targetOnly?"Share Target Staff":"Share Comparison Target Staff";
 const [mode,setMode]=useState<ComparisonMode>(initialMode),[photo,setPhoto]=useState<Photo|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const seq=useRef(0),preparing=useRef(false),sharing=useRef(false);
 const reset=()=>{seq.current++;preparing.current=false;setPhoto(null);setBusy(false);setNotice("")};
 useEffect(()=>{reset();setMode(initialMode)},[period,initialMode,kind]);
 useEffect(()=>{window.addEventListener("m238:data-activity",reset);return()=>{seq.current++;window.removeEventListener("m238:data-activity",reset)}},[]);
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo.url)},[photo]);
 const expired=(p:Photo)=>Date.now()-p.at>=TTL||p.period!==period||p.mode!==mode||p.kind!==kind;
 function expire(){reset();setNotice("Preview kedaluwarsa. Siapkan ulang untuk mengambil data terbaru.")}
 useEffect(()=>{if(!photo)return;const t=window.setTimeout(expire,Math.max(0,TTL-(Date.now()-photo.at)));return()=>window.clearTimeout(t)},[photo]);
 async function prepare(){
  if(preparing.current)return;
  preparing.current=true;setBusy(true);setPhoto(null);setNotice("");
  const token=++seq.current,at=Date.now();
  try{
   const checkedAt=()=>new Date().toISOString();
   let blob:Blob;
   if(targetOnly){
    const {fetchStaffTargetOnly,makeStaffTargetOnlyPicture}=await import("@/lib/m238-staff-target-only-picture");
    blob=await makeStaffTargetOnlyPicture(await fetchStaffTargetOnly(period),checkedAt());
   }else{
    const {fetchStaffComparison,makeStaffComparisonPicture}=await import("@/lib/m238-staff-target-comparison-picture");
    blob=await makeStaffComparisonPicture(await fetchStaffComparison(period),mode,checkedAt());
   }
   if(seq.current!==token)return;
   if(Date.now()-at>=TTL){expire();return}
   const file=new File([blob],targetOnly?`M238-Target-Staff-${period}.png`:`M238-Comparison-Staff-${period}-${mode}.png`,{type:"image/png"});
   setPhoto({file,url:URL.createObjectURL(file),at,period,mode,kind});
  }catch(e){if(seq.current===token)setNotice(e instanceof Error?e.message:"Report belum dapat dibuat. Coba lagi.")}
  finally{if(seq.current===token){preparing.current=false;setBusy(false)}}
 }
 async function share(){
  if(!photo||sharing.current)return;if(expired(photo)){expire();return}
  sharing.current=true;setNotice("");
  try{const files=[photo.file];if(navigator.share&&(!navigator.canShare||navigator.canShare({files})))await navigator.share({files,title:targetOnly?`M238 Target Staff · ${period}`:`M238 Comparison Target Staff · ${comparisonLabels[mode]}`});else setNotice("Share foto belum didukung. Unduh PNG dan lampirkan di WhatsApp.")}
  catch(e){if(!shareWasCancelled(e))setNotice("Share belum berhasil. Unduh PNG untuk dikirim manual.")}
  finally{sharing.current=false}
 }
 return <section className="space-y-2 rounded-2xl border bg-white p-3 dark:bg-slate-900" aria-label={title}>
  <div className="text-sm font-bold">{title}</div>
  <p className="text-xs text-slate-500 dark:text-slate-300">{targetOnly?"Foto target bulanan Value, Device, ACC, VAS per staff. Tanpa pencapaian. Mengikuti bulan dashboard.":"Semua kategori: aktual dan target total, serta %Ach Device, ACC, VAS. Pilih satu kategori untuk nominal dan gap. Mengikuti bulan dashboard."}</p>
  {!targetOnly?<div className="flex flex-wrap gap-2" role="group" aria-label="Kategori target staff">
   {Object.entries(comparisonLabels).map(([k,label])=><button type="button" key={k} aria-pressed={mode===k} className={`rounded-xl px-3 py-2 text-xs font-bold border ${mode===k?"border-blue-500 bg-blue-50 text-blue-800 dark:bg-slate-800 dark:text-blue-200":"border-slate-200 dark:border-slate-700"}`} onClick={()=>{if(k!==mode){reset();setMode(k as ComparisonMode)}}}>{label}</button>)}
  </div>:null}
  <button type="button" disabled={busy} className="m238m-primary" onClick={()=>void prepare()}><Share2 size={17}/>{busy?"Menyiapkan data terbaru…":"Siapkan foto WhatsApp"}</button>
  {photo&&!expired(photo)?<div className="space-y-2"><img className="w-full rounded-xl border" src={photo.url} alt={targetOnly?`Preview target staff ${period}`:`Preview comparison target ${comparisonLabels[mode]}`}/><button type="button" className="m238m-primary" onClick={()=>void share()}><Share2 size={17}/>Share foto ke WhatsApp</button><a className="inline-flex items-center gap-2 p-2 text-sm font-bold text-blue-700 dark:text-blue-300" href={photo.url} download={photo.file.name} onClick={e=>{if(expired(photo)){e.preventDefault();expire()}}}><FileDown size={17}/>Unduh PNG</a></div>:null}
  {notice?<p role="status" className="text-sm font-semibold text-amber-700 dark:text-amber-300">{notice}</p>:null}
 </section>;
}
