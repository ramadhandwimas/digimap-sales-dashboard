"use client";
import {useEffect,useRef,useState} from "react";
import {ChevronDown,Copy,ExternalLink,FileText,RefreshCw,Trophy,X} from "lucide-react";
import {CHAMPION_LOBS,CHAMPION_PICS,championRange,championReportText,validChampionDate,type ChampionKey,type ChampionMode,type ChampionReport} from "@/lib/lob-champion";
import type {MonitorSnapshot} from "@/lib/lob-champion-monitor";
import {MONITOR_ROSTERS,monitorRowStatus,type MonitorRoster} from "@/lib/lob-monitor-roster";
import "@/app/lob-champion.css";
const money=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value),num=(value:number)=>new Intl.NumberFormat("id-ID").format(value);
const dateLabel=(value:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(`${value}T00:00:00Z`));
const MONITORING_URL="https://ztevejob.github.io/LOB-Champion/";
const monitoringLobs:Partial<Record<ChampionKey,string>>={mac:"Mac",ipad:"iPad",watch:"Apple Watch",airpods:"AirPods"};
const validSubmitQty=(value:number)=>Number.isSafeInteger(value)&&value>=0;

const monitorClock=new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"});
const monitorHour=new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"Asia/Jakarta"});
function MonitoringStatus({today}:{today:string}){
 const [day,setDay]=useState(today),[snapshot,setSnapshot]=useState<MonitorSnapshot|null>(null);
 const [attempt,setAttempt]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [schedule,setSchedule]=useState<MonitorRoster|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  setError("");setLoading(true);
  fetch("/api/lob-champion-monitor",{cache:"no-store",signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error("Monitoring belum bisa diverifikasi.");const payload:MonitorSnapshot=await response.json();
    if(!payload?.days||!validChampionDate(payload.firstDate)||!Number.isFinite(Date.parse(payload.checkedAt)))throw Error("Monitoring belum bisa diverifikasi.");
    if(!controller.signal.aborted)setSnapshot(payload);
   }).catch(()=>{if(!controller.signal.aborted){setSnapshot(null);setError("Monitoring belum bisa diverifikasi. Status kosong bukan berarti belum submit.")}})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[attempt]);
 useEffect(()=>{
  setSchedule(null);
  if(!validChampionDate(day)||day>today)return;
  const controller=new AbortController();
  fetch("/api/lob-champion-roster?"+new URLSearchParams({date:day}),{cache:"no-store",signal:controller.signal})
   .then(async response=>{if(!response.ok)return;const payload:MonitorRoster=await response.json();if(!controller.signal.aborted&&payload.date===day&&payload.shifts)setSchedule(payload)})
   .catch(()=>{});
  return()=>controller.abort();
 },[day,today,attempt]);
 const covered=snapshot&&validChampionDate(day)&&day>=snapshot.firstDate&&day<=today;
 const received=covered?(snapshot.days[day]??[]):[];
 const closing=day===today&&(!snapshot||Number(monitorHour.format(new Date(snapshot.checkedAt)))<22);
 return <section className="lc-submit lc-monitor" aria-label="Monitoring Submit M238">
  <div className="lc-monitor-head"><div><h3>Monitoring Submit M238</h3><p>Cek laporan yang sudah masuk, termasuk dari petugas pengganti.</p></div><button type="button" className="lc-refresh" aria-label="Perbarui status submit" disabled={loading} onClick={()=>setAttempt(n=>n+1)}><RefreshCw size={17}/></button></div>
  <div className="lc-filters"><label>Tanggal laporan<input type="date" value={day} max={today} onChange={e=>setDay(e.target.value)}/></label></div>
  {loading?<p role="status">Memuat status dari Monitoring…</p>:error?<p role="alert">{error}</p>:covered?<>
   <p><strong>{received.length}/4 laporan tercatat</strong> · {dateLabel(day)}</p>
   <ul className="lc-monitor-list">{MONITOR_ROSTERS.map(({label,name})=>{
    const status=monitorRowStatus(received.includes(label),closing,schedule?.date===day?schedule.shifts[label]??"unknown":"unknown");
    return <li key={label}><div><strong>{name}</strong><small>{label}</small></div><div className="lc-monitor-result"><span data-state={status.state}>{status.text}</span>{status.detail?<small>{status.detail}</small>:null}</div></li>;
   })}</ul>
   <p>Terakhir dicek {dateLabel(new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date(snapshot.checkedAt)))} · {monitorClock.format(new Date(snapshot.checkedAt))} WIB.</p>
  </>:<p>Status tanggal ini belum tersedia di sumber Monitoring.</p>}
 </section>;
}

