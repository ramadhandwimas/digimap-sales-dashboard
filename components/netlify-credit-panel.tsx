"use client";
import {useEffect,useState} from "react";
import {getCreditStatus,validateOfficialSnapshot,officialSnapshotIsStale,type OfficialCreditSnapshot} from "@/lib/netlify-credit-monitor";

const format=(n:number)=>n.toLocaleString("id-ID",{maximumFractionDigits:2});
export default function NetlifyCreditPanel(){
 const [access,setAccess]=useState<"checking"|"allowed"|"denied"|"unavailable">("checking");
 const [snapshot,setSnapshot]=useState<OfficialCreditSnapshot|null>(null);
 const [refresh,setRefresh]=useState(0);
 const [updating,setUpdating]=useState(false);
 const [notice,setNotice]=useState("");
 useEffect(()=>{
  const controller=new AbortController();
  let pending=false;
  const load=async()=>{
   if(pending||controller.signal.aborted)return;
   pending=true;setUpdating(true);
   try{
    const r=await fetch("/api/netlify-credit",{signal:controller.signal,cache:"no-store"});
    if(controller.signal.aborted)return;
    if(r.status===401||r.status===403){setAccess("denied");setSnapshot(null);return}
    if(!r.ok)throw Error("Snapshot belum dapat dibaca.");
    const body=await r.json();
    if(controller.signal.aborted)return;
    setSnapshot(validateOfficialSnapshot(body.snapshot)?body.snapshot:null);
    setAccess("allowed");setNotice("");
   }catch{
    if(!controller.signal.aborted){setAccess(v=>v==="allowed"?"allowed":"unavailable");setNotice("Pembaruan belum berhasil. Data terakhir tetap ditampilkan jika tersedia.")}
   }finally{
    pending=false;if(!controller.signal.aborted)setUpdating(false);
   }
  };
  void load();
  const timer=window.setInterval(()=>{if(!document.hidden)void load()},300000);
  const visible=()=>{if(!document.hidden)void load()};
  document.addEventListener("visibilitychange",visible);
  return()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",visible)};
 },[refresh]);
 if(access==="checking")return <section className="m238-settings-form"><p role="status">Memuat limit Netlify resmi…</p></section>;
 if(access==="denied")return <section className="m238-settings-form"><p role="status">Limit hosting hanya tersedia untuk SPV.</p></section>;
 const status=getCreditStatus(snapshot);
 const current=Boolean(snapshot&&status.state!=="expired");
 const stale=snapshot?officialSnapshotIsStale(snapshot):false;
 const reset=snapshot?new Date(snapshot.resetDate+"T00:00:00+07:00").toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"}):"—";
 const breakdown=snapshot?[
  ["Production deploys",snapshot.deploymentCredits,format(snapshot.productionDeploys)+" deploy"],
  ["Compute",snapshot.computeCredits,"Serverless functions & database"],
  ["Web requests",snapshot.requestCredits,format(snapshot.webRequests)+" request"],
  ["Bandwidth",snapshot.bandwidthCredits,"Transfer data"],
  ["AI inference",snapshot.aiCredits,"AI & Agent Runners"],
 ] as const:[];
 return <section className="m238-settings-form" style={{display:"grid",gap:12}}>
  <div><h3 className="font-extrabold">Netlify Free · Rp0</h3><p className="text-sm text-slate-500">300 kredit per siklus bulanan, seluruh project satu tim.</p></div>
  <div className="rounded-xl border p-3">
   <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><strong>{current&&snapshot?format(snapshot.used)+" / "+format(snapshot.total)+" kredit":"— / 300 kredit"}</strong><span role="status">{current?status.label:"Belum terverifikasi"}</span></div>
   {current&&snapshot?<><progress aria-label="Kredit Netlify terpakai" max={snapshot.total} value={snapshot.used} style={{width:"100%",accentColor:status.state==="limit"||status.state==="critical"?"#dc2626":status.state==="warning"?"#d97706":"var(--m-blue,#2563eb)"}}/><p><b>Sisa {format(snapshot.remaining)} kredit</b> · {format(snapshot.used/snapshot.total*100)}% terpakai</p><p className="text-sm">Reset: {reset} (WIB)</p></>:<p className="text-sm">{status.state==="expired"?"Siklus sebelumnya berakhir. Menunggu data resmi siklus baru.":"Menunggu data resmi Netlify."}</p>}
   {snapshot?<p className="text-xs text-slate-500">Terakhir dicek {new Date(snapshot.checkedAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB</p>:null}
  </div>
  {current&&snapshot?<div className="rounded-xl border p-3" style={{display:"grid",gap:9}}><strong>Rincian pemakaian</strong>{breakdown.map(([label,credits,detail])=><div key={label} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}><div><b>{label}</b><p className="text-xs text-slate-500">{detail}</p></div><strong>{format(credits)} kredit</strong></div>)}</div>:null}
  <p className="text-sm">{stale?"Sinkron terlambat. Ini angka resmi terakhir, bukan angka terkini.":"Diperbarui otomatis tiap jam dari halaman billing resmi Netlify; bukan estimasi atau feed realtime per detik."}</p>
  <button type="button" disabled={updating} onClick={()=>setRefresh(v=>v+1)} className="rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50">{updating?"Memuat…":"Perbarui tampilan"}</button>
  {notice?<p role="status" className="text-sm">{notice}</p>:null}
  <a className="text-blue-600 font-semibold underline" href="https://app.netlify.com/teams/ramadhandwimas/billing/general" target="_blank" rel="noopener noreferrer">Buka billing resmi Netlify ↗</a>
  <div className="text-sm space-y-1"><p><b>Perlu diingat:</b> Production deploy 15 kredit; preview deploy 0 kredit (trafik/compute tetap dihitung). Jika 300 habis, semua project satu tim dipause. Tidak ada auto recharge pada Free.</p></div>
 </section>;
}
