"use client";
import {CutoffDifferences,CutoffVoucherNotice,CutoffQtyNotice,type CutoffVoucher} from "@/components/cutoff-differences";
import type {CutoffDifference,CutoffQtyReconciled} from "@/lib/m238-cutoff-source";
import ExchangeInvoiceInput from "@/components/exchange-invoice-input";
import CopasInvoiceCheck from "@/components/copas-invoice-check";
import {SpwStoreSelect} from "@/components/spw-store-select";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {ChevronDown,X} from "lucide-react";

type Action="copas-invoices"|"spw-upload"|"exchange"|"cutoff"|"copas-repair"|"spw-clear"|"soh-upload"|"soh-clear"|null;
type Notice={type:"success"|"error";text:string}|null;
type SpwTotals={count:number;qty:number;amount:number};
type SpwReview={id:string;store:string;dates:string[];active:SpwTotals;upload:SpwTotals};
type CutoffPreview={
 sourceCount:number;sourceAmount:number;currentCount:number;currentAmount:number;newCount:number;newAmount:number;
 skippedCount:number;skippedAmount:number;ignoredCount:number;projectedCount:number;projectedAmount:number;differenceCount:number;differenceAmount:number;
 isBalanced:boolean;planId:string;bulkSalesCount:number;
 bulkSales:Array<{salesId:string;salesName:string;invoice:string;article:string;description:string;count:number;qtyEach:number;amountEach:number;totalAmount:number}>;
 message?:string;
};
type DataActivity={label:string;timestamp:string;detail?:string};
function recordDataActivity(label:string,detail?:string){
 const activity:DataActivity={label,timestamp:new Date().toISOString(),detail};
 try{localStorage.setItem("m238-last-data-activity",JSON.stringify(activity))}catch{}
 window.dispatchEvent?.(new CustomEvent("m238:data-activity",{detail:activity}));
}
const input="h-11 w-full rounded-xl border bg-white px-3 dark:bg-slate-900";
const primary="rounded-xl bg-blue-600 px-4 py-3 font-black text-white disabled:opacity-50";
const danger="rounded-xl bg-rose-600 px-4 py-3 font-black text-white disabled:opacity-50";
const rupiah=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value)||0);

function Modal({title,onClose,children,inline=false}:{title:string;onClose:()=>void;children:React.ReactNode;inline?:boolean}){
 if(inline)return <section className="m238-settings-form space-y-4" aria-label={title}>{children}</section>;
 if(typeof document==="undefined")return null;
 return createPortal(
  <div
   className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
   role="dialog"
   aria-modal="true"
   onMouseDown={e=>{if(e.currentTarget===e.target)onClose()}}
  >
   <div className="max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl border bg-white shadow-2xl dark:bg-slate-950 sm:max-w-lg sm:rounded-3xl">
    <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white/95 p-4 backdrop-blur dark:bg-slate-950/95">
     <h3 className="text-lg font-black">{title}</h3>
     <button onClick={onClose} className="rounded-xl border p-2" aria-label="Tutup"><X className="size-4"/></button>
    </div>
    <div className="space-y-4 p-4">{children}</div>
   </div>
  </div>,
  document.body
 )
}
function NoticeBox({notice}:{notice:Notice}){if(!notice)return null;return <div role="status" className={`rounded-xl border p-3 text-sm font-bold whitespace-pre-line ${notice.type==="success"?"border-emerald-200 bg-emerald-50 text-emerald-700":"border-rose-200 bg-rose-50 text-rose-700"}`}>{notice.text}</div>}