function MonitoringReport({date,lob,isLive}:{date:string;lob:ChampionReport["lobs"][number];isLive:boolean}){
 const [staffId,setStaffId]=useState(""),[feedback,setFeedback]=useState("");
 const person=lob.staff.find(item=>item.id===staffId);
 const personal=staffId==="off"?0:person?.qty;
 const storeReady=validSubmitQty(lob.qty),personalReady=personal!==undefined&&validSubmitQty(personal)&&storeReady&&personal<=lob.qty;
 const copyQty=async(value:number,label:string)=>{try{await navigator.clipboard.writeText(String(value));setFeedback(`${label} disalin.`)}catch{setFeedback("Salin angka secara manual.")}};
 return <div className="lc-submit-draft">
  <p><strong>{dateLabel(date)} · M238 · {monitoringLobs[lob.key]}</strong><br/>{isLive?"Angka dari SPW live. Pastikan upload terakhir sudah mencakup closing.":"Angka dari Data Copas. Cocokkan dengan rekap closing."}</p>
  <label>Qty Pribadi untuk<select value={staffId} onChange={event=>{setStaffId(event.target.value);setFeedback("")}}><option value="">Pilih nama Champion yang tercatat jualan</option>{lob.staff.map(staff=><option key={staff.id} value={staff.id}>{staff.name}</option>)}<option value="off">Champion OFF / libur</option></select></label>
  {!staffId?<p>Kalau nama tidak muncul, cek rekap dulu sebelum isi 0 di form.</p>:null}
  <div className="lc-submit-fields">
   <button type="button" disabled={!storeReady} onClick={()=>void copyQty(lob.qty,"Qty Store")}>Qty Store<strong>{num(lob.qty)} <Copy size={15}/></strong></button>
   <button type="button" disabled={!personalReady} onClick={()=>{if(personalReady)void copyQty(personal,"Qty Pribadi")}}>Qty Pribadi<strong>{personal===undefined?"—":num(personal)} <Copy size={15}/></strong></button>
  </div>
  {!storeReady||(personal!==undefined&&!personalReady)?<p role="alert">Cek ulang rekap. Qty harus bilangan bulat, tidak negatif, dan Qty Pribadi tidak melebihi Qty Store.</p>:null}
  {feedback?<p role="status">{feedback}</p>:null}
 </div>;
}

function TrainerForm({close}:{close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=ref.current;if(dialog&&!dialog.open)dialog.showModal()},[]);
 return <dialog ref={ref} className="lc-trainer-dialog" aria-labelledby="lc-trainer-title" onClose={close}>
  <div className="lc-trainer-bar">
   <div><h3 id="lc-trainer-title">Form Laporan Trainer</h3><p>Pilih <strong>Form Submit</strong>, isi laporan M238, lalu konfirmasi di form.</p></div>
   <button type="button" className="lc-refresh" aria-label="Tutup form Trainer" onClick={close}><X size={20}/></button>
  </div>
  <iframe src={MONITORING_URL} title="Form resmi Monitoring LOB Champion Trainer" sandbox="allow-scripts allow-forms allow-same-origin" referrerPolicy="no-referrer"/>
  <footer><span>Kalau form tidak tampil di sini,</span> <a href={MONITORING_URL} target="_blank" rel="noopener noreferrer">buka di tab baru <ExternalLink size={13}/></a>.</footer>
 </dialog>;
}

