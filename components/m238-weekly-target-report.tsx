"use client";

import {useEffect,useId,useRef,useState,type ButtonHTMLAttributes,type PointerEvent,type ReactNode} from "react";
import {ChevronRight,FileDown,Share2,Target,X} from "lucide-react";
import {TARGET_LABELS,targetProgressMetric,type TargetMode,type TargetProgress,type TargetProgressRow} from "@/lib/m238-target-progress";
import {appleWeeksInMonth,appleWeekOption,type WeekPeriod} from "@/lib/m238-week-periods";
import {TEAM_TARGET_KEYS,type TeamTargetKind} from "@/lib/m238-team-monthly-targets";
import {targetDate,targetMoney,targetPercent,targetProgressPicture} from "@/lib/m238-target-progress-picture";
import {shareWasCancelled} from "@/lib/m238-share-cancelled";

const now=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date());
const monthName=(period:string)=>new Date(period+"-01T00:00:00Z").toLocaleDateString("id-ID",{month:"long",year:"numeric",timeZone:"UTC"});
type Photo={file:File;url:string;key:string};
type TargetView="combined"|"category";
const photoDialogFallback="m238m-target-photo-fallback";
type Tap={id:number;x:number;y:number;scroll:number;blocked:boolean};
const scrollPosition=()=>typeof window==="undefined"?0:window.scrollY;
function TargetTapButton({onPress,children,...props}:Omit<ButtonHTMLAttributes<HTMLButtonElement>,"onClick">&{onPress:()=>void}){
 const gesture=useRef<Tap|null>(null);
 function update(e:PointerEvent<HTMLButtonElement>){
  const g=gesture.current;if(!g||g.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-g.x,e.clientY-g.y)>10||Math.abs(scrollPosition()-g.scroll)>6)g.blocked=true;
 }
 return <button {...props} type="button"
  onPointerDown={e=>{gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,scroll:scrollPosition(),blocked:false}}}
  onPointerMove={update} onPointerUp={update}
  onPointerCancel={e=>{if(gesture.current?.id===e.pointerId)gesture.current.blocked=true}}
  onClick={e=>{const g=gesture.current;if(e.detail!==0&&g&&(g.blocked||Math.abs(scrollPosition()-g.scroll)>6))return;onPress()}}>{children}</button>
}
function StaffTargetAccordion({name,label,open,onToggle,children}:{name:string;label:string;open:boolean;onToggle:()=>void;children:ReactNode}){
 const id=useId();
 return <div className="m238m-target-combined-person">
  <TargetTapButton className="m238m-target-staff-toggle" aria-expanded={open} aria-controls={id} onPress={onToggle}><ChevronRight size={16} aria-hidden="true"/><strong>{name}</strong><span>{label}</span></TargetTapButton>
  <div id={id} hidden={!open}>{open?children:null}</div>
 </div>;
}

