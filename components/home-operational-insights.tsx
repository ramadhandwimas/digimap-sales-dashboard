"use client";
import {useEffect,useRef,useState} from "react";
import {ChevronDown,ChevronRight,Activity,Target,ShoppingCart} from "lucide-react";
import {cachedJson} from "@/lib/m238-client-cache";
import {dailyFocus,dataStatusTone,jakartaDay,type FocusDaily,type HomeDataStatus,type HomeQueueSummary} from "@/lib/m238-home-operations";
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
const dateLabel=(v:string|null|undefined)=>v?new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(v.slice(0,10)+"T12:00:00+07:00")):"Belum tersedia";
const timeLabel=(v:string|undefined|null)=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date(v))+" WIB":"Belum tersedia";
export function useHomeQueueSummary(active:boolean,refreshKey:number){
 const[snapshot,setSnapshot]=useState<HomeQueueSummary|null>(null),[failed,setFailed]=useState(false);const lastRefresh=useRef(refreshKey);
 useEffect(()=>{
  if(!active)return;
  let alive=true;setFailed(false);
  const load=async(force:boolean)=>{let stale=false;try{const data=await cachedJson<HomeQueueSummary>("/api/transaction-queue?summary=1",60000,force,{persist:false,timeoutMs:10000,retries:0,onRefreshError:()=>{stale=true}});if(alive){setSnapshot(!stale&&data.date===jakartaDay()?data:null);setFailed(stale)}}catch{if(alive){setSnapshot(null);setFailed(true)}}};
  // No interval: the first view and explicit refresh are sufficient and avoid
  // a background roster/Blob read for every user.
  const force=refreshKey!==lastRefresh.current;lastRefresh.current=refreshKey;const delay=window.setTimeout(()=>void load(force),800);
  const onVisible=()=>{if(!document.hidden)void load(false)};
  document.addEventListener("visibilitychange",onVisible);
  return()=>{alive=false;window.clearTimeout(delay);document.removeEventListener("visibilitychange",onVisible)};
 },[active,refreshKey]);
 return {snapshot:snapshot?.date===jakartaDay()?snapshot:null,failed};
}
export default function HomeOperationalInsights({status,failed,refreshing,queue,queueFailed,refreshKey}:{status?:HomeDataStatus;failed:boolean;refreshing:boolean;queue:HomeQueueSummary|null;queueFailed:boolean;refreshKey:number}){
 const[statusOpen,setStatusOpen]=useState(false),[focusOpen,setFocusOpen]=useState(false),[daily,setDaily]=useState<FocusDaily|null>(null),[dailyState,setDailyState]=useState<"idle"|"loading"|"ready"|"error">("idle");
 const lastDetailRefresh=useRef(refreshKey),detailOpen=focusOpen||statusOpen;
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
 const oldest=queue?.oldest?Math.max(0,Math.floor((Date.parse(queue.checkedAt)-Date.parse(queue.oldest.createdAt))/60000)):null;
 const committedAt=daily?.fastSource==="primary"&&daily.date===day?daily.fastUpdatedAt:null;
 return <div className="m238m-stack m238m-ops-insights">
   <section className="m238m-card m238m-ops-card">
    <button type="button" className="m238m-ops-head" aria-expanded={statusOpen} onClick={()=>setStatusOpen(v=>!v)}>
      <Activity size={21}/><span><strong>Status Data</strong><small>{tone==="Data terbaca"?`SPW ${dateLabel(status?.spwDate)} · Cut Off ${dateLabel(status?.cutoffDate)}`:tone}</small></span><span className={`m238m-ops-chip ${tone==="Data terbaca"?"ok":"warning"}`}>{tone==="Data terbaca"?"Terbaca":"Cek"}</span><ChevronDown size={17} className={statusOpen?"opened":""}/>
    </button>
    {statusOpen?<div className="m238m-ops-body"><dl><div><dt>Data SPW aktif</dt><dd>{dateLabel(status?.spwDate)}</dd></div><div><dt>Cache SPW terakhir</dt><dd>{dailyState==="loading"?"Memeriksa…":timeLabel(committedAt)}</dd></div><div><dt>Cut Off (tanggal penjualan terakhir)</dt><dd>{dateLabel(status?.cutoffDate)}</dd></div><div><dt>Snapshot sumber dibaca</dt><dd>{timeLabel(status?.snapshotAt)}</dd></div></dl><small>Waktu cache bukan waktu upload file. Status terbaca bukan audit kesamaan semua laporan.</small>{daily?.warning||daily?.fastWarning?<p className="m238m-ops-warning">{daily.warning||daily.fastWarning}</p>:null}{dailyState==="error"?<p className="m238m-ops-warning">Detail cache belum bisa diperiksa. Coba Refresh.</p>:null}</div>:null}
   </section>
   <section className="m238m-card m238m-ops-card">
    <button className="m238m-ops-head" type="button" aria-expanded={focusOpen} onClick={()=>setFocusOpen(v=>!v)}><Target size={21}/><span><strong>Daily Focus Staff</strong><small>Prioritas Device, ACC &amp; VAS hari ini</small></span><ChevronDown size={17} className={focusOpen?"opened":""}/></button>
    {focusOpen?<div className="m238m-ops-body"><small>Gap target harian sesuai alokasi jadwal; urut dari achievement kategori terendah.</small>{dailyState==="loading"?<p role="status">Memuat data Daily Sales…</p>:dailyState==="error"||rows===null||failed?<p className="m238m-ops-warning">Data hari ini atau roster belum terverifikasi. Belum ada rekomendasi.</p>:rows.length===0?<p>Tidak ada gap terukur untuk staff terjadwal yang sudah masuk shift.</p>:<>{daily?.warning||daily?.fastWarning||daily?.targetRecoveryWarning?<p className="m238m-ops-warning">{daily.warning||daily.fastWarning||daily.targetRecoveryWarning}</p>:null}<div className="m238m-ops-focus">{rows.map(row=><div key={row.id}><div className="m238m-ops-focus-row"><strong>{row.name}</strong><span className="m238m-ops-chip warning">{row.label}</span><b>{money(row.gap)}</b></div><div className="m238m-ops-progress"><i style={{width:`${Math.min(100,Math.max(0,row.achievement))}%`}}/></div><small>{row.achievement.toLocaleString("id-ID",{maximumFractionDigits:1})}% target harian kategori · sisa target</small></div>)}</div></>}</div>:null}
   </section>
   <section className="m238m-card m238m-ops-card"><a href="/transaction-queue" className="m238m-ops-head"><ShoppingCart size={21}/><span><strong>Antrean Kasir</strong><small>{queue?`${queue.waiting} menunggu · ${queue.checking} diperiksa${oldest!==null?` · terlama ${oldest} mnt`:""}`:queueFailed?"Status belum tersedia":"Memeriksa antrean…"}</small>{queue?<small>{queue.scope==="store"?"Antrean toko":"Antrean saya"} · dicek {timeLabel(queue.checkedAt)}</small>:null}</span><ChevronRight size={17}/></a></section>
 </div>
}
