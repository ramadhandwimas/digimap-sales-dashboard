"use client";
import ExchangeDetailInput,{ExchangeHistoryView} from "./exchange-detail-input";
import {useId,useRef,useState} from "react";
export default function ExchangeInvoiceInput({onBusyChange,onSaved,disabled=false}:{disabled?:boolean;onBusyChange?:(busy:boolean)=>void;onSaved?:(invoice:string,added:boolean)=>void}={}){
 const id=useId(),active=useRef(false);
 const[invoice,setInvoice]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState<{error:boolean;text:string}|null>(null);
 const [legacyReview,setLegacyReview]=useState(false);
 const [tab,setTab]=useState<"input"|"history">("input");
 const [detailBusy,setDetailBusy]=useState(false);
 const save=async()=>{
  if(active.current||disabled||detailBusy||!invoice.trim())return;
  if(!legacyReview){setLegacyReview(true);return}
  active.current=true;setBusy(true);onBusyChange?.(true);setNotice(null);
  try{
   const response=await fetch("/api/data-upload-ops",{method:"POST",headers:{"content-type":"application/json"},cache:"no-store",body:JSON.stringify({action:"exchange",noExchange:invoice.trim()})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Nomor invoice exchange gagal disimpan.");
   setNotice({error:false,text:result.message||"Nomor invoice exchange berhasil disimpan."});setInvoice("");setLegacyReview(false);onSaved?.(result.noExchange,result.added);
  }catch(error){setLegacyReview(false);setNotice({error:true,text:error instanceof Error?error.message:"Nomor invoice exchange gagal disimpan."})}
  finally{active.current=false;setBusy(false);onBusyChange?.(false)}
 };
 return <div className="min-w-0 space-y-4"><nav aria-label="Menu Exchange" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">{([["input","Input"],["history","Compile Exchange"]] as const).map(([key,label])=><button key={key} type="button" disabled={busy||detailBusy||disabled} aria-pressed={tab===key} onClick={()=>setTab(key)} className={`min-h-11 rounded-lg px-2 text-sm font-bold ${tab===key?"bg-white text-blue-700 shadow-sm dark:bg-slate-950":"text-slate-500"}`}>{label}</button>)}</nav>
 {tab==="history"?<ExchangeHistoryView disabled={disabled||busy||detailBusy} enableArchive onBusyChange={value=>{setDetailBusy(value);onBusyChange?.(value)}} />:null}
 <div hidden={tab!=="input"} className="space-y-4"><ExchangeDetailInput disabled={busy||disabled} onBusyChange={value=>{setDetailBusy(value);onBusyChange?.(value)}} onSaved={invoice=>onSaved?.(invoice,true)}/><details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-bold">Exchange penuh / pending</summary><form className="space-y-4" onSubmit={event=>{event.preventDefault();void save()}} aria-label="Input nomor invoice exchange">
  <p className="text-sm leading-6 text-slate-500">Masukkan nomor invoice exchange untuk disimpan ke daftar kolom Y. Nomor tetap bisa disimpan saat transaksi masih pending.</p>
  <label htmlFor={id} className="block text-sm font-bold">Nomor invoice exchange</label>
  <input id={id} type="text" maxLength={100} autoComplete="off" value={invoice} disabled={busy||disabled||detailBusy} onChange={event=>{setInvoice(event.target.value);setLegacyReview(false);setNotice(null)}} placeholder="Contoh: 100051953" className="min-h-11 w-full rounded-xl border bg-white px-3 text-sm dark:bg-slate-950"/>
  {notice?<p role="status" className={`rounded-xl border p-3 text-sm ${notice.error?"border-rose-200 bg-rose-50 text-rose-700":"border-emerald-200 bg-emerald-50 text-emerald-700"}`}>{notice.text}</p>:null}
  {legacyReview&&<p className="rounded-xl border p-3 text-sm">Konfirmasi invoice <strong>{invoice.trim()}</strong>: seluruh barang dan qty pada nomor ini akan dianggap exchange penuh. Untuk memilih sebagian barang, gunakan menu Konfirmasi Exchange per Barang di atas.</p>}
  <button type="submit" disabled={busy||disabled||detailBusy||!invoice.trim()} className="min-h-11 w-full rounded-xl bg-blue-600 px-4 text-sm font-black text-white disabled:opacity-40">{busy?"Menyimpan…":legacyReview?"Ya, Simpan Exchange Penuh":"Simpan No Exchange"}</button>
 </form></details></div>
 </div>;
}
