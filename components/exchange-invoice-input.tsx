"use client";
import ExchangeDetailInput,{ExchangeHistoryView} from "./exchange-detail-input";
import CopasInvoiceCheck from "./copas-invoice-check";
import {useState} from "react";

export default function ExchangeInvoiceInput({onBusyChange,onSaved,disabled=false,initialTab="input",initialPeriod}:{disabled?:boolean;onBusyChange?:(busy:boolean)=>void;onSaved?:(invoice:string,added:boolean)=>void;initialTab?:"input"|"history"|"check";initialPeriod?:string}={}){
 const [tab,setTab]=useState<"input"|"history"|"check">(initialTab);
 const [busy,setBusy]=useState(false),[saved,setSaved]=useState<{invoice:string;added:boolean;date?:string;full?:boolean}|null>(null);
 const changeBusy=(value:boolean)=>{setBusy(value);onBusyChange?.(value)};
 return <div className="min-w-0 space-y-4">
  <nav aria-label="Menu Exchange" className="m238-exchange-tabs">{([["input","Input"],["history","Riwayat"],["check","Cek / Cancel"]] as const).map(([key,label])=><button key={key} type="button" disabled={busy||disabled} aria-pressed={tab===key} onClick={()=>setTab(key)}>{label}</button>)}</nav>
  {saved&&<div role="status" className="m238-exchange-saved"><b>{saved.added?"Tersimpan & terverifikasi":"Sudah terdaftar"} · {saved.invoice}</b><p>{saved.full?"Nomor tercatat di kolom Y. Jika tanggal transaksi belum tersedia, akan tampil sebagai pending.":"Detail Exchange tersimpan."}</p><button type="button" disabled={busy||disabled} onClick={()=>setTab("history")}>Lihat riwayat invoice ›</button></div>}
  {tab==="history"&&<ExchangeHistoryView disabled={disabled||busy} enableArchive initialPeriod={saved?.date?.slice(0,7)||initialPeriod} initialQuery={saved?.invoice} onBusyChange={changeBusy}/>}
  {tab==="check"&&<CopasInvoiceCheck onBusyChange={changeBusy} onChanged={()=>onSaved?.("",false)}/>}
  <div hidden={tab!=="input"}><ExchangeDetailInput disabled={disabled} allowFullPending onBusyChange={changeBusy} onSaved={(invoice,info)=>{const entry={invoice,added:info?.added!==false,date:info?.date,full:!!info?.full};setSaved(entry);onSaved?.(invoice,entry.added)}}/></div>
 </div>;
}
