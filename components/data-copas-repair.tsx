"use client";
import {useRef,useState} from "react";
import CopasVoucherCleanup from "./copas-voucher-cleanup";
import {AlertTriangle,ArrowRight,CircleCheck,ListChecks,LoaderCircle,WandSparkles} from "lucide-react";

type Scope="all"|"device"|"accessory-vas";
type Notice={kind:"success"|"error";text:string}|null;
type RepairChange={column:string;field:string;from:string;to:string};
type RepairItem={row:number;article:string;description:string;changes:RepairChange[];suggested?:boolean;suggestionReason?:string;referenceArticle?:string};
type MasterSuggestion={article:string;description:string;brand:string;category:string;type:string;scheme:string;core:string;reason:string;strength:"strong"|"possible"};
type RepairIssue={row:number;article:string;description:string;detail:string;masterSuggestions?:MasterSuggestion[]};
type ScopeSample={row:number;article:string;description:string;group:string};
type Preview={
 scope?:Scope;
 checkedRows:number;
 rowsWithNA:number;
 totalRowsWithNA:number;
 totalNACells:number;
 outOfScopeNARows:number;
 outOfScopeSamples:ScopeSample[];
 naRepairRows:number;
 vendorRows:number;
 typeRows?:number;
 recommendationRows?:number;
 masterSuggestionRows?:number;
 staleRows?:number;
 rowsWithBlankType?:number;
 repairRows:number;
 changedCells:number;
 unresolvedNARows:number;
 repairItems:RepairItem[];
 repairItemsTotal:number;
 issues:RepairIssue[];
 planId:string;
 message:string;
};

