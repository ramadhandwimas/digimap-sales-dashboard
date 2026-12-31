"use client";
import {useEffect,useRef,useState} from "react";
type Item={key:string;date:string;description:string;article:string;qty:number;amount:number;exchangeQty:number};
type Plan={invoice:string;store:string;planId:string;items:Item[];legacy:boolean;archived:boolean;collision:boolean};
const money=(n:number)=>`Rp${n.toLocaleString("id-ID")}`;
type HistoryItem={article:string;description:string;salesId:string|null;salesName:string|null;confirmedBy:string|null;originalQty:number|null;exchangeQty:number|null;amount:number|null;status:string};
type HistoryRow={key:string;invoice:string;date:string|null;store:string|null;period:string;status:string;source:string;confirmedAt:string|null;confirmedBy:string|null;items:HistoryItem[]};
const salesOwner=(item:HistoryItem)=>item.salesName||item.salesId||"Belum diketahui";
const summaryOwners=(row:HistoryRow)=>[...new Set(row.items.map(salesOwner))].join(", ")||"Belum diketahui";
export type HistoryResult={period:string;rows:HistoryRow[];pending:string[]};
type ArchivePlan={planId:string;invoices:string[];newInvoices:string[];alreadyArchived:number;clearRows:number[];pending:string[];kept:string[]};
const currentMonth=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit"}).format(new Date());
export function ExchangeHistoryView({disabled=false,demo,enableArchive=false,onBusyChange,initialPeriod,initialQuery}:{disabled?:boolean;demo?:HistoryResult;enableArchive?:boolean;onBusyChange?:(busy:boolean)=>void;initialPeriod?:string;initialQuery?:string}){
 const [plan,setPlan]=useState<ArchivePlan|null>(null),[archiveBusy,setArchiveBusy]=useState(false),[archiveNotice,setArchiveNotice]=useState("");
 const archiveActive=useRef(false);
 const [period,setPeriod]=useState(()=>demo?.period??(initialPeriod&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(initialPeriod)&&initialPeriod<=currentMonth()?initialPeriod:currentMonth()));
 const [result,setResult]=useState<HistoryResult|null>(demo??null),[error,setError]=useState(""),[query,setQuery]=useState(initialQuery??""),[loading,setLoading]=useState(false);
 const requestId=useRef(0),initialLoad=useRef(false);
 const load=async(month:string)=>{
  const id=++requestId.current;setLoading(true);setError("");setResult(null);setPlan(null);
  try{if(demo){if(id===requestId.current)setResult(month===demo.period?demo:{period:month,rows:[],pending:[]});return}
   const res=await fetch("/api/exchange-history?period="+encodeURIComponent(month),{cache:"no-store"}),data=await res.json();if(!res.ok)throw Error(data.error||"Riwayat belum bisa dimuat.");if(id===requestId.current)setResult(data)}
  catch(e){if(id===requestId.current)setError(e instanceof Error?e.message:"Riwayat belum bisa dimuat.")}finally{if(id===requestId.current)setLoading(false)}
 };
 // Open the compile tab already showing the current month; demo stays isolated.
 useEffect(()=>{if(enableArchive&&!demo&&!initialLoad.current){initialLoad.current=true;void load(period)}},[enableArchive,demo,period]);
 const rows=(result?.rows||[]).filter(row=>!query.trim()||[row.invoice,summaryOwners(row),...row.items.flatMap(i=>[i.article,i.description])].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())));
 const pending=(result?.pending||[]).filter(invoice=>!query.trim()||invoice.toLowerCase().includes(query.trim().toLowerCase()));
 const changeMonth=(value:string)=>{requestId.current++;setPeriod(value);setResult(null);setError("");setLoading(false);setQuery("");setPlan(null);setArchiveNotice("")};
 const downloadArchives=()=>{
  if(!result)return;
  const archived=result.rows.filter(r=>r.source==="Exchange Monthly Archive");
  const csvCell=(v:unknown)=>{let text=String(v??"");if(/^[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"'};
  const csv=[["Period","Invoice","Archived At","Archived By"],...archived.map(r=>[r.period,r.invoice,r.confirmedAt,r.confirmedBy])].map(r=>r.map(csvCell).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"})),link=document.createElement("a");link.href=url;link.download="Arsip-Exchange-"+period+".csv";link.click();URL.revokeObjectURL(url)
 };
 const canArchive=!!enableArchive&&!demo&&period<currentMonth();
 const archive=async(action:"check"|"archive")=>{
  if(archiveActive.current||disabled||!canArchive||!result||action==="archive"&&!plan)return;
  archiveActive.current=true;setArchiveBusy(true);onBusyChange?.(true);setArchiveNotice("");
  try{
   const res=await fetch("/api/exchange-archive",{method:"POST",headers:{"content-type":"application/json"},cache:"no-store",body:JSON.stringify({action,period,includeUnmatched:false,planId:plan?.planId})}),data=await res.json();
   if(!res.ok)throw Error(data.error||"Arsip belum bisa diproses.");
   if(action==="check")setPlan(data);
   else{setPlan(null);setArchiveNotice(data.message);await load(period)}
  }catch(error){setPlan(null);setArchiveNotice(error instanceof Error?error.message:"Arsip belum bisa diproses.")}
  finally{archiveActive.current=false;setArchiveBusy(false);onBusyChange?.(false)}
 };
 return <section aria-label="Riwayat Exchange Bulanan" className="min-w-0 space-y-3">
  <div><h3 className="text-lg font-black">Compile Exchange Bulanan</h3><p className="text-xs text-slate-500">Pilih bulan untuk melihat invoice, staff, dan barang. Compile tidak mengubah data.</p></div>
  <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"><input aria-label="Bulan riwayat exchange" type="month" disabled={archiveBusy} max={currentMonth()} value={period} onChange={e=>changeMonth(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border bg-transparent px-2 text-sm"/><button type="button" aria-label="Cek Riwayat Exchange" disabled={disabled||loading||archiveBusy||!period} onClick={()=>void load(period)} className="min-h-11 shrink-0 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white disabled:opacity-40">{loading?"Memuat…":"Compile Exchange"}</button></div>
  <p className="text-[11px] text-slate-500">Periode berdasarkan tanggal invoice. Detail arsip mungkin tidak lengkap.</p>
  {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
  {result&&<>
   <div className="grid grid-cols-2 gap-2"><div className="rounded-xl border bg-blue-50 p-3 dark:bg-blue-950"><p className="text-xs">Invoice tercatat</p><p className="text-xl font-black">{new Set(result.rows.map(r=>r.invoice)).size}</p></div><div className="rounded-xl border p-3"><p className="text-xs">Invoice pending / Kolom Y</p><p className="text-xl font-black">{new Set([...result.pending,...result.rows.filter(r=>r.source.includes("Kolom Y")).map(r=>r.invoice)]).size}</p></div></div>
   <input aria-label="Cari invoice riwayat" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari invoice, staff, atau barang" className="min-h-11 w-full rounded-xl border bg-transparent px-3 text-sm"/><p role="status" className="text-xs font-semibold text-slate-500">{new Set([...rows.map(r=>r.invoice),...pending]).size} invoice · {rows.length} catatan · {pending.length} pending</p>
   {pending.length>0&&<div className="space-y-2" aria-label="Invoice pending">{pending.map(invoice=><div key={invoice} className="rounded-xl border p-3"><b>{invoice}</b><p className="text-xs text-slate-500">Tersimpan di kolom Y · tanggal invoice belum diketahui</p></div>)}</div>}
   {!rows.length&&!pending.length&&<p className="text-sm text-slate-500">Tidak ada catatan yang cocok di periode ini. Coba bulan lain jika tanggal invoice berbeda.</p>}
   <div className="divide-y rounded-2xl border bg-white px-3 dark:bg-slate-950">
   {rows.map(row=><details key={row.key} className="group py-3 text-sm"><summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 [&::-webkit-details-marker]:hidden"><div className="min-w-0"><b className="block break-words text-sm">{row.invoice}</b><span className="block text-xs text-slate-500">{row.date||"Tanggal belum tersedia"} · {row.store||"Store —"}</span></div><span className="flex max-w-[132px] items-center gap-1 text-right text-xs font-bold text-blue-700 dark:text-blue-300">{row.status}<span className="text-slate-400 group-open:rotate-90" aria-hidden>›</span></span><span className="col-span-2 min-w-0 break-words text-xs">Sales/pemilik transaksi: <b>{summaryOwners(row)}</b></span>{row.confirmedBy&&<span className="col-span-2 break-words text-xs text-slate-500">Dikonfirmasi oleh: {row.confirmedBy}</span>}<span className="col-span-2 break-words text-xs text-slate-500">{row.items.length?row.items.map(i=>i.description||i.article||"Barang belum tersedia").join(" · "):"Detail barang belum tersedia"}</span></summary>
   <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900"><p className="text-xs text-slate-500">{row.source}{row.confirmedAt?" · Dicatat "+row.confirmedAt:""}</p>
   {row.items.length?row.items.map((item,i)=><div key={i} className="border-t pt-2 text-xs"><b className="block break-words text-sm">{item.description||item.article||"Barang belum tersedia"}</b><p className="break-all text-slate-500">{item.article}</p><p>Sales/pemilik transaksi: {salesOwner(item)}</p>{item.confirmedBy&&item.confirmedBy!==row.confirmedBy&&<p>Dikonfirmasi oleh: {item.confirmedBy}</p>}<p>{item.status} · Qty awal {item.originalQty??"—"} · Qty exchange {item.exchangeQty??"—"}</p><p className="font-bold">{row.source.includes("Kolom Y")?"Nilai invoice":item.status==="Cancel"?"Nilai cancel":item.status==="Tidak diketahui"?"Nilai tercatat":"Nilai exchange"} {item.amount===null?"Belum diketahui":money(item.amount)}</p></div>):<p className="text-xs">Detail barang dan nominal belum tersedia.</p>}</div></details>)}
   </div>
   <p className="text-[11px] text-slate-500">Catatan arsip dan detail bisa merujuk invoice yang sama.</p>
   {enableArchive&&result.rows.some(r=>r.source==="Exchange Monthly Archive")&&<button type="button" className="min-h-11 w-full rounded-xl border px-3 text-sm font-bold" onClick={downloadArchives}>Download Arsip CSV Bulan Ini</button>}
   {enableArchive&&<section className="space-y-3 rounded-xl border p-3" aria-label="Pengarsipan Exchange"><h4 className="font-bold">Arsip bulan tutup</h4><p className="text-xs text-slate-500">Arsip hanya memindahkan nomor exchange penuh di kolom Y yang bulannya terverifikasi. Detail per barang tetap tersimpan. Nomor yang belum diketahui bulannya tetap di Y.</p>
   {!canArchive?<p className="text-xs font-bold">Arsip hanya tersedia untuk bulan yang sudah selesai.</p>:<button type="button" disabled={disabled||archiveBusy||loading} onClick={()=>void archive("check")} className="min-h-11 w-full rounded-xl border px-3 text-sm font-bold disabled:opacity-40">{archiveBusy?"Memproses…":"Tinjau daftar untuk arsip"}</button>}
   {plan&&<div className="space-y-2 rounded-xl border border-amber-200 p-3 text-sm"><p className="font-bold">Pratinjau arsip {period} · belum disimpan</p><p>{plan.newInvoices.length} invoice baru · {plan.alreadyArchived} sudah diarsip · {plan.clearRows.length} sel Y akan dikosongkan.</p><p>{plan.kept.length} nomor dari bulan lain/lebih dari satu bulan tetap di Y.</p>{plan.pending.length>0&&<p className="break-words">{plan.pending.length} nomor belum diketahui bulannya (tetap di Y): {plan.pending.join(", ")}</p>}<p className="break-words">Daftar nomor: {plan.invoices.join(", ")||"Tidak ada invoice yang cocok."}</p>
   <button type="button" disabled={disabled||archiveBusy||(!plan.newInvoices.length&&!plan.clearRows.length)} onClick={()=>void archive("archive")} className="min-h-11 w-full rounded-xl bg-blue-600 px-3 text-sm font-bold text-white disabled:opacity-40">Konfirmasi Arsip & Bersihkan Y Terverifikasi</button></div>}
   {archiveNotice&&<p role="status" className="rounded-xl border p-3 text-sm">{archiveNotice}</p>}</section>}
  </>}
 </section>;
}
export default function ExchangeDetailInput({disabled=false,onBusyChange,onSaved,allowFullPending=false}:{disabled?:boolean;onBusyChange?:(busy:boolean)=>void;onSaved?:(invoice:string,info?:{added?:boolean;date?:string;full?:boolean})=>void;allowFullPending?:boolean}){
 const[invoice,setInvoice]=useState(""),[store,setStore]=useState("M238"),[mode,setMode]=useState("partial"),[plan,setPlan]=useState<Plan|null>(null),[quantities,setQuantities]=useState<Record<string,number>>({}),[review,setReview]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");const active=useRef(false);
 const [fullReview,setFullReview]=useState(false);
 const reset=()=>{setPlan(null);setReview(false);setFullReview(false);setNotice("")};
 const valid=/^\d{5,100}$/.test(invoice.trim());
 const saveFull=async()=>{
  if(active.current||disabled||!valid||!fullReview)return;
  active.current=true;setBusy(true);onBusyChange?.(true);setNotice("");
  try{const response=await fetch("/api/data-upload-ops",{method:"POST",headers:{"content-type":"application/json"},cache:"no-store",body:JSON.stringify({action:"exchange",noExchange:invoice.trim()})});const result=await response.json();if(!response.ok||result.ok!==true||result.verified!==true)throw Error(result.error||"Penyimpanan belum terverifikasi. Cek riwayat sebelum mencoba lagi.");setPlan(null);setFullReview(false);setNotice(result.message);onSaved?.(result.noExchange,{added:result.added,full:true});setInvoice("");}
  catch(e){setFullReview(false);setNotice(e instanceof Error?e.message:"Penyimpanan belum terverifikasi.")}finally{active.current=false;setBusy(false);onBusyChange?.(false)}
 };
 const request=async(action:"check"|"save")=>{
  if(active.current||disabled||!valid)return;setFullReview(false);active.current=true;setBusy(true);onBusyChange?.(true);setNotice("");
  try{const response=await fetch("/api/exchange-detail",{method:"POST",headers:{"content-type":"application/json"},cache:"no-store",body:JSON.stringify({action,invoice:invoice.trim(),store,mode,planId:plan?.planId,items:plan?.items.map(r=>({key:r.key,qty:mode==="all"?r.qty:quantities[r.key]??0}))})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Exchange gagal diproses.");
   if(action==="check"){setPlan(result);setQuantities(Object.fromEntries(result.items.map((r:Item)=>[r.key,r.exchangeQty])));setReview(false)}else{if(result.ok!==true||result.verified!==true)throw Error("Exchange belum terverifikasi. Cek riwayat sebelum mencoba kembali.");setPlan(null);setReview(false);setNotice(result.message+(result.warning?` ${result.warning}`:""));onSaved?.(invoice.trim(),{added:true,date:result.date});setInvoice("")}
  }catch(e){setReview(false);setNotice(e instanceof Error?e.message:"Exchange gagal.")}finally{active.current=false;setBusy(false);onBusyChange?.(false)}
 };
 const totals=(plan?.items||[]).reduce((a,r)=>{const q=mode==="all"?r.qty:quantities[r.key]??0;return{exchange:a.exchange+q,remaining:a.remaining+r.qty-q,amount:a.amount+Math.round(r.amount*(r.qty-q)/r.qty*100)/100}},{exchange:0,remaining:0,amount:0});
 return <section className="space-y-4" aria-label="Exchange per barang">
  <p className="text-xs text-slate-500">Cek invoice, pilih barang yang ditukar, lalu konfirmasi.</p>
  <label className="block text-sm font-bold">Toko<select aria-label="Toko exchange" value={store} disabled={busy||disabled} onChange={e=>{setStore(e.target.value);reset()}} className="mt-2 min-h-11 w-full rounded-xl border bg-transparent px-3"><option>M238</option><option>M996</option></select></label>
  <label className="block text-sm font-bold">Nomor invoice<input aria-label="Nomor invoice detail exchange" value={invoice} inputMode="numeric" autoComplete="off" maxLength={100} disabled={busy||disabled} onChange={e=>{setInvoice(e.target.value);reset()}} placeholder="Masukkan nomor invoice" className="mt-2 min-h-11 w-full rounded-xl border bg-transparent px-3"/></label>
  <button type="button" disabled={busy||disabled||!valid||fullReview} onClick={()=>void request("check")} className="min-h-11 w-full rounded-xl border px-4 font-bold disabled:opacity-40">{busy?"Memproses…":"Cek Barang dalam Invoice"}</button>
  {allowFullPending&&!plan?.items.length&&<div className="space-y-2 rounded-xl border p-3"><p className="text-xs text-slate-500">Invoice belum ada di SPW? Simpan sebagai exchange penuh/pending ke kolom Y tanpa menunggu upload. Nomor ini berlaku untuk seluruh barang pada invoice tersebut; jangan gunakan jika hanya sebagian barang ditukar.</p>{fullReview?<><p className="text-sm font-bold">Konfirmasi exchange penuh / pending: {invoice.trim()}</p><div className="flex gap-2"><button type="button" disabled={busy||disabled} onClick={()=>setFullReview(false)} className="min-h-11 flex-1 rounded-xl border">Batal</button><button type="button" disabled={busy||disabled||!valid} onClick={()=>void saveFull()} className="min-h-11 flex-1 rounded-xl bg-blue-600 px-2 font-bold text-white">{busy?"Menyimpan…":"Ya, Simpan"}</button></div></>:<button type="button" disabled={busy||disabled||!valid} onClick={()=>{setFullReview(true);setNotice("")}} className="min-h-11 w-full rounded-xl border px-3 text-sm font-bold disabled:opacity-40">Simpan Exchange Penuh / Pending</button>}</div>}
  {notice&&<p role="status" className="rounded-xl border p-3 text-sm">{notice}</p>}
  {plan&&<div className="space-y-3">{!plan.items.length?<p>Invoice belum ditemukan. Jika exchange penuh, gunakan Simpan Exchange Penuh / Pending di atas. Untuk exchange sebagian, upload SPW atau lakukan Cut Off terlebih dahulu.</p>:<>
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
