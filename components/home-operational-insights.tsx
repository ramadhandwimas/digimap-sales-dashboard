"use client";
import {useEffect,useRef,useState} from "react";
import {ChevronDown,Activity,Target} from "lucide-react";
import {cachedJson} from "@/lib/m238-client-cache";
import {dailyFocus,dataStatusTone,jakartaDay,type FocusDaily,type HomeDataStatus,type HomeQueueSummary} from "@/lib/m238-home-operations";
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
const dateLabel=(v:string|null|undefined)=>v?new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(v.slice(0,10)+"T12:00:00+07:00")):"Belum tersedia";
const timeLabel=(v:string|undefined|null)=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date(v))+" WIB":"Belum tersedia";
// The badge is a lightweight aggregate: only a visible Home polls it. A
// failed request backs off; no Sheets roster read is required for this count.
export function useHomeQueueSummary(active:boolean,refreshKey:number){
 const[snapshot,setSnapshot]=useState<HomeQueueSummary|null>(null);
 useEffect(()=>{
  if(!active)return;
  let alive=true,timer:number|undefined,inflight=false,blocked=false,failures=0,lastAttempt=0,controller:AbortController|undefined;
  const clear=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined};
  const schedule=(delay:number)=>{clear();if(alive&&!blocked&&!document.hidden)timer=window.setTimeout(()=>void load(),delay)};
  const load=async()=>{
   if(!alive||inflight||blocked||document.hidden)return;
   clear();inflight=true;lastAttempt=Date.now();controller=new AbortController();
   const timeout=window.setTimeout(()=>controller?.abort(),10000);
   try{
    const res=await fetch("/api/transaction-queue?summary=1",{cache:"no-store",signal:controller.signal});
    if(res.status===401||res.status===403){blocked=true;throw Error("auth")}
    if(!res.ok)throw Error("queue");
    const data=await res.json() as HomeQueueSummary;
    if(data.date!==jakartaDay()||![data.waiting,data.checking].every(n=>Number.isInteger(n)&&n>=0))throw Error("invalid");
    if(alive){setSnapshot(data);failures=0;}
   }catch{if(alive){setSnapshot(null);failures++}}
   finally{window.clearTimeout(timeout);inflight=false;schedule(failures?300000:120000)}
  };
  const onVisible=()=>{if(document.hidden){clear();controller?.abort();return}if(Date.now()-lastAttempt>=60000)void load();else schedule(120000)};
  const onPageShow=()=>{if(!document.hidden&&Date.now()-lastAttempt>=15000)void load()};
  schedule(800);
  document.addEventListener("visibilitychange",onVisible);window.addEventListener("pageshow",onPageShow);
  return()=>{alive=false;clear();controller?.abort();document.removeEventListener("visibilitychange",onVisible);window.removeEventListener("pageshow",onPageShow)};
 },[active,refreshKey]);
 return active&&snapshot?.date===jakartaDay()?snapshot:null;
}
export default function HomeOperationalInsights({status,failed,refreshing,refreshKey}:{status?:HomeDataStatus;failed:boolean;refreshing:boolean;refreshKey:number}){
 const[expanded,setExpanded]=useState<"status"|"focus"|null>(null),[daily,setDaily]=useState<FocusDaily|null>(null),[dailyState,setDailyState]=useState<"idle"|"loading"|"ready"|"error">("idle");
 const lastDetailRefresh=useRef(refreshKey),detailOpen=expanded!==null,statusOpen=expanded==="status",focusOpen=expanded==="focus";
 const day=jakartaDay(),tone=dataStatusTone(status,day,Date.now(),failed,refreshing);
 // On-demand Daily Sales shares the existing canonical route and client cache.
 // Closed cards do not add Sheets requests to Home's primary load.
 useEffect(()=>{
  if(!detailOpen)return;
  let alive=true,stale=false;setDailyState("loading");setDaily(null);const force=refreshKey!==lastDetailRefresh.current;lastDetailRefresh.current=refreshKey;
  cachedJson<FocusDaily>(`/api/daily-fast?date=${day}`,60000,force,{persist:false,timeoutMs:30000,retries:0,onRefreshError:()=>{stale=true}}).then(data=>{if(alive){setDaily(stale?null:data);setDailyState(stale?"error":"ready")}}).catch(()=>{if(alive)setDailyState("error")});
  return()=>{alive=false};
 },[detailOpen,day,refreshKey]);
 const availableToday=tone==="Data terbaca"&&(status?.spwDate===day||status?.cutoffDate===day);
 const rows=daily&&availableToday?dailyFocus(daily,day):null;
 const committedAt=daily?.fastSource==="primary"&&daily.date===day?daily.fastUpdatedAt:null;
 return <section className="m238m-card m238m-ops-card m238m-ops-insights" aria-label="Pendukung penjualan">
   <div className="m238m-ops-switches">
    <button type="button" className="m238m-ops-head" aria-expanded={statusOpen} onClick={()=>setExpanded(v=>v==="status"?null:"status")}>
      <Activity size={18}/><span><strong>Status Data</strong><small>{tone}</small></span><ChevronDown size={15} className={statusOpen?"opened":""}/>
    </button>
    <button className="m238m-ops-head" type="button" aria-expanded={focusOpen} onClick={()=>setExpanded(v=>v==="focus"?null:"focus")}><Target size={18}/><span><strong>Daily Focus Staff</strong><small>Prioritas hari ini</small></span><ChevronDown size={15} className={focusOpen?"opened":""}/></button>
   </div>
    {statusOpen?<div className="m238m-ops-body"><dl><div><dt>Data SPW aktif</dt><dd>{dateLabel(status?.spwDate)}</dd></div><div><dt>Cache SPW terakhir</dt><dd>{dailyState==="loading"?"Memeriksa…":timeLabel(committedAt)}</dd></div><div><dt>Cut Off (tanggal penjualan terakhir)</dt><dd>{dateLabel(status?.cutoffDate)}</dd></div><div><dt>Snapshot sumber dibaca</dt><dd>{timeLabel(status?.snapshotAt)}</dd></div></dl><small>Waktu cache bukan waktu upload file. Status terbaca bukan audit kesamaan semua laporan.</small>{daily?.warning||daily?.fastWarning?<p className="m238m-ops-warning">{daily.warning||daily.fastWarning}</p>:null}{dailyState==="error"?<p className="m238m-ops-warning">Detail cache belum bisa diperiksa. Coba Refresh.</p>:null}</div>:null}
    {focusOpen?<div className="m238m-ops-body"><small>Gap target harian sesuai alokasi jadwal; urut dari achievement kategori terendah.</small>{dailyState==="loading"?<p role="status">Memuat data Daily Sales…</p>:dailyState==="error"||rows===null||failed?<p className="m238m-ops-warning">Data hari ini atau roster belum terverifikasi. Belum ada rekomendasi.</p>:rows.length===0?<p>Tidak ada gap terukur untuk staff terjadwal yang sudah masuk shift.</p>:<>{daily?.warning||daily?.fastWarning||daily?.targetRecoveryWarning?<p className="m238m-ops-warning">{daily.warning||daily.fastWarning||daily.targetRecoveryWarning}</p>:null}<div className="m238m-ops-focus">{rows.map(row=><div key={row.id}><div className="m238m-ops-focus-row"><strong>{row.name}</strong><span className="m238m-ops-chip warning">{row.label}</span><b>{money(row.gap)}</b></div><div className="m238m-ops-progress"><i style={{width:`${Math.min(100,Math.max(0,row.achievement))}%`}}/></div><small>{row.achievement.toLocaleString("id-ID",{maximumFractionDigits:1})}% target harian kategori · sisa target</small></div>)}</div></>}</div>:null}
 </section>
}