type Props={onBusyChange?:(busy:boolean)=>void;scope?:Scope;onChanged?:()=>void|Promise<void>};
export default function DataCopasRepair({onBusyChange,scope="all",onChanged}:Props={}){
 const [tab,setTab]=useState<"classification"|"voucher">("classification"),[busy,setBusy]=useState(false);
 const changeBusy=(value:boolean)=>{setBusy(value);onBusyChange?.(value)};
 if(scope!=="all")return <ClassificationRepair scope={scope} onBusyChange={onBusyChange}/>;
 return <div className="space-y-3"><nav className="grid grid-cols-2 gap-1 rounded-xl border bg-white p-1 dark:bg-slate-950">{([["classification","Klasifikasi"],["voucher","Voucher"]] as const).map(([key,label])=><button key={key} type="button" disabled={busy} aria-pressed={tab===key} onClick={()=>setTab(key)} className={`min-h-11 rounded-lg text-sm font-bold ${tab===key?"bg-blue-600 text-white":"text-slate-500"}`}>{label}</button>)}</nav>{tab==="voucher"?<CopasVoucherCleanup onBusyChange={changeBusy} onChanged={onChanged}/>:<ClassificationRepair scope={scope} onBusyChange={changeBusy}/>}</div>;
}
function ClassificationRepair({onBusyChange,scope="all"}:Props={}){
 const scopeLabel=scope==="device"?"Device":scope==="accessory-vas"?"Aksesoris & VAS":"Semua kategori";
 const scopeDescription=scope==="device"?"Hanya Product Group DEVICES yang diperiksa. Aksesori, AirPods, dan VAS tidak termasuk.":scope==="accessory-vas"?"Hanya Product Group ACCESSORIES dan VAS yang diperiksa. Device tidak termasuk.":"Memeriksa semua kategori berdasarkan SAP Article di Master.";
 const rules=scope==="device"?"Type/model dan klasifikasi Device dibandingkan dengan Master terbaru.":scope==="accessory-vas"?"Klasifikasi aksesori/VAS dan Vendor dibandingkan dengan Master terbaru.":"Type/model, klasifikasi, dan Vendor dibandingkan dengan Master terbaru.";
 const active=useRef(false);
 const[busy,setBusy]=useState<"check"|"apply"|null>(null);
 const[notice,setNotice]=useState<Notice>(null);
 const[preview,setPreview]=useState<Preview|null>(null);
 const[copied,setCopied]=useState("");
 const copyArticle=async(article:string)=>{try{await navigator.clipboard.writeText(article);setCopied(article)}catch{setCopied("");setNotice({kind:"error",text:"Tidak bisa menyalin otomatis. Tekan dan tahan kode SAP untuk menyalin."})}};

 const check=async()=>{
  if(active.current)return;active.current=true;
  setBusy("check");onBusyChange?.(true);setNotice(null);setPreview(null);setCopied("");
  try{
   const response=await fetch("/api/data-upload-ops",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"repair-copas",scope,dryRun:true}),cache:"no-store"});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Pengecekan Data Copas gagal");
   setPreview(result);
   if(!Number(result.repairRows||0)&&!Number(result.unresolvedNARows||0))setNotice(result.outOfScopeNARows?{kind:"error",text:`Pada ${scopeLabel} tidak ditemukan N/A yang bisa diperbaiki, tetapi seluruh Data Copas masih memiliki ${result.totalRowsWithNA} baris N/A (${result.totalNACells} sel). Sebanyak ${result.outOfScopeNARows} baris berada di luar kategori ${scopeLabel} atau kategorinya belum terbaca.`}:{kind:"success",text:`Data Copas kategori ${scopeLabel} sudah sesuai. Tidak ada Type kosong atau klasifikasi N/A yang perlu diperbaiki.`});
  }catch(error){setNotice({kind:"error",text:error instanceof Error?error.message:"Pengecekan Data Copas gagal"})}
  finally{active.current=false;setBusy(null);onBusyChange?.(false)}
 };

 const apply=async()=>{
  if(!preview?.repairRows||active.current)return;
  const approved=window.confirm(`Perbaiki ${preview.repairRows} baris dan ${preview.changedCells} sel sesuai daftar?\n\nKategori: ${scopeLabel}. Perbaikan mengikuti daftar pada kategori ini. Qty dan Amount tidak diubah.`);
  if(!approved)return;
  active.current=true;setBusy("apply");onBusyChange?.(true);setNotice(null);
  try{
   const response=await fetch("/api/data-upload-ops",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"repair-copas",scope:preview.scope||scope,planId:preview.planId}),cache:"no-store"});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Perbaikan Data Copas gagal");
   setNotice({kind:"success",text:result.message||"Data Copas berhasil diperbaiki."});
   setPreview(null);
   window.dispatchEvent?.(new CustomEvent("m238:data-activity",{detail:{label:"Perbaiki Data Copas",timestamp:new Date().toISOString(),detail:`${result.repairRows??0} baris • ${result.changedCells??0} sel`}}));
  }catch(error){setNotice({kind:"error",text:error instanceof Error?error.message:"Perbaikan Data Copas gagal"})}
  finally{active.current=false;setBusy(null);onBusyChange?.(false)}
 };

 return <section className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-950 sm:p-5" aria-label={`Cek dan perbaiki Data Copas · ${scopeLabel}`}>
  <div className="flex items-start gap-3"><span className="rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950"><WandSparkles size={20}/></span><div><h3 className="font-extrabold">Cek &amp; Perbaiki Data Copas · {scopeLabel}</h3><p className="mt-1 text-sm text-slate-500">{scopeDescription}</p></div></div>
  <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500 dark:bg-slate-900">{rules} Vendor tanpa referensi di Master dilewati tanpa peringatan. Placeholder N/A pada kolom yang tidak dipakai dikosongkan. Qty, Amount, dan klasifikasi lain yang sudah terisi tidak diubah.</p>
  {notice?<div role="status" className={`mt-3 rounded-xl border p-3 text-sm font-bold ${notice.kind==="success"?"border-emerald-200 bg-emerald-50 text-emerald-700":"border-rose-200 bg-rose-50 text-rose-700"}`}>{notice.kind==="success"?<CircleCheck className="mr-2 inline size-4"/>:null}{notice.text}</div>:null}

  {preview?<div className="mt-4 space-y-3">
   <div className="grid grid-cols-2 gap-2">
    <Summary value={preview.repairRows} label="Siap diperbaiki" tone="blue"/>
    {scope!=="accessory-vas"?<Summary value={preview.typeRows||0} label="Type/model diisi" tone={preview.typeRows?"blue":"slate"}/>:null}
    {scope!=="device"?<Summary value={preview.vendorRows} label="Vendor di-update" tone={preview.vendorRows?"blue":"slate"}/>:null}
    <Summary value={preview.recommendationRows||0} label="Rekomendasi pola lama" tone={preview.recommendationRows?"blue":"slate"}/>
    <Summary value={preview.masterSuggestionRows||0} label="Baris dengan saran artikel Master" tone={preview.masterSuggestionRows?"blue":"slate"}/>
    <Summary value={preview.staleRows||0} label="Data lama di-update" tone={preview.staleRows?"blue":"slate"}/>
    <Summary value={preview.unresolvedNARows} label="Perlu diperiksa" tone={preview.unresolvedNARows?"amber":"slate"}/>
   </div>
   <p className="text-xs text-slate-500">Diperiksa {preview.checkedRows} baris · {scopeLabel}. Ditemukan {preview.rowsWithNA} baris N/A pada kategori ini{scope!=="accessory-vas"?` dan ${preview.rowsWithBlankType||0} baris Type kosong`:""}. Total seluruh Data Copas: {preview.totalRowsWithNA||0} baris N/A ({preview.totalNACells||0} sel){preview.outOfScopeNARows?`; ${preview.outOfScopeNARows} baris berada di luar kategori ini atau belum terklasifikasi`:""}. Periksa daftar perubahan sebelum menyimpan.</p>

   {preview.repairItems.length?<details open className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 dark:border-blue-900 dark:bg-blue-950/20">
    <summary className="cursor-pointer text-sm font-black text-blue-800 dark:text-blue-200">Daftar yang akan diperbaiki ({preview.repairItemsTotal})</summary>
    {preview.repairItemsTotal>preview.repairItems.length?<p className="mt-2 text-xs text-blue-700">Menampilkan {preview.repairItems.length} baris pertama dari {preview.repairItemsTotal}. Semua baris tetap mengikuti daftar pemeriksaan saat disimpan.</p>:null}
    <div className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">{preview.repairItems.map(item=><article key={`${item.row}-${item.article}`} className="rounded-xl border bg-white p-3 text-xs dark:bg-slate-950">
     <div className="flex flex-wrap items-center gap-2"><div className="font-black">Baris {item.row} · {item.article}</div>{item.suggested?<span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-black text-violet-700">REKOMENDASI</span>:null}</div>
     <div className="mt-1 text-slate-500">{item.description||"Tanpa deskripsi"}</div>
     {item.suggested?<div className="mt-2 rounded-lg bg-violet-50 px-2 py-1.5 font-semibold text-violet-700 dark:bg-violet-950/30 dark:text-violet-200">{item.suggestionReason}{item.referenceArticle?` Referensi: ${item.referenceArticle}.`:""}</div>:null}
     <div className="mt-2 space-y-1">{item.changes.map(change=><div key={change.column} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 dark:bg-slate-900">
      <span><b>{change.column} · {change.field}</b><br/><span className="text-rose-600">{change.from||"Kosong"}</span></span><ArrowRight className="size-3.5 text-slate-400"/><span className="font-bold text-emerald-700 break-words">{change.to||"Kosong (tidak digunakan)"}</span>
     </div>)}</div>
    </article>)}</div>
   </details>:null}

   {preview.issues.length?<details open className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20">
    <summary className="cursor-pointer text-sm font-black text-amber-800 dark:text-amber-200">Perlu diperiksa &amp; rekomendasi artikel ({preview.issues.length})</summary>
    <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">Saran Master adalah referensi, bukan penggantian SAP. Periksa model, kapasitas dan warna sebelum koreksi Master. Saran tidak masuk tombol perbaikan otomatis.</p>
    <div className="mt-3 space-y-2">{preview.issues.map(issue=><article key={`${issue.row}-${issue.article}`} className="rounded-xl border border-amber-100 bg-white p-3 text-xs dark:bg-slate-950">
     <div className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600"/><div><div className="font-black">Baris {issue.row} · {issue.article}</div><div className="mt-1 text-slate-500">{issue.description}</div><div className="mt-1 font-bold text-amber-700">{issue.detail}</div></div></div>
     {issue.masterSuggestions?.length?<div className="mt-3 space-y-2"><b className="text-blue-700 dark:text-blue-300">Saran artikel dari Master</b>{issue.masterSuggestions.map((suggestion,index)=><div key={suggestion.article+"-"+index} className="rounded-xl border border-blue-100 bg-blue-50/50 p-3 dark:border-blue-900 dark:bg-blue-950/20">
      <div className="flex flex-wrap items-center justify-between gap-1"><strong className="break-all text-sm select-all">{suggestion.article}</strong><button type="button" className="rounded-lg border bg-white px-2 py-1 font-bold text-blue-700 dark:bg-slate-950" onClick={()=>void copyArticle(suggestion.article)}>{copied===suggestion.article?"Tersalin":"Salin SAP"}</button></div>
      <p className="mt-1 font-semibold">{suggestion.description||"Tanpa deskripsi"}</p>
      <p className="mt-1 text-blue-700 dark:text-blue-300"><b>{suggestion.strength==="strong"?"Kemiripan kuat":"Kemungkinan mirip"}</b> · {suggestion.reason}</p>
      <div className="mt-2 grid grid-cols-2 gap-1 text-slate-600 dark:text-slate-300"><span>Brand: <b>{suggestion.brand}</b></span><span>Kategori: <b>{suggestion.category}</b></span><span>Type: <b>{suggestion.type||"—"}</b></span><span>Group: <b>{suggestion.scheme}</b></span><span>Core: <b>{suggestion.core}</b></span></div>
     </div>)}</div>:<p className="mt-2 text-slate-500">Belum ada artikel Master yang cukup mirip untuk dijadikan referensi.</p>}
    </article>)}</div>
   </details>:null}

   {preview.outOfScopeSamples?.length?<details open className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-900 dark:bg-rose-950/20">
    <summary className="cursor-pointer text-sm font-black text-rose-800 dark:text-rose-200">N/A di luar kategori {scopeLabel} ({preview.outOfScopeNARows})</summary>
    <p className="mt-2 text-xs text-rose-700">Baris ini tidak diubah dari menu {scopeLabel} agar kategori lain tidak salah terklasifikasi.</p>
    <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">{preview.outOfScopeSamples.map(item=><article key={`${item.row}-${item.article}`} className="rounded-xl border border-rose-100 bg-white p-3 text-xs dark:bg-slate-950"><div className="font-black">Baris {item.row} · {item.article}</div><div className="mt-1 text-slate-500">{item.description||"Tanpa deskripsi"}</div><div className="mt-1 font-bold text-rose-700">Kelompok: {item.group}</div></article>)}</div>
   </details>:null}

   {preview.repairRows?<button type="button" disabled={Boolean(busy)} onClick={()=>void apply()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-black text-white disabled:opacity-50">{busy==="apply"?<LoaderCircle className="size-4 animate-spin"/>:<WandSparkles className="size-4"/>}{busy==="apply"?"Memperbaiki Data…":`Perbaiki ${preview.repairRows} Baris Sekarang`}</button>:null}
  </div>:null}

  <button type="button" disabled={Boolean(busy)} onClick={()=>void check()} className={`${preview?"mt-3 bg-white text-blue-700 ring-1 ring-blue-200 dark:bg-slate-950":"mt-4 bg-blue-600 text-white"} flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black disabled:opacity-50`}>{busy==="check"?<LoaderCircle className="size-4 animate-spin"/>:<ListChecks className="size-4"/>}{busy==="check"?"Memeriksa Data Copas…":preview?"Cek Ulang Data Copas":"Cek Data Copas"}</button>
 </section>
}

function Summary({value,label,tone}:{value:number;label:string;tone:"blue"|"amber"|"slate"}){
 const colors=tone==="blue"?"border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200":tone==="amber"?"border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200":"border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200";
 return <div className={`rounded-xl border p-2.5 ${colors}`}><div className="text-xl font-black">{value}</div><div className="mt-1 text-[10px] font-bold leading-4 sm:text-xs">{label}</div></div>
}
