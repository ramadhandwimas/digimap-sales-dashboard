"use client";

import {useEffect,useState} from "react";
import {FileDown,Share2,Target,X} from "lucide-react";
import {monthWeeks,TARGET_LABELS,targetProgressMetric,type TargetMode,type TargetProgress,type TargetProgressRow} from "@/lib/m238-target-progress";
import {TEAM_TARGET_KEYS,type TeamTargetKind} from "@/lib/m238-team-monthly-targets";
import {targetDate,targetMoney,targetPercent,targetProgressPicture} from "@/lib/m238-target-progress-picture";
import {shareWasCancelled} from "@/lib/m238-share-cancelled";

const now=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date());
const monthName=(period:string)=>new Date(period+"-01T00:00:00Z").toLocaleDateString("id-ID",{month:"long",year:"numeric",timeZone:"UTC"});
type Photo={file:File;url:string;key:string};
export default function WeeklyTargetReport({period,anchor,anchorLabel,selected}:{period:string;anchor?:string;anchorLabel?:string;selected?:string}){
 const [expanded,setExpanded]=useState(false),[mode,setMode]=useState<TargetMode>("weekly"),[week,setWeek]=useState(""),[category,setCategory]=useState<TeamTargetKind>("amount");
 const [result,setResult]=useState<{key:string;data:TargetProgress}|null>(null),[loadError,setLoadError]=useState<{key:string;text:string}|null>(null),[retry,setRetry]=useState(0);
 const [photo,setPhoto]=useState<Photo|null>(null),[photoBusy,setPhotoBusy]=useState(false),[photoError,setPhotoError]=useState("");
 const {windows}=monthWeeks(period),today=now();
 const active=windows.find(w=>w.start===week)||windows.find(w=>w.start===selected)||windows.find(w=>w.from<=today&&w.to>=today)||windows.find(w=>w.start===anchor)||windows.at(-1)!;
 const weekLabel=active.start===anchor&&anchorLabel?anchorLabel:"Apple Week";
 const title=mode==="monthly"?monthName(period):`${weekLabel} · ${monthName(period)}`;
 const url=`/api/report-target-progress?period=${period}&mode=${mode}${mode==="weekly"?`&week=${active.start}`:""}`;
 const requestKey=`${url}:${retry}`,photoKey=`${requestKey}:${category}`,shownPhoto=photo?.key===photoKey?photo:null;
 const data=result?.key===requestKey?result.data:null,error=loadError?.key===requestKey?loadError.text:null;
 useEffect(()=>{
  if(!expanded)return;
  let disposed=false;const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),22000);
  fetch(url,{cache:"no-store",signal:controller.signal}).then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||"Target belum dapat dimuat.");if(!disposed)setResult({key:requestKey,data:j})})
    .catch(e=>{if(!disposed)setLoadError({key:requestKey,text:e.name==="AbortError"?"Waktu muat habis. Coba lagi.":e.message||"Target belum dapat dimuat."})})
    .finally(()=>clearTimeout(timer));
  return()=>{disposed=true;clearTimeout(timer);controller.abort()};
 },[expanded,requestKey,url]);
 useEffect(()=>{return()=>{if(photo)URL.revokeObjectURL(photo.url)}},[photo]);
 const resetPhoto=()=>{setPhoto(null);setPhotoError("")};
 const download=()=>{if(!shownPhoto)return;const link=document.createElement("a");link.href=shownPhoto.url;link.download=shownPhoto.file.name;link.click()};
 const prepare=async()=>{
  if(!data||photoBusy)return;
  setPhotoBusy(true);setPhotoError("");
  try{
   const blob=await targetProgressPicture(data,category,title);
   const file=new File([blob],`M238-target-${data.mode}-${data.from}-${category}.png`,{type:"image/png"});
   setPhoto({file,url:URL.createObjectURL(blob),key:photoKey});
  }catch{setPhotoError("Foto belum berhasil dibuat. Coba lagi.")}finally{setPhotoBusy(false)}
 };
 const share=async()=>{
  if(!shownPhoto)return;
  try{
   const files=[shownPhoto.file];
   if(navigator.share&&(!navigator.canShare||navigator.canShare({files})))await navigator.share({files,title:`Target M238 · ${TARGET_LABELS[category]}`});
   else{download();setPhotoError("Foto diunduh. Buka WhatsApp dan lampirkan fotonya.")}
  }catch(e){if(!shareWasCancelled(e))setPhotoError("Foto belum bisa dibagikan. Pakai Unduh PNG.")}
 };
 const renderRow=(r:TargetProgressRow,store=false)=>{
  const v=targetProgressMetric(r,category);
  return <div className={`m238m-target-progress-row ${store?"store":""}`}><div><strong>{r.name}</strong><b className={v.gap===null?"":v.gap>0?"behind":"met"}>{v.gap===null?"Belum tersedia":v.gap>0?`Kurang ${targetMoney(v.gap)}`:"Target tercapai"}</b></div><dl><div><dt>Target</dt><dd>{targetMoney(v.target)}</dd></div><div><dt>Aktual</dt><dd>{targetMoney(v.actual)}</dd></div><div><dt>Ach</dt><dd>{targetPercent(v.ach)}</dd></div></dl></div>
 };
 return <section className="m238m-card m238m-target-progress" aria-label="Target dan Gap">
  <button className="m238m-target-progress-opener" aria-expanded={expanded} onClick={()=>{if(expanded)resetPhoto();setExpanded(!expanded)}}>
   <Target size={23}/><span><strong>Target &amp; Gap</strong><small>Mingguan dan bulanan · toko &amp; per staff</small></span><span>{expanded?"Tutup":"Buka"}</span>
  </button>
  {expanded?<div className="m238m-stack">
   <div className="m238m-segment">{(["weekly","monthly"] as const).map(m=><button key={m} className={mode===m?"active":""} aria-pressed={mode===m} onClick={()=>{setMode(m);resetPhoto()}}>{m==="weekly"?"Mingguan":"Bulanan"}</button>)}</div>
   {mode==="weekly"?<label className="m238m-target-progress-period">Week dalam {monthName(period)}<select aria-label="Week target" value={active.start} onChange={e=>{setWeek(e.target.value);resetPhoto()}}>{windows.map(w=><option key={w.start} value={w.start}>{w.start===anchor&&anchorLabel?`${anchorLabel} · `:""}{targetDate(w.from)} s.d. {targetDate(w.to)}</option>)}</select></label>:null}
   <div className="m238m-segment m238m-target-progress-categories">{TEAM_TARGET_KEYS.map(k=><button key={k} className={category===k?"active":""} aria-pressed={category===k} onClick={()=>{setCategory(k);resetPhoto()}}>{TARGET_LABELS[k]}</button>)}</div>
   {error?<><p role="alert" className="m238m-notice">{error}</p><button className="m238m-target-actual-toggle" onClick={()=>setRetry(v=>v+1)}>Coba lagi</button></>:null}
   {!data&&!error?<p className="m238m-notice" role="status">Memuat target dan aktual…</p>:null}
   {data?<><p className="m238m-target-progress-info">{targetDate(data.from)} s.d. {targetDate(data.to)}<br/>{data.asOf?`Aktual s.d. ${targetDate(data.asOf)}${data.live?" · termasuk data live (belum cutoff)":""}`:"Aktual belum tersedia"}</p>
    {data.missingDates.length?<p className="m238m-target-progress-warning">Belum ada data tercatat untuk {data.missingDates.length} hari. Aktual dan sisa target masih sementara.</p>:null}
    {Math.abs(data.shareTotal-1)>1e-7?<p className="m238m-target-progress-warning">Total bobot staff belum 100%. Target staff tetap sesuai Config.</p>:null}
    {renderRow(data.store,true)}
    <button className="m238m-primary" disabled={photoBusy||!data.asOf||data.store.target[category]===null} onClick={()=>void prepare()}><Share2 size={17}/>{photoBusy?"Menyiapkan foto…":"Siapkan foto WhatsApp"}</button>
    {shownPhoto?<div className="m238m-target-progress-preview"><div className="m238m-section-head"><h2>Preview foto</h2><button className="m238m-mini-action" aria-label="Tutup preview foto" onClick={resetPhoto}><X size={16}/></button></div><img src={shownPhoto.url} alt={`Foto target ${TARGET_LABELS[category]}, ${title}`}/><div className="m238m-form-actions"><button className="m238m-primary" onClick={()=>void share()}><Share2 size={15}/>Bagikan ke WA</button><button className="m238m-cancel" onClick={download}><FileDown size={15}/>Unduh PNG</button></div></div>:null}
    {photoError?<p role="status" className="m238m-notice">{photoError}</p>:null}
    <div className="m238m-section-head"><h2>Per staff</h2><button className="m238m-mini-action" onClick={()=>{resetPhoto();setRetry(v=>v+1)}}>Update aktual</button></div>
    {data.staff.map((r,i)=><div key={i}>{renderRow(r)}</div>)}
   </>:null}
  </div>:null}
 </section>
}