export function DailySalesDataActions({onChanged,tool,onBusyChange}:{onChanged:()=>void|Promise<void>;tool?:"spw-upload"|"exchange"|"cutoff"|"spw-clear";onBusyChange?:(busy:boolean)=>void}){
 const[spwStore,setSpwStore]=useState("M238"),[spwReview,setSpwReview]=useState<SpwReview|null>(null);
 const fileRef=useRef<HTMLInputElement>(null),[menu,setMenu]=useState(false),[action,setAction]=useState<Action>(tool??null),[busy,updateBusy]=useState(false),[notice,setNotice]=useState<Notice>(null),[progress,setProgress]=useState("");
 const running=useRef(false);
 const setBusy=(value:boolean)=>{running.current=value;updateBusy(value)};
 useEffect(()=>{onBusyChange?.(busy)},[busy,onBusyChange]);
 const[cutMode,setCutMode]=useState<"date"|"month">("date"),[cutValue,setCutValue]=useState(()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date())),[cutoffPreview,setCutoffPreview]=useState<CutoffPreview|null>(null);
 const[cutoffDifferences,setCutoffDifferences]=useState<CutoffDifference[]>([]),[cutoffVoucher,setCutoffVoucher]=useState<CutoffVoucher|null>(null),[qtyReconciled,setQtyReconciled]=useState<CutoffQtyReconciled[]>([]);
 const clearCutoffReview=()=>{setCutoffPreview(null);setCutoffDifferences([]);setCutoffVoucher(null);setQtyReconciled([])};

 const open=(a:Action)=>{setMenu(false);setSpwReview(null);setAction(a);setNotice(null);setProgress("");clearCutoffReview()};
 const close=()=>{if(!busy)setAction(null)};
 const uploadSpw=async(reviewId?:string)=>{
  if(running.current)return;
  const file=fileRef.current?.files?.[0];
  if(!file)return setNotice({type:"error",text:"Pilih file SPW terlebih dahulu."});
  setBusy(true);setProgress("Menunggu konfirmasi simpan…");setNotice(null);setSpwReview(null);
  try{
   const fd=new FormData();fd.append("file",file);fd.append("store",spwStore);if(reviewId)fd.append("spwReviewId",reviewId);
   const r=await fetch("/api/upload-spw",{method:"POST",body:fd,cache:"no-store"});
   const j=await r.json();
   if(r.status===409&&j.review?.id){setSpwReview(j.review);return}
   if(!r.ok){setNotice({type:"error",text:j.error||"Upload SPW ditolak. Cek hasil simpan sebelum mengulang."});return}
   if(j.previewOnly){setNotice({type:"success",text:`Simulasi upload SPW ${spwStore}. Data toko belum diubah.\nPenjualan file ini: ${rupiah(Number(j.uploadedSalesAmount)||0)}\nVoucher: ${rupiah(Number(j.uploadedVoucherAmount)||0)} (${j.uploadedVoucherCount??0} baris), tidak termasuk penjualan.`});return}
   if(!j.fast?.ok){setNotice({type:"error",text:"Status simpan SPW belum terkonfirmasi. Cek hasil simpan sebelum upload ulang."});return}
   const summaryWarning=j.dailySummaryCache?.ok===false?" Ringkasan belum berhasil diperbarui. Jangan upload ulang.":"";
   setNotice({type:"success",text:`SPW ${spwStore} tersimpan.\nPenjualan file ini: ${rupiah(Number(j.uploadedSalesAmount)||0)}\nVoucher: ${rupiah(Number(j.uploadedVoucherAmount)||0)} (${j.uploadedVoucherCount??0} baris), tidak termasuk penjualan.\nGabungan M238 + M996: ${rupiah(Number(j.combinedAmount)||0)}.${summaryWarning}`});
   if(fileRef.current)fileRef.current.value="";
   // Keep a confirmed write successful even if refreshing the page fails.
   setProgress("");
   try{recordDataActivity("Upload SPW",`${spwStore} • ${file.name}`);await onChanged()}catch{}
  }catch{
   setNotice({type:"error",text:"Status simpan SPW belum terkonfirmasi. Cek hasil simpan sebelum upload ulang."});
  }finally{setProgress("");setBusy(false)}
 };
 const checkCutoff=async()=>{if(running.current)return;if(!cutValue)return;setBusy(true);setNotice(null);clearCutoffReview();try{const r=await fetch("/api/data-upload-ops",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"cutoff",mode:cutMode,value:cutValue,dryRun:true}),cache:"no-store"}),j=await r.json();setCutoffVoucher(j.voucherExcluded??null);setQtyReconciled(j.qtyReconciled??[]);if(!r.ok){setCutoffDifferences(j.differences??[]);throw new Error(j.differences?.length?"Data belum cocok. Tidak ada transaksi ditambahkan.":j.error||"Pengecekan Cut Off gagal")}setCutoffPreview(j);if(!Number(j.newCount||0))setNotice({type:j.isBalanced?"success":"error",text:j.message||(j.isBalanced?"Data periode ini sudah ada di Data Copas.":"RAW dan Data Copas masih memiliki selisih. Cek detail sebelum melanjutkan.")})}catch(e){setNotice({type:"error",text:e instanceof Error?e.message:"Pengecekan Cut Off gagal"})}finally{setBusy(false)}};
 const cutoff=async()=>{if(running.current)return;if(!cutoffPreview?.planId||!Number(cutoffPreview.newCount||0))return;setBusy(true);setNotice(null);try{const r=await fetch("/api/data-upload-ops",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"cutoff",mode:cutMode,value:cutValue,planId:cutoffPreview.planId}),cache:"no-store"}),j=await r.json();if(!r.ok){clearCutoffReview();setCutoffDifferences(j.differences??[]);setCutoffVoucher(j.voucherExcluded??null);setQtyReconciled(j.qtyReconciled??[]);setNotice({type:"error",text:j.differences?.length?"Data belum cocok. Tidak ada transaksi ditambahkan.":j.error||"Cut Off gagal"});return}setNotice({type:"success",text:j.message||`Cut Off berhasil. ${j.rows||0} baris baru ditambahkan ke Data Copas.`});clearCutoffReview();recordDataActivity("Cut Off Data",`${j.newCount??j.rows??0} baru • ${j.skippedCount??0} sudah ada • ${cutValue}`);await onChanged()}catch(e){clearCutoffReview();setNotice({type:"error",text:e instanceof Error?e.message:"Cut Off gagal"})}finally{setBusy(false)}};
 const repairCopas=async()=>{if(running.current)return;setBusy(true);setProgress("Mengecek Data Copas dan Master terbaru...");setNotice(null);try{const previewRes=await fetch("/api/data-upload-ops",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"repair-copas",dryRun:true}),cache:"no-store"}),preview=await previewRes.json();if(!previewRes.ok)throw new Error(preview.error||"Pengecekan Data Copas gagal");if(!Number(preview.repairRows||0)){setProgress("");setNotice({type:"success",text:preview.message||"Data Copas sudah sesuai dengan Master terbaru."});return}const unresolved=Number(preview.unresolvedNARows||0)?`\n${preview.unresolvedNARows} baris N/A belum memiliki SAP Article di Master dan tidak akan diubah.`:"";const ok=confirm(`${preview.message}\nTotal ${preview.changedCells} sel klasifikasi akan disesuaikan.${unresolved}\n\nLanjutkan perbaikan? Kolom transaksi, Qty, Amount, Week, Store, dan Concept tidak akan diubah.`);if(!ok){setProgress("");return}setProgress("Memperbaiki klasifikasi Data Copas...");const r=await fetch("/api/data-upload-ops",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"repair-copas",planId:preview.planId}),cache:"no-store"}),j=await r.json();if(!r.ok)throw new Error(j.error||"Perbaikan Data Copas gagal");setProgress("Ready");setNotice({type:"success",text:j.message||"Data Copas berhasil diperbaiki."});recordDataActivity("Perbaiki Data Copas",`${j.repairRows??0} baris • ${j.changedCells??0} sel`);await onChanged()}catch(e){setProgress("");setNotice({type:"error",text:e instanceof Error?e.message:"Perbaikan Data Copas gagal"})}finally{setBusy(false)}};
 const clearSpw=async()=>{if(running.current)return;if(!confirm("Yakin ingin clear SPW aktif? Data upload aktif dan cache Daily Sales akan dikosongkan. Data Cut Off/history tetap aman."))return;setBusy(true);try{const r=await fetch("/api/data-tools",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"clear-spw"}),cache:"no-store"}),j=await r.json();if(!r.ok)throw new Error(j.error||"Clear SPW gagal");setNotice({type:"success",text:j.message||"SPW aktif dan Fast Daily Sales berhasil dikosongkan. Silakan upload file terbaru."});recordDataActivity("Clear SPW","Data SPW aktif dikosongkan");await onChanged()}catch(e){setNotice({type:"error",text:e instanceof Error?e.message:"Clear SPW gagal"})}finally{setBusy(false)}};
 return <div className="relative">
  {!tool&&<button onClick={()=>setMenu(v=>!v)} className="flex items-center gap-2 rounded-xl border bg-white px-3 py-2.5 text-sm font-black dark:bg-slate-950">Kelola Data <ChevronDown className="size-4"/></button>}
  {menu&&<div className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-2xl border bg-white p-2 shadow-xl dark:bg-slate-950">{[["spw-upload","Upload SPW"],["exchange","No Exchange Invoice"],["copas-invoices","Cek Invoice Exchange/Cancel"],["cutoff","Cut Off Data"],["copas-repair","Cek & Perbaiki Data Copas"],["spw-clear","Clear SPW"]].map(([k,l])=><button key={k} onClick={()=>open(k as Action)} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-900">{l}</button>)}</div>}
  {action==="spw-upload"&&<Modal inline={!!tool} title="Upload SPW" onClose={close}><SpwStoreSelect value={spwStore} onChange={value=>{setSpwStore(value);setSpwReview(null);setNotice(null)}} disabled={busy}/><input aria-label="File SPW" ref={fileRef} type="file" onChange={()=>{setSpwReview(null);setNotice(null)}} disabled={busy} accept=".xlsx,.xls" className="w-full rounded-xl border p-2"/><NoticeBox notice={notice}/>{spwReview?<div role="alert" className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
   <p className="font-black">File ini mungkin lebih lama</p>
   <p>Data aktif {spwReview.store} belum diganti. File ini kehilangan beberapa baris penjualan pada periode yang sama ({spwReview.dates[0]}{spwReview.dates.length>1?` s.d. ${spwReview.dates.at(-1)}`:""}).</p>
   <p>SPW aktif: {spwReview.active.count} baris · {spwReview.active.qty} qty · {rupiah(spwReview.active.amount)}<br/>File ini: {spwReview.upload.count} baris · {spwReview.upload.qty} qty · {rupiah(spwReview.upload.amount)}</p>
   <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>{if(fileRef.current)fileRef.current.value="";setSpwReview(null)}} className="rounded-xl border bg-white px-3 py-2 font-bold">Pilih file terbaru</button><button type="button" onClick={()=>void uploadSpw(spwReview.id)} className="rounded-xl border border-amber-600 px-3 py-2 font-bold">Ganti dengan file koreksi</button></div>
  </div>:<button disabled={busy} onClick={()=>void uploadSpw()} className={`${primary} w-full`}>{busy?progress||"Memproses...":`Upload SPW ${spwStore}`}</button>}</Modal>}
  {action==="copas-invoices"&&<Modal inline={!!tool} title="Cek Invoice Exchange/Cancel" onClose={close}><CopasInvoiceCheck onBusyChange={setBusy} onChanged={onChanged}/></Modal>}
  {action==="exchange"&&<Modal inline={!!tool} title="No Exchange Invoice" onClose={close}><ExchangeInvoiceInput onBusyChange={setBusy} onSaved={(invoice,added)=>{recordDataActivity(added?"Exchange dikonfirmasi":"No Exchange sudah terdaftar",`Invoice ${invoice}`);void onChanged()}}/></Modal>}
  {action==="cutoff"&&<Modal inline={!!tool} title="Cek & Cut Off Data" onClose={close}><p className="text-sm text-slate-500">Pilih periode, lalu cek sebelum menyimpan.</p><select aria-label="Periode Cut Off" disabled={busy} className={input} value={cutMode} onChange={e=>{const m=e.target.value as "date"|"month";setCutMode(m);setCutValue(m==="date"?new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()):new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit"}).format(new Date()));clearCutoffReview();setNotice(null)}}><option value="date">Tanggal</option><option value="month">Bulan</option></select><input aria-label="Tanggal atau bulan Cut Off" disabled={busy} className={input} type={cutMode==="date"?"date":"month"} value={cutValue} onChange={e=>{setCutValue(e.target.value);clearCutoffReview();setNotice(null)}}/><CutoffVoucherNotice voucher={cutoffVoucher}/><CutoffQtyNotice rows={qtyReconciled}/><CutoffDifferences differences={cutoffDifferences} onUploadSpw={()=>open("spw-upload")}/>{cutoffPreview&&<div className="space-y-3 rounded-2xl border bg-slate-50 p-3 dark:bg-slate-900"><div className={`rounded-xl p-3 text-sm font-black ${cutoffPreview.isBalanced?"bg-emerald-100 text-emerald-800":"bg-amber-100 text-amber-800"}`}>{cutoffPreview.isBalanced?(cutoffPreview.newCount?"✓ Data siap diproses":"✓ Sudah tersimpan · Tidak ada data baru"):"⚠ Pembagian data masih memiliki selisih"}</div><div className="grid grid-cols-2 gap-2 text-sm"><div className="rounded-xl bg-white p-3 dark:bg-slate-950"><span className="text-xs text-slate-500">SPW/RAW aktif</span><div className="font-black">{cutoffPreview.sourceCount} baris</div><div>{rupiah(cutoffPreview.sourceAmount)}</div></div><div className="rounded-xl bg-white p-3 dark:bg-slate-950"><span className="text-xs text-slate-500">Sudah cocok di Data Copas</span><div className="font-black">{cutoffPreview.skippedCount} baris</div><div>{rupiah(cutoffPreview.skippedAmount)}</div></div><div className="rounded-xl bg-white p-3 dark:bg-slate-950"><span className="text-xs text-slate-500">Akan ditambahkan</span><div className="font-black">{cutoffPreview.newCount} baris</div><div>{rupiah(cutoffPreview.newAmount)}</div></div><div className="rounded-xl bg-white p-3 dark:bg-slate-950"><span className="text-xs text-slate-500">{cutMode==="date"?"Total tanggal setelah Cut Off":"Total bulan setelah Cut Off"}</span><div className="font-black">{cutoffPreview.projectedCount} baris</div><div>{rupiah(cutoffPreview.projectedAmount)}</div></div></div>{cutoffPreview.bulkSales.length>0&&<details className="rounded-xl bg-white p-3 text-sm dark:bg-slate-950"><summary className="cursor-pointer font-black">Transaksi borongan ditemukan ({cutoffPreview.bulkSalesCount})</summary><div className="mt-2 space-y-2">{cutoffPreview.bulkSales.map((item,index)=><div key={`${item.invoice}-${item.article}-${index}`} className="border-t pt-2"><div className="font-bold">{item.count}× {item.description||item.article}</div><div className="text-xs text-slate-500">Invoice {item.invoice} • {item.salesName||item.salesId} • {rupiah(item.totalAmount)}</div></div>)}</div></details>}<div className="text-xs text-slate-500">SPW/RAW aktif: {cutoffPreview.skippedCount} sudah ada + {cutoffPreview.newCount} baru{cutoffPreview.ignoredCount?` • ${cutoffPreview.ignoredCount} baris kosong/tidak valid diabaikan`:""}.</div></div>}<NoticeBox notice={notice}/>{!cutoffPreview?<button disabled={busy||!cutValue} onClick={checkCutoff} className={`${primary} w-full`}>{busy?"Mengecek...":"Cek Data Terlebih Dahulu"}</button>:<div className="grid grid-cols-2 gap-2"><button disabled={busy} onClick={checkCutoff} className="rounded-xl border px-4 py-3 font-black">Cek Ulang</button><button disabled={busy||!cutoffPreview.newCount||!cutoffPreview.isBalanced} onClick={cutoff} className={primary}>{busy?"Memproses...":cutoffPreview.newCount?"Konfirmasi Cut Off":"Sudah Cut Off"}</button></div>}</Modal>}
  {action==="copas-repair"&&<Modal inline={!!tool} title="Cek & Perbaiki Data Copas" onClose={close}><p className="text-sm text-slate-600 dark:text-slate-300">Cocokkan kembali SAP Article di Data Copas dengan Master terbaru. Kolom Type, Product Category, Brand, Core Product, Product Scheme, dan Vendor yang N/A atau berbeda akan diperbaiki.</p><div className="rounded-xl border bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-900">Date, Sales ID, Invoice, SAP Article, Qty, Amount, Week, Store, dan Concept tetap aman dan tidak diubah.</div>{progress&&<div className="rounded-xl bg-slate-50 p-3 text-sm font-bold dark:bg-slate-900">{progress}</div>}<NoticeBox notice={notice}/><button disabled={busy} onClick={repairCopas} className={`${primary} w-full`}>{busy?"Memproses...":"Cek & Perbaiki Sekarang"}</button></Modal>}
  {action==="spw-clear"&&<Modal inline={!!tool} title="Clear SPW" onClose={close}><p className="text-sm text-slate-500">Clear SPW aktif, SALES DASHBOARD DATA current, dan DAILY SALES CACHE current. Data Cut Off/history, No Exchange, Config, Schedule, dan SOH tetap aman.</p><NoticeBox notice={notice}/><button disabled={busy} onClick={clearSpw} className={`${danger} w-full`}>{busy?"Memproses...":"Ya, Clear SPW"}</button></Modal>}
 </div>
}

export function SohDataActions({onChanged,tool,onBusyChange}:{onChanged:()=>void|Promise<void>;tool?:"soh-upload"|"soh-clear";onBusyChange?:(busy:boolean)=>void}){
 const fileRef=useRef<HTMLInputElement>(null),[menu,setMenu]=useState(false),[action,setAction]=useState<Action>(tool??null),[busy,updateBusy]=useState(false),[notice,setNotice]=useState<Notice>(null);
 const running=useRef(false);
 const setBusy=(value:boolean)=>{running.current=value;updateBusy(value)};
 useEffect(()=>{onBusyChange?.(busy)},[busy,onBusyChange]);
 const upload=async()=>{if(running.current)return;const file=fileRef.current?.files?.[0];if(!file)return setNotice({type:"error",text:"Pilih file SOH terlebih dahulu."});setBusy(true);try{const fd=new FormData();fd.append("file",file);const r=await fetch("/api/upload-soh",{method:"POST",body:fd,cache:"no-store"}),j=await r.json();if(!r.ok)throw new Error(j.error||"Upload SOH gagal");setNotice({type:"success",text:`Upload SOH berhasil. ${j.rows} baris tersimpan di MASTER DATA M238.`});recordDataActivity("Upload SOH",`${file.name} · ${j.rows} baris`);if(fileRef.current)fileRef.current.value="";await onChanged()}catch(e){setNotice({type:"error",text:e instanceof Error?e.message:"Upload SOH gagal"})}finally{setBusy(false)}};
 const clear=async()=>{if(running.current)return;if(!confirm("Yakin ingin Clear SOH aktif? Hanya data SOH aktif yang akan dikosongkan."))return;setBusy(true);try{const r=await fetch("/api/data-tools",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"clear-soh"}),cache:"no-store"}),j=await r.json();if(!r.ok)throw new Error(j.error||"Clear SOH gagal");setNotice({type:"success",text:j.message||"SOH aktif berhasil dikosongkan."});recordDataActivity("Clear SOH","Data SOH aktif dikosongkan");await onChanged()}catch(e){setNotice({type:"error",text:e instanceof Error?e.message:"Clear SOH gagal"})}finally{setBusy(false)}};
 return <div className="relative">{!tool&&<button onClick={()=>setMenu(v=>!v)} className="flex items-center gap-2 rounded-xl border bg-white px-3 py-2.5 text-sm font-black dark:bg-slate-950">Kelola SOH <ChevronDown className="size-4"/></button>}{menu&&<div className="absolute right-0 top-12 z-50 w-48 overflow-hidden rounded-2xl border bg-white p-2 shadow-xl dark:bg-slate-950"><button onClick={()=>{setMenu(false);setAction("soh-upload");setNotice(null)}} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-900">Upload SOH</button><button onClick={()=>{setMenu(false);setAction("soh-clear");setNotice(null)}} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-900">Clear SOH</button></div>}{action==="soh-upload"&&<Modal inline={!!tool} title="Upload SOH" onClose={()=>!busy&&setAction(null)}><input aria-label="File SOH" ref={fileRef} type="file" disabled={busy} accept=".xlsx,.xls" className="w-full rounded-xl border p-2"/><NoticeBox notice={notice}/><button disabled={busy} onClick={upload} className={`${primary} w-full`}>{busy?"Mengunggah...":"Upload SOH"}</button></Modal>}{action==="soh-clear"&&<Modal inline={!!tool} title="Clear SOH" onClose={()=>!busy&&setAction(null)}><p className="text-sm text-slate-500">Clear hanya data SOH aktif. SPW, Daily Sales, Cut Off, No Exchange, Config, Schedule tidak disentuh.</p><NoticeBox notice={notice}/><button disabled={busy} onClick={clear} className={`${danger} w-full`}>{busy?"Memproses...":"Ya, Clear SOH"}</button></Modal>}</div>
}
