"use client";

import {useEffect,useRef,useState} from "react";
import type {WeeklyStaffRow} from "@/lib/weekly-staff-performance";

const money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const qty=new Intl.NumberFormat("id-ID");
const difference=(n:number)=>n===0?"Tidak berubah":`${n>0?"+":"−"}${money.format(Math.abs(n))}`;
const color=(n:number)=>n<0?"text-rose-700 dark:text-rose-400":n>0?"text-emerald-700 dark:text-emerald-400":"text-slate-500";

const channelAccount=(name:string)=>/^(?:digimap\.co\.id|mapemall)$/i.test(name.trim());
const defaultSelection=(rows:WeeklyStaffRow[])=>rows.flatMap((row,i)=>row.current.qty>0&&!channelAccount(row.name)?[i]:[]);
const lobOrder=["iPhone","MacBook","iPad","Apple Watch","AirPods","Accessories","VAS"];
const lobLabel=(label:string)=>label==="Accessories"?"Accessories (di luar AirPods)":label;
function lobDeclines(rows:WeeklyStaffRow[]){
 return lobOrder.map(label=>({label:lobLabel(label),staff:rows.flatMap(row=>row.lobs.filter(lob=>lob.label===label&&lob.current.amount<lob.previous.amount).map(lob=>({name:row.name,previous:lob.previous,current:lob.current,delta:lob.current.amount-lob.previous.amount}))).sort((a,b)=>a.delta-b.delta).slice(0,3)})).filter(group=>group.staff.length);
}
const shortMoney=(amount:number)=>Math.abs(amount)>=1_000_000?"Rp"+new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(Math.abs(amount)/1_000_000)+" jt":money.format(Math.abs(amount));
const signedShort=(amount:number)=>(amount<0?"−":amount>0?"+":"")+shortMoney(amount);
const lobLine=(group:ReturnType<typeof lobDeclines>[number])=>group.label+": "+group.staff.map(staff=>staff.name+" "+signedShort(staff.delta)+" ("+qty.format(staff.previous.qty)+" → "+qty.format(staff.current.qty)+" unit)").join("; ")+".";
function formatEvaluation(from:string,to:string,rows:WeeklyStaffRow[],notes:Record<string,string>){
 const selected=rows.filter(row=>row.current.amount<row.previous.amount||notes[row.name]?.trim());
 const intro=selected.map(row=>{
  const delta=row.current.amount-row.previous.amount,downs=row.lobs.filter(lob=>lob.current.amount<lob.previous.amount).sort((a,b)=>(a.current.amount-a.previous.amount)-(b.current.amount-b.previous.amount)).slice(0,2);
  return row.name+": Omzet "+shortMoney(row.previous.amount)+" → "+shortMoney(row.current.amount)+" ("+signedShort(delta)+")."+(downs.length?" Penurunan terbesar di "+downs.map(lob=>lob.label).join(" dan ")+".":"")+(notes[row.name]?.trim()?" "+notes[row.name].trim():"");
 });
 const groups=lobDeclines(rows);
 return ["Evaluasi Staff | "+to+" vs "+from,...intro,"Staff dengan penurunan terbesar per LOB",groups.length?groups.map(g=>"* "+lobLine(g)).join("\n"):"Tidak ada penurunan omzet per LOB dari staff yang dipilih."].join("\n\n");
}
export default function WeeklyStaffPerformance({from,to,fromYear,toYear,demoRows}:{from:string;to:string;fromYear?:string;toYear?:string;demoRows?:WeeklyStaffRow[]}){
 const [state,setState]=useState<{status:"idle"|"loading"|"done"|"error"|"forbidden";rows?:WeeklyStaffRow[]}>(demoRows?{status:"done",rows:demoRows}:{status:"idle"});
 const[selected,setSelected]=useState<number[]>(demoRows?defaultSelection(demoRows):[]),[copyStatus,setCopyStatus]=useState(""),[copyText,setCopyText]=useState(""),[notes,setNotes]=useState<Record<string,string>>({});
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
   setState({status:"done",rows:result.staffPerformance});setSelected(defaultSelection(result.staffPerformance));setCopyStatus("");setCopyText("");
  }catch{
   if(!controller.signal.aborted)setState({status:"error"});
  }finally{request.current=null}
 }
 return <section className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-950" aria-label="Performa Weekly Staff">
  <h3 className="text-lg font-black">Performa Weekly Staff</h3>
  <p className="mt-1 text-sm text-slate-500">{from} → {to} · {demoRows?"Ilustrasi, bukan data toko":"Khusus SPV"}</p>
  {(state.status==="idle"||state.status==="error")&&<button type="button" onClick={()=>void load()} className="mt-3 min-h-11 rounded-xl border border-blue-200 px-3 text-sm font-bold text-blue-700 dark:text-blue-300">{state.status==="idle"?"Lihat performa staff":"Coba lagi muat performa staff"}</button>}
  {state.status==="loading"&&<p role="status" className="mt-3 text-sm">Memuat performa staff…</p>}
  {state.status==="error"&&<p role="alert" className="mt-2 text-sm text-rose-700">Data staff belum bisa dimuat. Ringkasan Weekly Reason tetap tersedia.</p>}
  {state.status==="forbidden"&&<p className="mt-3 text-sm">Masuk dengan akun SPV untuk melihat detail per staff.</p>}
  {state.status==="done"&&(state.rows?.length?<div className="mt-3 space-y-2">
   <p className="text-xs text-slate-500">Diurutkan dari penurunan omzet terbesar berdasarkan penjualan aktual. Tap nama untuk detail LOB. Pilih staff yang mau dimasukkan ke reason. Ringkasan otomatis mencakup penurunan omzet dan tiga penurunan terbesar per LOB; tambahkan catatan jadwal atau penempatan bila perlu.</p>
   <div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={!selected.length} onClick={async()=>{const text=formatEvaluation(from,to,state.rows!.filter((_,i)=>selected.includes(i)),notes);setCopyText(text);try{await navigator.clipboard.writeText(text);setCopyStatus("Evaluasi staff disalin.")}catch{setCopyStatus("Pilih dan salin teks di bawah.")}}} className="min-h-11 rounded-xl bg-blue-600 px-3 text-sm font-bold text-white disabled:opacity-40">Salin evaluasi staff ({selected.length})</button>
    {!demoRows&&<button type="button" onClick={()=>void load()} className="min-h-11 rounded-xl border px-3 text-sm font-bold">Perbarui staff</button>}
   </div>{copyStatus&&<p role="status" className="text-xs text-slate-500">{copyStatus}</p>}{copyText&&<textarea readOnly aria-label="Draft evaluasi staff" value={copyText} className="min-h-32 w-full rounded-xl border p-2 text-sm" onFocus={event=>event.currentTarget.select()}/>}
   <details className="rounded-xl border bg-slate-50 p-3 dark:bg-slate-900"><summary className="cursor-pointer font-bold text-sm">Staff dengan penurunan terbesar per LOB</summary><ul className="mt-2 space-y-2 text-xs">{lobDeclines(state.rows.filter((_,i)=>selected.includes(i))).map(group=><li key={group.label}>{lobLine(group)}</li>)}</ul></details>
   {state.rows.map((row,i)=>{
    const delta=row.current.amount-row.previous.amount;
    return <div key={i} className="flex items-start gap-2 rounded-xl border px-2 py-1"><label className="mt-3 flex items-center"><input type="checkbox" checked={selected.includes(i)} onChange={e=>{setSelected(prev=>e.target.checked?[...prev,i]:prev.filter(x=>x!==i));setCopyText("");setCopyStatus("")}} aria-label={`Masukkan ${row.name} ke reason`} className="h-5 w-5"/></label><details className="min-w-0 flex-1">
     <summary className="min-h-11 cursor-pointer py-2 text-sm"><strong>{row.name}</strong> <span className={`ml-1 font-bold ${color(delta)}`}>{difference(delta)}</span><span className="block break-words pl-4 text-xs text-slate-500">{money.format(row.previous.amount)} → {money.format(row.current.amount)}</span></summary>
     <ul className="mb-2 mt-1 divide-y border-t">{row.lobs.map(lob=>{
      const diff=lob.current.amount-lob.previous.amount;
      return <li key={lob.label} className="py-2 text-sm"><strong>{lob.label}</strong> <span className={`ml-1 font-bold ${color(diff)}`}>{difference(diff)}</span><span className="block text-xs text-slate-500">{qty.format(lob.previous.qty)} → {qty.format(lob.current.qty)} unit · {money.format(lob.previous.amount)} → {money.format(lob.current.amount)}</span></li>
     })}</ul>
     <label className="mb-2 block text-xs text-slate-500">Catatan untuk reason (opsional)<textarea value={notes[row.name]||""} onChange={e=>{setNotes(prev=>({...prev,[row.name]:e.target.value}));setCopyText("");setCopyStatus("")}} placeholder="Contoh: cuti, pameran, atau kondisi aktual" className="mt-1 block min-h-14 w-full rounded-lg border bg-transparent p-2"/></label>
    </details></div>
   })}
  </div>:<p className="mt-3 text-sm">Tidak ada transaksi staff yang tercatat untuk perbandingan ini.</p>)}
 </section>;
}
