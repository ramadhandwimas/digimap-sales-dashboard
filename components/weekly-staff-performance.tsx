"use client";

import {useEffect,useRef,useState} from "react";
import type {WeeklyStaffRow} from "@/lib/weekly-staff-performance";

const money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const qty=new Intl.NumberFormat("id-ID");
const difference=(n:number)=>n===0?"Tidak berubah":`${n>0?"+":"−"}${money.format(Math.abs(n))}`;
const color=(n:number)=>n<0?"text-rose-700 dark:text-rose-400":n>0?"text-emerald-700 dark:text-emerald-400":"text-slate-500";

export default function WeeklyStaffPerformance({from,to,fromYear,toYear}:{from:string;to:string;fromYear?:string;toYear?:string}){
 const [state,setState]=useState<{status:"idle"|"loading"|"done"|"error"|"forbidden";rows?:WeeklyStaffRow[]}>({status:"idle"});
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 if(from===to&&fromYear===toYear)return null;
 async function load(){
  if(request.current)return;
  const controller=new AbortController();
  request.current=controller;
  setState({status:"loading"});
  const query=new URLSearchParams({from,to,staffPerformance:"1"});
  if(fromYear)query.set("fromYear",fromYear);
  if(toYear)query.set("toYear",toYear);
  try{
   const response=await fetch(`/api/weekly?${query}`,{cache:"no-store",signal:controller.signal});
   if(response.status===403){setState({status:"forbidden"});return}
   if(!response.ok)throw new Error();
   const result=await response.json();
   if(result.labelA!==from||result.labelB!==to||(fromYear&&result.yearA!==fromYear)||(toYear&&result.yearB!==toYear)||!result.periodA?.start||!result.periodB?.start||!Array.isArray(result.staffPerformance))throw new Error();
   setState({status:"done",rows:result.staffPerformance});
  }catch{
   if(!controller.signal.aborted)setState({status:"error"});
  }finally{request.current=null}
 }
 return <section className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-950" aria-label="Performa Weekly Staff">
  <h3 className="text-lg font-black">Performa Weekly Staff</h3>
  <p className="mt-1 text-sm text-slate-500">{from} → {to} · Khusus SPV</p>
  {(state.status==="idle"||state.status==="error")&&<button type="button" onClick={()=>void load()} className="mt-3 min-h-11 rounded-xl border border-blue-200 px-3 text-sm font-bold text-blue-700 dark:text-blue-300">{state.status==="idle"?"Lihat performa staff":"Coba lagi muat performa staff"}</button>}
  {state.status==="loading"&&<p role="status" className="mt-3 text-sm">Memuat performa staff…</p>}
  {state.status==="error"&&<p role="alert" className="mt-2 text-sm text-rose-700">Data staff belum bisa dimuat. Ringkasan Weekly Reason tetap tersedia.</p>}
  {state.status==="forbidden"&&<p className="mt-3 text-sm">Masuk dengan akun SPV untuk melihat detail per staff.</p>}
  {state.status==="done"&&(state.rows?.length?<div className="mt-3 space-y-2">
   <p className="text-xs text-slate-500">Diurutkan dari penurunan omzet terbesar. Selisih penjualan bukan kesimpulan soal penyebabnya. Tap nama untuk detail LOB.</p>
   {state.rows.map((row,i)=>{
    const delta=row.current.amount-row.previous.amount;
    return <details key={i} className="rounded-xl border px-3 py-1">
     <summary className="min-h-11 cursor-pointer py-2 text-sm"><strong>{row.name}</strong> <span className={`ml-1 font-bold ${color(delta)}`}>{difference(delta)}</span><span className="block break-words pl-4 text-xs text-slate-500">{money.format(row.previous.amount)} → {money.format(row.current.amount)}</span></summary>
     <ul className="mb-2 mt-1 divide-y border-t">{row.lobs.map(lob=>{
      const diff=lob.current.amount-lob.previous.amount;
      return <li key={lob.label} className="py-2 text-sm"><strong>{lob.label}</strong> <span className={`ml-1 font-bold ${color(diff)}`}>{difference(diff)}</span><span className="block text-xs text-slate-500">{qty.format(lob.previous.qty)} → {qty.format(lob.current.qty)} unit · {money.format(lob.previous.amount)} → {money.format(lob.current.amount)}</span></li>
     })}</ul>
    </details>
   })}
  </div>:<p className="mt-3 text-sm">Tidak ada transaksi staff yang tercatat untuk perbandingan ini.</p>)}
 </section>;
}
