"use client";
import {useRef,useState} from "react";
type Item={key:string;date:string;description:string;article:string;qty:number;amount:number;exchangeQty:number};
type Plan={invoice:string;store:string;planId:string;items:Item[];legacy:boolean;archived:boolean;collision:boolean};
const money=(n:number)=>`Rp${n.toLocaleString("id-ID")}`;
type HistoryItem={article:string;description:string;salesId:string|null;salesName:string|null;confirmedBy:string|null;originalQty:number|null;exchangeQty:number|null;amount:number|null;status:string};
type HistoryRow={key:string;invoice:string;date:string|null;store:string|null;period:string;status:string;source:string;confirmedAt:string|null;confirmedBy:string|null;items:HistoryItem[]};
const salesOwner=(item:HistoryItem)=>item.salesName||item.salesId||"Belum diketahui";
const summaryOwners=(row:HistoryRow)=>[...new Set(row.items.map(salesOwner))].join(", ")||"Belum diketahui";
export type HistoryResult={period:string;rows:HistoryRow[];pending:string[]};
export function ExchangeHistoryView({disabled=false,demo}:{disabled?:boolean;demo?:HistoryResult}){
 const [period,setPeriod]=useState(()=>demo?.period??new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit"}).format(new Date()));
 const [result,setResult]=useState<HistoryResult|null>(demo??null),[error,setError]=useState(""),[query,setQuery]=useState(""),[loading,setLoading]=useState(false);
 const requestId=useRef(0);
 const load=async(month:string)=>{
  const id=++requestId.current;setLoading(true);setError("");setResult(null);
  try{if(demo){if(id===requestId.current)setResult(month===demo.period?demo:{period:month,rows:[],pending:[]});return}
   const res=await fetch("/api/exchange-history?period="+encodeURIComponent(month),{cache:"no-store"}),data=await res.json();if(!res.ok)throw Error(data.error||"Riwayat belum bisa dimuat.");if(id===requestId.current)setResult(data)}
  catch(e){if(id===requestId.current)setError(e instanceof Error?e.message:"Riwayat belum bisa dimuat.")}finally{if(id===requestId.current)setLoading(false)}
 };
 const rows=(result?.rows||[]).filter(row=>!query.trim()||row.invoice.includes(query.trim()));
 const changeMonth=(value:string)=>{requestId.current++;setPeriod(value);setResult(null);setError("");setLoading(false);setQuery("")};
 return <section aria-label="Riwayat Exchange Bulanan" className="min-w-0 space-y-3">
  <div className="flex min-w-0 items-center gap-2"><input aria-label="Bulan riwayat exchange" type="month" value={period} onChange={e=>changeMonth(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border bg-transparent px-2 text-sm"/><button type="button" aria-label="Cek Riwayat Exchange" disabled={disabled||loading||!period} onClick={()=>void load(period)} className="min-h-11 shrink-0 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white disabled:opacity-40">{loading?"Memuat…":"Cek"}</button></div>
  <p className="text-[11px] text-slate-500">Periode berdasarkan tanggal invoice. Detail arsip mungkin tidak lengkap.</p>
  {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
  {result&&<><input aria-label="Cari invoice riwayat" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nomor invoice" className="min-h-11 w-full rounded-xl border bg-transparent px-3 text-sm"/><p role="status" className="text-xs font-semibold text-slate-500">{new Set(rows.map(r=>r.invoice)).size} invoice · {rows.length} catatan</p>
   {!rows.length&&<p className="text-sm text-slate-500">Tidak ada catatan di periode ini.</p>}
   <div className="divide-y rounded-2xl border bg-white px-3 dark:bg-slate-950">
   {rows.map(row=><details key={row.key} className="group py-3 text-sm"><summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 [&::-webkit-details-marker]:hidden"><div className="min-w-0"><b className="block break-words text-sm">{row.invoice}</b><span className="block text-xs text-slate-500">{row.date||"Tanggal belum tersedia"} · {row.store||"Store —"}</span></div><span className="flex max-w-[132px] items-center gap-1 text-right text-xs font-bold text-blue-700 dark:text-blue-300">{row.status}<span className="text-slate-400 group-open:rotate-90" aria-hidden>›</span></span><span className="col-span-2 min-w-0 break-words text-xs">Sales/pemilik transaksi: <b>{summaryOwners(row)}</b></span>{row.confirmedBy&&<span className="col-span-2 break-words text-xs text-slate-500">Dikonfirmasi oleh: {row.confirmedBy}</span>}</summary>
   <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900"><p className="text-xs text-slate-500">{row.source}{row.confirmedAt?" · Dicatat "+row.confirmedAt:""}</p>
   {row.items.length?row.items.map((item,i)=><div key={i} className="border-t pt-2 text-xs"><b className="block break-words text-sm">{item.description||item.article||"Barang belum tersedia"}</b><p className="break-all text-slate-500">{item.article}</p><p>Sales/pemilik transaksi: {salesOwner(item)}</p>{item.confirmedBy&&item.confirmedBy!==row.confirmedBy&&<p>Dikonfirmasi oleh: {item.confirmedBy}</p>}<p>{item.status} · Qty awal {item.originalQty??"—"} · Qty exchange {item.exchangeQty??"—"}</p><p className="font-bold">{row.source.includes("Kolom Y")?"Nilai invoice":item.status==="Cancel"?"Nilai cancel":item.status==="Tidak diketahui"?"Nilai tercatat":"Nilai exchange"} {item.amount===null?"Belum diketahui":money(item.amount)}</p></div>):<p className="text-xs">Detail barang dan nominal belum tersedia.</p>}</div></details>)}
   </div>
   {!!result.pending.length&&<details className="rounded-xl border p-3 text-xs"><summary className="font-bold">{result.pending.length} invoice pending · tanggal belum diketahui</summary><p className="mt-2 break-all">{result.pending.join(", ")}</p></details>}
   <p className="text-[11px] text-slate-500">Catatan arsip dan detail bisa merujuk invoice yang sama.</p>
  </>}
 </section>;
}
export default function ExchangeDetailInput({disabled=false,onBusyChange,onSaved}:{disabled?:boolean;onBusyChange?:(busy:boolean)=>void;onSaved?:(invoice:string)=>void}){
 const[invoice,setInvoice]=useState(""),[store,setStore]=useState("M238"),[mode,setMode]=useState("partial"),[plan,setPlan]=useState<Plan|null>(null),[quantities,setQuantities]=useState<Record<string,number>>({}),[review,setReview]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");const active=useRef(false);
 const reset=()=>{setPlan(null);setReview(false);setNotice("")};
 const request=async(action:"check"|"save")=>{
  if(active.current)return;active.current=true;setBusy(true);onBusyChange?.(true);setNotice("");
  try{const response=await fetch("/api/exchange-detail",{method:"POST",headers:{"content-type":"application/json"},cache:"no-store",body:JSON.stringify({action,invoice:invoice.trim(),store,mode,planId:plan?.planId,items:plan?.items.map(r=>({key:r.key,qty:mode==="all"?r.qty:quantities[r.key]??0}))})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Exchange gagal diproses.");
   if(action==="check"){setPlan(result);setQuantities(Object.fromEntries(result.items.map((r:Item)=>[r.key,r.exchangeQty])));setReview(false)}else{setPlan(null);setReview(false);setNotice(result.message+(result.warning?` ${result.warning}`:""));onSaved?.(invoice.trim())}
  }catch(e){setReview(false);setNotice(e instanceof Error?e.message:"Exchange gagal.")}finally{active.current=false;setBusy(false);onBusyChange?.(false)}
 };
 const totals=(plan?.items||[]).reduce((a,r)=>{const q=mode==="all"?r.qty:quantities[r.key]??0;return{exchange:a.exchange+q,remaining:a.remaining+r.qty-q,amount:a.amount+Math.round(r.amount*(r.qty-q)/r.qty*100)/100}},{exchange:0,remaining:0,amount:0});
 return <section className="space-y-4" aria-label="Exchange per barang">
  <p className="text-xs text-slate-500">Cek invoice, pilih barang yang ditukar, lalu konfirmasi.</p>
  <label className="block text-sm font-bold">Toko<select aria-label="Toko exchange" value={store} disabled={busy||disabled} onChange={e=>{setStore(e.target.value);reset()}} className="mt-2 min-h-11 w-full rounded-xl border bg-transparent px-3"><option>M238</option><option>M996</option></select></label>
  <label className="block text-sm font-bold">Nomor invoice<input aria-label="Nomor invoice detail exchange" value={invoice} inputMode="numeric" disabled={busy||disabled} onChange={e=>{setInvoice(e.target.value);reset()}} placeholder="Masukkan nomor invoice" className="mt-2 min-h-11 w-full rounded-xl border bg-transparent px-3"/></label>
  <button type="button" disabled={busy||disabled||!invoice.trim()} onClick={()=>void request("check")} className="min-h-11 w-full rounded-xl border px-4 font-bold disabled:opacity-40">{busy?"Memproses…":"Cek Barang dalam Invoice"}</button>
  {notice&&<p role="status" className="rounded-xl border p-3 text-sm">{notice}</p>}
  {plan&&<div className="space-y-3">{!plan.items.length?<p>Invoice belum ditemukan. Upload SPW atau lakukan Cut Off terlebih dahulu.</p>:<>
   {plan.legacy&&<p className="rounded-xl border p-3 text-sm">Invoice ini sebelumnya exchange penuh di kolom Y. Setelah konfirmasi, pengaturan diganti sesuai pilihan barang di bawah.</p>}
   {plan.archived||plan.collision?<p className="rounded-xl border p-3 text-sm">{plan.archived?"Invoice sudah masuk arsip exchange penuh. Arsip lama tetap dipertahankan.":"Invoice/artikel sama ada di dua POS. Pengaturan ditahan agar toko lain tidak ikut terpotong."}</p>:<>
    <label className="block text-sm font-bold">Jenis exchange<select aria-label="Jenis exchange" disabled={busy||disabled||review} value={mode} onChange={e=>{setMode(e.target.value);setReview(false)}} className="mt-2 min-h-11 w-full rounded-xl border bg-transparent px-3"><option value="partial">Exchange Sebagian</option><option value="all">Exchange Semua</option></select></label>
    {plan.items.map(r=><div key={r.key} className="space-y-2 rounded-xl border p-3 text-sm"><strong className="block">{r.description||r.article}</strong><p>{r.date} · {r.article}</p><p>Qty awal {r.qty} · {money(r.amount)}</p><label className="flex items-center justify-between gap-3">Qty exchange<input aria-label={`Qty exchange ${r.article} ${r.date} harga ${money(r.amount/r.qty)}`} type="number" min={0} max={r.qty} step={1} value={mode==="all"?r.qty:quantities[r.key]??0} disabled={busy||disabled||review||mode==="all"} onChange={e=>{setQuantities(q=>({...q,[r.key]:Math.min(r.qty,Math.max(0,Math.floor(Number(e.target.value)||0)))}));setReview(false)}} className="min-h-11 w-24 rounded-xl border bg-transparent px-3"/></label><p>Tetap dihitung: {r.qty-(mode==="all"?r.qty:quantities[r.key]??0)} qty</p></div>)}
    <div className="rounded-xl border p-3 text-sm"><strong>{review?"Konfirmasi akhir":"Ringkasan"}</strong><p>{totals.exchange} qty di-exchange.</p><p>{totals.remaining} qty senilai {money(totals.amount)} tetap dihitung.</p></div>
    {review?<div className="flex gap-2"><button type="button" disabled={busy||disabled} onClick={()=>setReview(false)} className="min-h-11 flex-1 rounded-xl border px-3 font-bold">Ubah Pilihan</button><button type="button" disabled={busy||disabled} onClick={()=>void request("save")} className="min-h-11 flex-1 rounded-xl bg-blue-600 px-3 font-bold text-white">Ya, Konfirmasi Exchange</button></div>:<button type="button" disabled={busy||disabled||totals.exchange<=0} onClick={()=>setReview(true)} className="min-h-11 w-full rounded-xl bg-blue-600 px-4 font-bold text-white disabled:opacity-40">Tinjau & Konfirmasi</button>}
   </>}
  </>}</div>}
 </section>;
}