export default function LobChampion(){
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date()),[mode,setMode]=useState<ChampionMode>("daily"),[date,setDate]=useState(today),[start,setStart]=useState(`${today.slice(0,7)}-01`),[end,setEnd]=useState(today),[selected,setSelected]=useState<ChampionKey>("iphone"),[report,setReport]=useState<ChampionReport|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[revision,setRevision]=useState(0),fresh=useRef(false);
 const [trainerOpen,setTrainerOpen]=useState(false);
 const range=championRange(mode,date,start,end,today),valid=validChampionDate(range.from)&&validChampionDate(range.to)&&range.from<=range.to&&range.to<=today&&(Date.parse(range.to)-Date.parse(range.from))/86400000<=365;
 const refresh=()=>{fresh.current=true;setRevision(value=>value+1)};
 useEffect(()=>{const onRefresh=()=>{fresh.current=true;setRevision(value=>value+1)};window.addEventListener("m238:lob-champion-refresh",onRefresh);return()=>window.removeEventListener("m238:lob-champion-refresh",onRefresh)},[]);
 useEffect(()=>{
  setReport(null);setError("");setNotice("");if(!valid){setLoading(false);return}
  const controller=new AbortController(),query=new URLSearchParams({from:range.from,to:range.to});if(fresh.current)query.set("refresh","1");fresh.current=false;setLoading(true);
  fetch(`/api/lob-champion?${query}`,{cache:"no-store",signal:controller.signal}).then(async response=>{const body=await response.json();if(!response.ok)throw Error(body.error||"Report belum dapat dimuat.");if(!controller.signal.aborted)setReport(body)}).catch(error=>{if(!controller.signal.aborted)setError(error instanceof Error?error.message:"Report belum dapat dimuat.")}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[range.from,range.to,valid,revision]);
 const currentReport=report?.from===range.from&&report?.to===range.to?report:null;
 const lob=currentReport?.lobs.find(lob=>lob.key===selected),label=CHAMPION_LOBS.find(lob=>lob.key===selected)!.label;
 const copy=async()=>{if(!currentReport)return;try{await navigator.clipboard.writeText(championReportText(currentReport,selected));setNotice(`Report ${label} sudah disalin. Tinggal tempel ke WhatsApp.`)}catch{setNotice("Belum bisa menyalin otomatis. Tekan lama teks report di bawah untuk menyalin.")}};
 return <section className="lc-workspace" aria-label="LOB Champion">
  <header className="lc-heading"><div><span><Trophy size={17}/>Report penjualan per LOB</span><h2>LOB Champion</h2></div><button type="button" className="lc-refresh" disabled={loading||!valid} onClick={refresh} aria-label="Perbarui LOB Champion"><RefreshCw size={19}/></button></header>
  <MonitoringStatus today={today}/>
  <div className="lc-modes" role="group" aria-label="Periode LOB Champion">{([{key:"daily",label:"Harian"},{key:"weekly",label:"Weekly"},{key:"mtd",label:"Tanggal 1–berjalan"},{key:"range",label:"Rentang"}] as const).map(item=><button key={item.key} type="button" className={mode===item.key?"active":""} aria-pressed={mode===item.key} onClick={()=>setMode(item.key)}>{item.label}</button>)}</div>
  <div className="lc-filters">{mode==="range"?<><label>Dari tanggal<input aria-label="Dari tanggal" type="date" value={start} max={end||today} onChange={event=>setStart(event.target.value)}/></label><label>Sampai tanggal<input aria-label="Sampai tanggal" type="date" value={end} min={start} max={today} onChange={event=>setEnd(event.target.value)}/></label></>:<label>{mode==="weekly"?"Pilih tanggal dalam week":mode==="mtd"?"Tanggal terakhir bulan laporan":"Tanggal penjualan"}<input aria-label="Tanggal penjualan" type="date" value={date} max={today} onChange={event=>setDate(event.target.value)}/></label>}</div>
  {!valid?<p className="lc-error" role="alert">Pilih tanggal yang valid, maksimal 366 hari dan tidak melewati hari ini.</p>:<p className="lc-period">{dateLabel(range.from)}{range.from!==range.to?` s.d. ${dateLabel(range.to)}`:""}{mode==="weekly"?" · Minggu–Sabtu, sampai hari berjalan":""}</p>}
  <nav className="lc-lobs" aria-label="Pilih LOB">{CHAMPION_LOBS.map(item=><button type="button" key={item.key} className={selected===item.key?"active":""} aria-pressed={selected===item.key} onClick={()=>{setSelected(item.key);setNotice("")}}><span>{item.label}</span><b>{currentReport?`${num(currentReport.lobs.find(lob=>lob.key===item.key)?.qty||0)} unit`:"—"}</b><small>{CHAMPION_PICS[item.key]||"PIC belum diisi"}</small></button>)}</nav>
  <section className="lc-submit" aria-label="Kirim Laporan Harian">
   <h3>Kirim Laporan Harian</h3>
   <p>Isi sesi demo aktual dan kirim setelah closing. Form resmi Trainer bisa dibuka tanpa meninggalkan M238.</p>
   {mode!=="daily"?<p>Pilih <strong>Harian</strong> untuk menyiapkan angka per tanggal.</p>:!monitoringLobs[selected]?<p>Form Monitoring menerima Mac, iPad, Apple Watch, dan AirPods. Pilih salah satunya untuk menyiapkan angka.</p>:currentReport&&lob&&!loading?<MonitoringReport key={`${range.to}:${selected}`} date={range.to} lob={lob} isLive={currentReport.liveDates.includes(range.to)}/>:null}
   <button type="button" className="lc-submit-link" aria-haspopup="dialog" onClick={()=>setTrainerOpen(true)}><FileText size={17}/>Buka Form Trainer</button>
   <a href={MONITORING_URL} target="_blank" rel="noopener noreferrer" className="lc-trainer-fallback">Buka Monitoring di tab baru <ExternalLink size={13}/></a>
   {trainerOpen?<TrainerForm close={()=>setTrainerOpen(false)}/>:null}
  </section>
  {loading?<p className="lc-status" role="status">Memuat penjualan LOB…</p>:error?<div className="lc-error" role="alert"><p>{error}</p><button type="button" onClick={refresh}>Coba lagi</button></div>:lob&&currentReport?<>
   <div className="lc-total"><span>{label} · M238</span><strong>{num(lob.qty)} unit</strong><b>{money(lob.amount)}</b><small>{lob.staff.length} staff yang menjual</small></div>
   <div className="lc-pic"><span>PIC {label}</span><strong>{lob.pic||"Belum ditentukan"}</strong><small>Penanggung jawab report seluruh penjualan {label} di M238.</small></div>
   <details className="lc-lob-report" key={`pic:${range.from}:${range.to}:${selected}`}><summary><span>Detail Report {lob.pic||label}</span><ChevronDown size={18}/></summary><div className="lc-staff-body"><h4>Model Terjual · {lob.products.length} artikel</h4>{lob.products.length?lob.products.map((product,index)=><div className="lc-product" key={`${product.article}:${index}`}><div><strong>{product.name}</strong>{product.article?<small>{product.article}</small>:null}{product.description!==product.name?<small>{product.description}</small>:null}</div><div><b>{num(product.qty)} unit</b><small>{money(product.amount)}</small></div></div>):<p className="lc-footnote">Belum ada penjualan pada periode ini.</p>}{range.from!==range.to&&lob.days.length?<><h4>Rekap Penjualan per Hari</h4>{lob.days.map(day=><div className="lc-day" key={day.date}><span>{dateLabel(day.date)}</span><b>{num(day.qty)} unit</b><small>{money(day.amount)}</small></div>)}</>:null}</div></details>
   <div className="lc-staff-heading"><h3>Staff yang Menjual {label}</h3><small>Tap nama untuk detail</small></div>
   {lob.staff.length?<div className="lc-staff-list">{lob.staff.map((person,index)=><details key={`${range.from}:${range.to}:${selected}:${person.id}`} className="lc-staff"><summary><span className="lc-rank">{index+1}</span><div><strong>{person.name}</strong><small>{person.id}</small></div><div className="lc-staff-total"><b>{num(person.qty)} unit</b><small>{money(person.amount)}</small></div><ChevronDown size={17}/></summary><div className="lc-staff-body"><h4>Model Terjual</h4>{person.products.map((product,index)=><div className="lc-product" key={`${product.article}:${index}`}><div><strong>{product.name}</strong>{product.article?<small>{product.article}</small>:null}{product.description!==product.name?<small>{product.description}</small>:null}</div><div><b>{num(product.qty)} unit</b><small>{money(product.amount)}</small></div></div>)}{range.from!==range.to?<><h4>Penjualan per Hari</h4>{person.days.map(day=><div className="lc-day" key={day.date}><span>{dateLabel(day.date)}</span><b>{num(day.qty)} unit</b><small>{money(day.amount)}</small></div>)}</>:null}</div></details>)}</div>:<div className="lc-empty">Belum ada penjualan {label} pada periode ini.</div>}
   <button className="lc-copy" type="button" onClick={()=>void copy()}><Copy size={18}/>Salin Report {label}</button>{notice?<p role="status" className="lc-notice">{notice}</p>:null}
   <details className="lc-report-text"><summary>Lihat teks report</summary><pre>{championReportText(currentReport,selected)}</pre></details>
   <p className="lc-footnote">{currentReport.source}<br/>Data dimuat {new Intl.DateTimeFormat("id-ID",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(currentReport.loadedAt))} WIB.{currentReport.liveDates.length?` Termasuk data live ${currentReport.liveDates.map(dateLabel).join(", ")}.`:""}</p>
  </>:null}
 </section>;
}