function PhotoPreview({photo,label,close,share,download,error}:{photo:Photo;label:string;close:()=>void;share:()=>void;download:()=>void;error:string}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const dialog=ref.current;if(!dialog)return;
  const root=document.documentElement,old=root.style.overflow;root.style.overflow="hidden";
  if(typeof dialog.showModal==="function"){if(!dialog.open)dialog.showModal()}
  else{dialog.setAttribute("open","");dialog.classList.add(photoDialogFallback)}
  return()=>{root.style.overflow=old;if(dialog.open&&typeof dialog.close==="function")dialog.close()};
 },[]);
 return <dialog ref={ref} className="m238m-target-photo-dialog" aria-label="Preview foto" onCancel={e=>{e.preventDefault();close()}}>
  <header><div><strong>Preview foto</strong><small>{label}</small></div><button className="m238m-mini-action" aria-label="Tutup preview foto" type="button" onClick={close}><X size={18}/></button></header>
  <div className="m238m-target-photo-body"><img src={photo.url} alt={`Foto target ${label}`}/></div>
  <footer><div className="m238m-form-actions"><button className="m238m-primary" onClick={share}><Share2 size={15}/>Bagikan ke WA</button><button className="m238m-cancel" onClick={download}><FileDown size={15}/>Unduh PNG</button></div>{error?<p role="status" className="m238m-notice">{error}</p>:null}</footer>
 </dialog>;
}
export default function WeeklyTargetReport({period,anchor,anchorLabel,selected,weekPeriods=[]}:{period:string;anchor?:string;anchorLabel?:string;selected?:string;weekPeriods?:WeekPeriod[]}){
 const [expanded,setExpanded]=useState(false),[mode,setMode]=useState<TargetMode>("weekly"),[week,setWeek]=useState(""),[category,setCategory]=useState<TeamTargetKind>("amount");
 const [view,setView]=useState<TargetView>("combined");
 const [openedStaff,setOpenedStaff]=useState<{scope:string;rows:Record<string,boolean>}>({scope:"",rows:{}});
 const [results,setResults]=useState<Record<string,{key:string;data:TargetProgress}>>({}),[loadError,setLoadError]=useState<{key:string;text:string}|null>(null),[retry,setRetry]=useState(0);
 const photoEpoch=useRef(0), objectURL=useRef<string|null>(null);
 const [photo,setPhoto]=useState<Photo|null>(null),[photoBusy,setPhotoBusy]=useState(false),[photoError,setPhotoError]=useState("");
 const windows=appleWeeksInMonth(period,weekPeriods).map(w=>w.from===anchor&&anchorLabel?{...w,label:anchorLabel}:w),today=now();
 const active=windows.find(w=>w.from===week)||windows.find(w=>w.from===selected)||windows.find(w=>w.from<=today&&w.to>=today)||windows.find(w=>w.from===anchor)||windows.at(-1)!;
 const weekLabel=active.label;
 const title=mode==="monthly"?monthName(period):weekLabel;
 const url=`/api/report-target-progress?period=${period}&mode=${mode}${mode==="weekly"?`&week=${active.from}`:""}`;
 const imageMode=view==="combined"?"combined":category;
 const staffOpen=(key:string)=>openedStaff.scope===url&&!!openedStaff.rows[key];
 const toggleStaff=(key:string)=>setOpenedStaff(previous=>{const rows=previous.scope===url?previous.rows:{};return {scope:url,rows:{...rows,[key]:!rows[key]}}});
 const closeAllStaff=()=>setOpenedStaff({scope:"",rows:{}});
 const requestKey=`${url}:${retry}`,photoKey=`${requestKey}:${imageMode}:${title}`,shownPhoto=photo?.key===photoKey?photo:null;
 const item=results[url],data=item?.data??null,updating=item?.key!==requestKey,error=loadError?.key===requestKey?loadError.text:null;
 const photoLabel=`${view==="combined"?"Gabungan":TARGET_LABELS[category]} · ${title}`;
 useEffect(()=>{
  if(!expanded)return;
  setLoadError(null);
  let disposed=false;const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),22000);
  fetch(url,{cache:"no-store",signal:controller.signal}).then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||"Target belum dapat dimuat.");if(!disposed)setResults(previous=>({...previous,[url]:{key:requestKey,data:j}}))})
    .catch(e=>{if(!disposed)setLoadError({key:requestKey,text:e.name==="AbortError"?"Waktu muat habis. Coba lagi.":e.message||"Target belum dapat dimuat."})})
    .finally(()=>clearTimeout(timer));
  return()=>{disposed=true;clearTimeout(timer);controller.abort()};
 },[expanded,requestKey,url]);
 useEffect(()=>()=>{photoEpoch.current++;if(objectURL.current)URL.revokeObjectURL(objectURL.current)},[]);
 const resetPhoto=()=>{photoEpoch.current++;if(objectURL.current){URL.revokeObjectURL(objectURL.current);objectURL.current=null}setPhoto(null);setPhotoError("");setPhotoBusy(false)};
 const download=()=>{if(!shownPhoto)return;const link=document.createElement("a");link.href=shownPhoto.url;link.download=shownPhoto.file.name;link.click()};
 const prepare=async()=>{
  if(!data||photoBusy||updating)return;
  const task=++photoEpoch.current;
  setPhotoBusy(true);setPhotoError("");
  try{
   const blob=await targetProgressPicture(data,imageMode,title);
   if(task!==photoEpoch.current)return;
   const file=new File([blob],`M238-target-${data.mode}-${data.from}-${imageMode==="combined"?"gabungan":imageMode}.png`,{type:"image/png"});
   if(objectURL.current)URL.revokeObjectURL(objectURL.current);
   objectURL.current=URL.createObjectURL(blob);
   setPhoto({file,url:objectURL.current,key:photoKey});
  }catch{if(task===photoEpoch.current)setPhotoError("Foto belum berhasil dibuat. Coba lagi.")}finally{if(task===photoEpoch.current)setPhotoBusy(false)}
 };
 const share=async()=>{
  if(!shownPhoto)return;
  try{
   const files=[shownPhoto.file];
   if(navigator.share&&(!navigator.canShare||navigator.canShare({files})))await navigator.share({files,title:`Target M238 · ${photoLabel}`});
   else{download();setPhotoError("Foto diunduh. Buka WhatsApp dan lampirkan fotonya.")}
  }catch(e){if(!shareWasCancelled(e))setPhotoError("Foto belum bisa dibagikan. Pakai Unduh PNG.")}
 };
 const renderCombined=(r:TargetProgressRow)=><div className="m238m-target-combined-grid">
  {TEAM_TARGET_KEYS.map(k=>{const v=targetProgressMetric(r,k);return <div className="m238m-target-combined-tile" key={k}><strong>{TARGET_LABELS[k]}</strong>
   <dl><div><dt>Target</dt><dd>{targetMoney(v.target)}</dd></div><div><dt>Aktual</dt><dd>{targetMoney(v.actual)}</dd></div><div><dt>Ach</dt><dd>{targetPercent(v.ach)}</dd></div><div><dt>Sisa</dt><dd className={v.gap===null?"":v.gap>0?"behind":"met"}>{targetMoney(v.gap)}</dd></div></dl>
  </div>})}
 </div>;
 const renderRow=(r:TargetProgressRow,store=false)=>{
  const v=targetProgressMetric(r,category);
  return <div className={`m238m-target-progress-row ${store?"store":""}`}><div><strong>{r.name}</strong><b className={v.gap===null?"":v.gap>0?"behind":"met"}>{r.targetExempt?"Tanpa target":v.gap===null?"Belum tersedia":v.gap>0?`Kurang ${targetMoney(v.gap)}`:"Target tercapai"}</b></div><dl><div><dt>Target</dt><dd>{targetMoney(v.target)}</dd></div><div><dt>Aktual</dt><dd>{targetMoney(v.actual)}</dd></div><div><dt>Ach</dt><dd>{targetPercent(v.ach)}</dd></div></dl></div>
 };
 return <section className="m238m-card m238m-target-progress" aria-label="Target dan Gap">
  <TargetTapButton className="m238m-target-progress-opener" aria-expanded={expanded} onPress={()=>{if(expanded)resetPhoto();setExpanded(!expanded)}}>
   <Target size={23}/><span><strong>Target &amp; Gap</strong><small>Mingguan dan bulanan · toko &amp; per staff</small></span><span>{expanded?"Tutup":"Buka"}</span>
  </TargetTapButton>
  {expanded?<div className="m238m-stack">
   <div className="m238m-segment">{(["weekly","monthly"] as const).map(m=><button key={m} className={mode===m?"active":""} aria-pressed={mode===m} onClick={()=>{if(mode!==m){resetPhoto();closeAllStaff();setMode(m)}}}>{m==="weekly"?"Mingguan":"Bulanan"}</button>)}</div>
   {mode==="weekly"?<label className="m238m-target-progress-period">Apple Week · {monthName(period)}<select aria-label="Week target" value={active.from} onChange={e=>{setWeek(e.target.value);closeAllStaff();resetPhoto()}}>{windows.map(w=><option key={w.from} value={w.from}>{appleWeekOption(w)}</option>)}</select><small>{targetDate(active.from)} s.d. {targetDate(active.to)}</small></label>:null}
   <div className="m238m-segment m238m-target-progress-view" aria-label="Model tampilan">
    <button className={view==="combined"?"active":""} aria-pressed={view==="combined"} onClick={()=>{if(view!=="combined"){resetPhoto();closeAllStaff();setView("combined")}}}>Gabungan</button>
    <button className={view==="category"?"active":""} aria-pressed={view==="category"} onClick={()=>{if(view!=="category"){resetPhoto();closeAllStaff();setView("category")}}}>Per kategori</button>
   </div>
   {view==="category"?<div className="m238m-segment m238m-target-progress-categories">{TEAM_TARGET_KEYS.map(k=><button key={k} className={category===k?"active":""} aria-pressed={category===k} onClick={()=>{if(category!==k){resetPhoto();setCategory(k)}}}>{TARGET_LABELS[k]}</button>)}</div>:null}
   {error?<><p role="alert" className="m238m-notice">{error}</p><button className="m238m-target-actual-toggle" onClick={()=>setRetry(v=>v+1)}>Coba lagi</button></>:null}
   {!data&&!error?<p className="m238m-notice" role="status">Memuat target dan aktual…</p>:null}
   {data?<><p className="m238m-target-progress-info">{mode==="monthly"?<>{targetDate(data.from)} s.d. {targetDate(data.to)}<br/></>:null}{data.asOf?`Aktual s.d. ${targetDate(data.asOf)}${data.live?" · termasuk data live (belum cutoff)":""}`:"Aktual belum tersedia"}</p>
    {data.missingTargetMonths?.length?<p className="m238m-target-progress-warning">Target Config {data.missingTargetMonths.map(monthName).join(" dan ")} belum lengkap. Target yang belum tersedia tidak dihitung; aktual tetap mengikuti Apple Week penuh.</p>:null}
    {data.missingDates.length?<p className="m238m-target-progress-warning">Belum ada data tercatat untuk {data.missingDates.length} hari. Aktual dan sisa target masih sementara.</p>:null}
    {Math.abs(data.shareTotal-1)>1e-7?<p className="m238m-target-progress-warning">Total bobot staff belum 100%. Target staff tetap sesuai Config.</p>:null}
    {updating&&!error?<p role="status" className="m238m-target-progress-info">Memperbarui aktual…</p>:null}
    {view==="combined"?renderCombined(data.store):renderRow(data.store,true)}
    <button className="m238m-primary" disabled={photoBusy||updating||!data.asOf||(view==="combined"?TEAM_TARGET_KEYS.every(k=>data.store.target[k]===null):data.store.target[category]===null)} onClick={()=>void prepare()}><Share2 size={17}/>{photoBusy?"Menyiapkan foto…":"Siapkan foto WhatsApp"}</button>
    {shownPhoto?<PhotoPreview photo={shownPhoto} label={photoLabel} close={resetPhoto} share={()=>void share()} download={download} error={photoError}/>:null}
    {photoError&&!shownPhoto?<p role="status" className="m238m-notice">{photoError}</p>:null}
    <div className="m238m-section-head"><h2>Per staff</h2><button className="m238m-mini-action" onClick={()=>{resetPhoto();setRetry(v=>v+1)}}>Update aktual</button></div>
    {data.staff.map((r,i)=>{const key=JSON.stringify([r.name,data.staff.slice(0,i).filter(p=>p.name===r.name).length]);return view==="combined"?<StaffTargetAccordion key={key} name={r.name} label={r.targetExempt?"Tanpa target":`Sisa total: ${targetMoney(targetProgressMetric(r,"amount").gap)}`} open={staffOpen(key)} onToggle={()=>toggleStaff(key)}>{renderCombined(r)}</StaffTargetAccordion>:<div key={key}>{renderRow(r)}</div>})}
   </>:null}
  </div>:null}
 </section>
}
