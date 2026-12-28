"use client";
import {useEffect,useState} from "react";
import {formatQuota,metricLabel,validVercelSnapshot,vercelMetricStatus,vercelSnapshotStale,type VercelSnapshot} from "@/lib/vercel-limit-monitor";
const pct=(n:number)=>n.toLocaleString("id-ID",{maximumFractionDigits:2})+"%";
export default function VercelLimitPanel({previewSnapshot}:{previewSnapshot?:VercelSnapshot}={}){
 const [access,setAccess]=useState<"checking"|"allowed"|"denied"|"unavailable">(previewSnapshot?"allowed":"checking");
 const [snapshot,setSnapshot]=useState<VercelSnapshot|null>(previewSnapshot??null),[refresh,setRefresh]=useState(0),[notice,setNotice]=useState(""),[updating,setUpdating]=useState(false);
 useEffect(()=>{
  if(previewSnapshot)return;
  const controller=new AbortController();let pending=false;
  const load=async()=>{if(pending||controller.signal.aborted)return;pending=true;setUpdating(true);
   try{const r=await fetch("/api/vercel-limit",{signal:controller.signal,cache:"no-store"});
    if(r.status===401||r.status===403){setAccess("denied");setSnapshot(null);return}
    if(!r.ok)throw Error("Snapshot tidak tersedia.");const body=await r.json();if(controller.signal.aborted)return;
    setSnapshot(validVercelSnapshot(body.snapshot)?body.snapshot:null);setAccess("allowed");setNotice("");
   }catch{if(!controller.signal.aborted){setAccess(v=>v==="allowed"?"allowed":"unavailable");setNotice("Pembaruan belum berhasil. Data terakhir ditampilkan jika tersedia.")}}
   finally{pending=false;if(!controller.signal.aborted)setUpdating(false)}
  };
  void load();const timer=window.setInterval(()=>{if(!document.hidden)void load()},300000);const visible=()=>{if(!document.hidden)void load()};document.addEventListener("visibilitychange",visible);
  return()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",visible)}
 },[refresh,previewSnapshot]);
 if(access==="checking")return <section className="m238-settings-form"><p role="status">Memuat limit Vercel resmi…</p></section>;
 if(access==="denied")return <section className="m238-settings-form"><p role="status">Limit hosting hanya tersedia untuk SPV.</p></section>;
 const stale=snapshot&&vercelSnapshotStale(snapshot);
 const rows=(snapshot?.metrics??[]).map(m=>({m,status:vercelMetricStatus(m,snapshot!)})).sort((a,b)=>b.status.percent-a.status.percent);
 const max=rows[0],bonus=rows.some(x=>x.status.bonusActive&&x.m[3]>x.m[2]);
 return <section className="m238-settings-form" style={{display:"grid",gap:12}}>
  <div><h3 className="font-extrabold">Vercel Hobby · Rp0</h3><p className="text-sm text-slate-500">Kuota 30 hari bergulir, gabungan seluruh project satu tim (bukan hanya M238).</p></div>
  <div className="rounded-xl border p-3" style={{display:"grid",gap:6}}>
   <strong>{max?"Pemakaian tertinggi: "+pct(max.status.percent):"Menunggu data resmi Vercel"}</strong>
   {max?<span>{metricLabel(max.m[0])} · {max.status.state==="ok"?"Di bawah 75%":max.status.state==="warning"?"Hemat kuota":max.status.state==="critical"?"Mendekati limit":"Limit tercapai"}</span>:null}
   {snapshot?<><span className="text-xs">{snapshot.period}</span>{bonus?<span><b>Bonus sementara sampai {new Date(snapshot.bonusUntil+"T00:00:00+07:00").toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"})}</b></span>:null}<span className="text-xs text-slate-500">Terakhir dicek {new Date(snapshot.checkedAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB</span></>:null}
  </div>
  {rows.length?<div style={{display:"grid",gap:8}}>{rows.map(({m,status})=><div className="rounded-xl border p-3" key={m[0]}>
   <div style={{display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:6}}><b>{metricLabel(m[0])}</b><strong>{pct(status.percent)}</strong></div>
   <progress aria-label={metricLabel(m[0])+" terpakai"} value={Math.min(status.percent,100)} max={100} style={{width:"100%",accentColor:status.state==="critical"||status.state==="limit"?"#dc2626":status.state==="warning"?"#d97706":"var(--m-blue,#2563eb)"}}/>
   <div style={{display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:6}}><span>{m[4]} / {formatQuota(m[0],status.limit)}</span><b>Sisa ≈ {formatQuota(m[0],status.remaining)}</b></div>
   {status.bonusActive&&m[3]>m[2]?<p className="text-xs text-slate-500">Limit normal {formatQuota(m[0],m[2])} · sementara {formatQuota(m[0],m[3])}</p>:null}
   {status.bonusActive&&m[5]&&m[5]>m[3]?<p className="text-xs">Ringkasan menampilkan {formatQuota(m[0],m[5])}; detail belum sama. Pakai batas detail yang lebih aman.</p>:null}
  </div>)}</div>:null}
  <p className="text-sm">{previewSnapshot?"Preview data contoh.":stale?"Sinkron terlambat. Ini data resmi terakhir, bukan angka terkini.":"Snapshot otomatis tiap jam dari Usage Vercel; data resmi dapat tertunda hingga satu jam."}</p>
  {!previewSnapshot?<button type="button" disabled={updating} onClick={()=>setRefresh(v=>v+1)} className="rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50">{updating?"Memuat…":"Perbarui tampilan"}</button>:null}
  {notice?<p role="status" className="text-sm">{notice}</p>:null}
  <a className="text-blue-600 font-semibold underline" href="https://vercel.com/ramadhandwimas/~/usage" target="_blank" rel="noopener noreferrer">Buka Usage Vercel resmi ↗</a>
  <p className="text-sm"><b>Perlu diingat:</b> Hobby memiliki batas penggunaan pribadi/nonkomersial. Tidak ada upgrade atau pembayaran otomatis. Tidak ada tanggal reset bulanan tunggal; pemakaian keluar dari jendela setelah 30 hari.</p>
 </section>
}
