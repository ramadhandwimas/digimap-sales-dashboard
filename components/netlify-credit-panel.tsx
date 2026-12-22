"use client";
import {useEffect,useState} from "react";
import {getCreditStatus,parseSnapshot,validateSnapshot,type CreditSnapshot} from "@/lib/netlify-credit-monitor";

const key="m238:netlify-credits:v1";
const format=(n:number)=>n.toLocaleString("id-ID",{maximumFractionDigits:2});
export default function NetlifyCreditPanel(){
 const [access,setAccess]=useState<"checking"|"allowed"|"denied"|"unavailable">("checking");
 const [snapshot,setSnapshot]=useState<CreditSnapshot|null>(null);
 const [used,setUsed]=useState("");
 const [reset,setReset]=useState("");
 const [notice,setNotice]=useState("");
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/spv/petty-cash?access=1",{signal:controller.signal,cache:"no-store"}).then(r=>{
   if(controller.signal.aborted)return;
   if(!r.ok){setAccess(r.status===401||r.status===403?"denied":"unavailable");return;}
   setAccess("allowed");
   try{const saved=parseSnapshot(localStorage.getItem(key));setSnapshot(saved);setUsed(saved?String(saved.used):"");setReset(saved?.resetDate??"");}catch{setNotice("Penyimpanan perangkat tidak tersedia.");}
  }).catch(()=>{if(!controller.signal.aborted)setAccess("unavailable")});
  return()=>controller.abort();
 },[]);
 if(access!=="allowed")return <section className="m238-settings-form"><p role="status">{access==="checking"?"Memeriksa akses SPV…":access==="denied"?"Limit hosting hanya tersedia untuk SPV.":"Akses SPV belum dapat diperiksa. Buka ulang menu."}</p></section>;
 const status=getCreditStatus(snapshot);
 function save(){
  const candidate={used:used.trim()===""?NaN:Number(used.replace(",",".")),resetDate:reset,checkedAt:new Date().toISOString()};
  if(!validateSnapshot(candidate)){setNotice("Isi kredit terpakai 0–300 dan tanggal reset berikutnya yang valid.");return;}
  if(getCreditStatus(candidate).state==="expired"){setNotice("Tanggal reset harus setelah hari ini (WIB).");return;}
  try{localStorage.setItem(key,JSON.stringify(candidate));setSnapshot(candidate);setNotice("Catatan tersimpan di perangkat ini.");}catch{setNotice("Catatan gagal disimpan. Coba lagi.");}
 }
 const hasValue=status.state!=="unknown"&&status.state!=="expired";
 return <section className="m238-settings-form" style={{display:"grid",gap:12}}>
  <div><h3 className="font-extrabold">Netlify Free · Rp0</h3><p className="text-sm text-slate-500">300 kredit per siklus bulanan, gabungan semua project dalam satu tim.</p></div>
  <div className="rounded-xl border p-3">
   <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><strong>{hasValue&&snapshot?format(snapshot.used)+" / 300 kredit":"— / 300 kredit"}</strong><span role="status">{status.label}</span></div>
   {hasValue&&snapshot?<><progress aria-label="Kredit Netlify terpakai" max={300} value={snapshot.used} style={{width:"100%",accentColor:status.state==="limit"||status.state==="critical"?"#dc2626":status.state==="warning"?"#d97706":"#2563eb"}}/><p>Sisa {format(300-snapshot.used)} kredit · {format(snapshot.used/3)}%</p><p className="text-sm">Reset: {snapshot.resetDate} (WIB)</p><p className="text-xs text-slate-500">Dicatat {new Date(snapshot.checkedAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB</p></>:<p className="text-sm">{status.state==="expired"?"Siklus sebelumnya berakhir. Masukkan angka dari siklus baru.":"Belum ada angka pemakaian yang tercatat."}</p>}
  </div>
  <p className="text-sm">Catatan manual, bukan sinkronisasi live. Lihat angka resmi lalu perbarui catatan.</p>
  <a className="text-blue-600 font-semibold underline" href="https://app.netlify.com/" target="_blank" rel="noopener noreferrer">Buka Netlify → Usage &amp; billing → Credit balance ↗</a>
  <label className="grid gap-1 text-sm">Kredit terpakai<input className="rounded-lg border p-2" type="number" inputMode="decimal" min={0} max={300} step="any" value={used} onChange={e=>setUsed(e.target.value)}/></label>
  <label className="grid gap-1 text-sm">Tanggal reset berikutnya<input className="rounded-lg border p-2" type="date" value={reset} onChange={e=>setReset(e.target.value)}/></label>
  <button type="button" onClick={save} className="rounded-xl bg-blue-600 px-4 py-3 font-bold text-white">Simpan catatan limit</button>
  {notice?<p role="status" className="text-sm">{notice}</p>:null}
  <div className="text-sm space-y-1"><p><b>Perlu diingat:</b> Production deploy 15 kredit; preview deploy 0 kredit (trafik/compute tetap dihitung). Jika 300 habis, seluruh project satu tim dipause. Tidak ada auto recharge pada Free.</p><a href="https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">Panduan resmi kredit Netlify ↗</a></div>
 </section>;
}
