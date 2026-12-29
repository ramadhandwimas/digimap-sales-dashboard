"use client";
import {useEffect,useState} from "react";
import {swrJson} from "@/lib/m238-client-cache";
import {calculateSpvIncentive,projectSpvIncentive,spvSalesFocus,spvPointsShortfall,SPV_MAX_INCENTIVE,SPV_MIN_POINTS,type SpvOverview} from "@/lib/m238-spv-incentive";
import MobileTeamIncentive from "./mobile-team-incentive";

const money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const num=new Intl.NumberFormat("id-ID",{maximumFractionDigits:2});
const monthLabel=(period:string)=>new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(period+"-01T00:00:00+07:00"));
const formatDate=(date:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(date+"T00:00:00+07:00"));
const display=(n:number|null|undefined,format:(n:number)=>string)=>n==null||!Number.isFinite(n)?"—":format(n);
const rupiah=(v:number)=>money.format(v);
const pct=(v:number)=>num.format(v)+"%";
const todayWib=()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date());
const deficit=(v:number)=>num.format(Math.ceil((v-1e-9)*100)/100);
const point=(v:number)=>num.format(Math.floor((v+1e-9)*100)/100);
const isOverview=(v:SpvOverview,period:string)=>v?.period===period&&!!v.target&&!!v.summary;
function Meter({value,max=100}:{value:number|null;max?:number}){
 return <div className="m238m-spv-meter" role="progressbar" aria-label="Pencapaian poin" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value===null?undefined:Math.min(max,Math.max(0,value))}><span style={{width:value===null?"0%":Math.min(100,Math.max(0,value/max*100))+"%"}}/></div>;
}
function SpvPanel({period,monthlyOverview}:{period:string;monthlyOverview?:SpvOverview|null}){
 const[data,setData]=useState<SpvOverview|null>(null),[error,setError]=useState(""),[retry,setRetry]=useState(0),[loading,setLoading]=useState(false);
 const incoming=monthlyOverview&&isOverview(monthlyOverview,period)?monthlyOverview:null;
 const url="/api/overview?lite=1&period="+encodeURIComponent(period);
 useEffect(()=>{
  if(incoming&&retry===0)return;
  let active=true;
  const warn=()=>{if(active)setError(period)};
  setError("");setLoading(true);
  void swrJson<SpvOverview>(retry>0?url+"&refresh=1":url,60000,value=>{
   if(!active)return;
   if(!isOverview(value,period)){warn();return}
   setData(value);
  },{force:retry>0,scope:"team-spv-incentive",persist:false,retries:0,timeoutMs:30000,onRefreshError:warn}).catch(warn).finally(()=>{if(active)setLoading(false)});
  return()=>{active=false};
 },[period,url,retry,incoming]);
 const result=retry>0&&data?.period===period?data:incoming??(data?.period===period?data:null);
 const score=result?calculateSpvIncentive(result):null,projection=result?projectSpvIncentive(result,todayWib()):null;
 const shortfall=score?spvPointsShortfall(score):null,focus=score?spvSalesFocus(score):null;
 const cutoff=[...(result?.daily??[]).map(r=>r.date),result?.homeDataStatus?.cutoffDate??""].filter(d=>d.startsWith(period+"-")&&d<=todayWib()).sort().at(-1);
 return <section className="m238m-stack" aria-label="Estimasi Incentive SPV">
  <div className="m238m-hero m238m-spv-hero">
   <span>Estimasi Incentive SPV</span>
   <strong>{display(score?.total,rupiah)}</strong>
   <p>{monthLabel(period)} · Maksimal {rupiah(SPV_MAX_INCENTIVE)}</p>
   <Meter value={score?.points??null}/>
   <div><span>{display(score?.points,point)} / 100 poin</span><span>Minimal {SPV_MIN_POINTS} poin</span></div>
   {shortfall!==null?<p className="m238m-spv-eligibility">{score?.eligible?"Syarat 85 poin sudah terpenuhi.":"Kurang "+deficit(shortfall)+" poin untuk memenuhi syarat."}</p>:null}
  </div>
  {error===period?<div className="m238m-card"><p role="alert">{result?"Gagal memperbarui. Menampilkan data terakhir bulan ini.":"Estimasi SPV belum bisa dimuat."}</p><button type="button" className="m238m-target-actual-toggle" onClick={()=>setRetry(n=>n+1)}>Coba lagi</button></div>:null}
  {!result&&error!==period?<p role="status" className="m238m-empty">Memuat estimasi Incentive SPV…</p>:null}

  {score?<div className="m238m-spv-insight-grid">
   <div className="m238m-card m238m-spv-insight"><span>{projection?.closed?"Rekap Incentive Bulanan":"Proyeksi Incentive"}</span><strong className={projection?.score.eligible?"positive":""}>{display(projection?.score.total,rupiah)}</strong><small>{projection?display(projection.score.points,point)+" poin"+(projection.closed?" tercatat":" akhir bulan"):"Menunggu tanggal data penjualan"}</small></div>
   <div className="m238m-card m238m-spv-insight"><span>Potensi Maksimal</span><strong>{rupiah(SPV_MAX_INCENTIVE)}</strong><small>100 poin</small></div>
   {projection&&!projection.closed?<p className="m238m-spv-projection-note">Proyeksi rata-rata harian sampai {formatDate(projection.asOf)} ({projection.elapsed}/{projection.daysInMonth} hari kalender). Bukan nominal pasti.</p>:null}
  </div>:null}
  {score?.ready&&period===todayWib().slice(0,7)?<div className="m238m-card m238m-spv-focus">
   <div className="m238m-spv-focus-head"><span className="m238m-spv-focus-icon" aria-hidden="true">◎</span><div><strong>Fokus Team</strong><small>{score.eligible?"Maksimalkan incentive 100 poin":"Kejar minimal 85 poin"}</small></div></div>
   {focus?<><div className="m238m-spv-focus-title"><strong>{focus.label}</strong><b>+{display(focus.gain,point)} poin</b></div><p>Tambahan penjualan sekitar <b>{rupiah(focus.sales)}</b> di {focus.label} {focus.canReach?"untuk mencapai "+focus.goal+" poin.":"untuk menambah poin."}</p>{focus.remaining>0.000000001?<small>Masih perlu {deficit(focus.remaining)} poin dari kategori lainnya.</small>:null}</>:<p>Semua kategori sudah mencapai bobot maksimal. Pertahankan pencapaian team.</p>}
  </div>:null}
  {score?<div className="m238m-card m238m-spv-detail">
    <div className="m238m-spv-head"><div><span>Total Poin</span><strong>{display(score.points,point)} / 100</strong></div><b className={score.ready?(score.eligible?"positive":"negative"):""}>{!score.ready?"Target belum lengkap":score.eligible?"Memenuhi syarat":"Belum memenuhi syarat"}</b></div>
    <div className="m238m-spv-store"><span>Achievement Store</span><strong>{display(score.storeAchievement,pct)}</strong></div>
    {score.rows.map(row=><div className="m238m-spv-category" key={row.key}>
     <div className="m238m-spv-row"><strong>{row.label}</strong><b className={row.achievement!==null&&row.achievement>=100?"positive":""}>{display(row.achievement,pct)}</b></div>
     <Meter value={row.points} max={row.weight}/>
     <div className="m238m-spv-row"><span>{display(row.points,point)} / {row.weight} poin</span><b>{display(row.contribution,rupiah)}</b></div>
     <div className="m238m-spv-breakdown"><div><span>Penjualan</span><b>{display(row.actual,rupiah)}</b></div><div><span>Target</span><b>{row.target>0?display(row.target,rupiah):"—"}</b></div>{row.gap!==null&&row.gap>0?<div><span>Sisa ke target</span><b>{rupiah(row.gap)}</b></div>:null}</div>
    </div>)}
    <div className="m238m-spv-row m238m-spv-remaining"><span>Potensi incentive tersisa</span><strong>{display(score.potentialRemaining,rupiah)}</strong></div>
    <p className="m238m-spv-note">{!score.ready?"Estimasi belum dihitung karena data target/penjualan tidak lengkap.":score.eligible?"Incentive mengikuti akumulasi bobot pencapaian tiap kategori.":"Poin belum mencapai 85. Nominal per kategori adalah potensi, incentive saat ini Rp0."} Estimasi, bukan status pencairan.</p>
  </div>:null}
  <div className="m238m-spv-source"><small>{cutoff?"Data penjualan s.d. "+formatDate(cutoff):"Mengikuti target dan penjualan bulan yang dipilih."} · Perhitungan bulanan</small><button type="button" disabled={loading} className="m238m-target-actual-toggle" onClick={()=>setRetry(n=>n+1)}>{loading?"Memuat…":"Perbarui"}</button></div>
 </section>;
}
export default function MobileTeamIncentiveTabs({from,to,period,monthlyOverview}:{from:string;to:string;period?:string;monthlyOverview?:SpvOverview|null}){
 const[view,setView]=useState<"staff"|"spv">("staff");
 return <div className="m238m-stack">
  <div className="m238m-segment m238m-incentive-subnav" role="group" aria-label="Jenis Incentive">
   <button type="button" className={view==="staff"?"active":""} aria-pressed={view==="staff"} onClick={()=>setView("staff")}>Incentive Staff</button>
   <button type="button" className={view==="spv"?"active":""} aria-pressed={view==="spv"} onClick={()=>setView("spv")}>Incentive SPV</button>
  </div>
  {view==="staff"?<MobileTeamIncentive from={from} to={to}/>:<SpvPanel key={period??from.slice(0,7)} period={period??from.slice(0,7)} monthlyOverview={monthlyOverview}/>}
 </div>;
}
