"use client";
import {useMemo,useState} from "react";
import type {VasCandidate} from "@/lib/vas-pricelist";

type Preview={total:number;newCount:number;existing:number;reviewCount:number;entries:VasCandidate[];skipped:string[];planId:string;imported?:number;error?:string};
const price=(amount:number|null)=>amount===null?"—":new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(amount);
const names:Record<string,string>={QOALA:"Qoala",TELKOMSEL:"Telkomsel",XL:"XL",INDOSAT:"Indosat"};
export default function VasPricelistUpload({onBusyChange}:{onBusyChange?:(busy:boolean)=>void}){
 const[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState<Preview|null>(null),[provider,setProvider]=useState(""),[view,setView]=useState("new"),[limit,setLimit]=useState(25);
 const[busy,setBusy]=useState<"preview"|"import"|null>(null),[error,setError]=useState(""),[saved,setSaved]=useState<number|null>(null);
 const visible=useMemo(()=>preview?.entries.filter(r=>(!provider||provider===r.provider)&&(!view||view===r.status))??[],[preview,provider,view]);
 async function run(mode:"preview"|"import"){
  if(!file||busy||(mode==="import"&&!preview))return;
  setBusy(mode);onBusyChange?.(true);setError("");
  if(mode==="preview"){setPreview(null);setSaved(null)}
  try{
   const form=new FormData();form.set("file",file);form.set("mode",mode);if(mode==="import"&&preview)form.set("planId",preview.planId);
   const r=await fetch("/api/upload-vas-pricelist",{method:"POST",body:form,cache:"no-store"});const payload:Preview=await r.json().catch(()=>({error:"Respons dashboard tidak terbaca. Periksa ulang sebelum menyimpan."}));
   if(!r.ok){if(mode==="import")setPreview(null);throw Error(payload.error||"Data Master VAS belum bisa diproses.")}
   setPreview(payload);setLimit(25);if(mode==="import")setSaved(Number(payload.imported)||0);
  }catch(e){if(mode==="import")setPreview(null);setError(e instanceof Error?e.message:"Gagal membaca file.")}
  finally{setBusy(null);onBusyChange?.(false)}
 }
 return <section className="acc-pricelist space-y-4" aria-label="Perbarui Master VAS">
   <div><h3 className="text-lg font-bold">Perbarui Master VAS</h3><p>File Provider &amp; Protection untuk Qoala, Telkomsel, XL, dan Indosat.</p><p><strong>Hanya data Master.</strong> Tidak mengubah harga jual di Price List &amp; Promo.</p></div>
   <label className="block">File Excel (maks. 4 MB)<input className="block w-full" type="file" accept=".xls,.xlsx" disabled={!!busy} onChange={e=>{const f=e.target.files?.[0]??null;setFile(f&&f.size<=4*1024*1024?f:null);setPreview(null);setSaved(null);setError(f&&f.size>4*1024*1024?"Ukuran file maksimal 4 MB.":"")}}/></label>
   <button className="rounded-xl border px-4 py-2 font-semibold" disabled={!file||!!busy} onClick={()=>void run("preview")}>{busy==="preview"?"Membaca file…":"Cek Data Master VAS"}</button>
   {error?<p role="alert" className="text-red-700 dark:text-red-300">{error}</p>:null}
   {saved!==null?<p role="status">{saved?saved+" artikel VAS baru ditambahkan ke Master.":"Tidak ada artikel VAS baru yang disimpan."} Accessories, artikel lama, dan harga aktif tidak diubah.</p>:null}
   {preview?<div className="space-y-3">
    <div className="grid grid-cols-3 gap-2 text-center text-sm">{[[preview.newCount,"Artikel baru"],[preview.existing,"Sudah ada"],[preview.reviewCount,"Perlu cek"]].map(([n,label])=><div key={label} className="rounded-xl border p-2"><strong className="block text-lg">{n}</strong>{label}</div>)}</div>
    <div className="flex flex-wrap gap-3"><label>Provider <select className="rounded-md border bg-transparent p-1" value={provider} onChange={e=>{setProvider(e.target.value);setLimit(25)}}><option value="">Semua provider</option>{Object.entries(names).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label>Status <select className="rounded-md border bg-transparent p-1" value={view} onChange={e=>{setView(e.target.value);setLimit(25)}}><option value="">Semua status</option><option value="new">Artikel baru</option><option value="existing">Sudah ada</option><option value="review">Perlu cek</option></select></label></div>
    <p className="text-sm">Harga di bawah mengikuti kolom Excel untuk diperiksa, bukan harga aktif dashboard. Simpan hanya menambahkan artikel VAS baru ke Master.</p>
    {preview.total>preview.entries.length?<p className="text-sm">Pratinjau memuat {preview.entries.length} dari {preview.total} artikel. Simpan dinonaktifkan; pecah workbook agar semua artikel bisa dicek.</p>:null}
    {!visible.length?<p>Tidak ada artikel untuk filter ini.</p>:null}
    <ul className="space-y-2">{visible.slice(0,limit).map(r=><li className="rounded-xl border p-3" key={r.article}><div className="flex flex-wrap items-center justify-between gap-1 text-sm"><b>{names[r.provider]||r.provider}</b><span>{r.status==="new"?"Artikel baru":r.status==="existing"?"Sudah ada":"Perlu cek"}</span></div><div className="font-semibold">{r.description}</div><small>{r.article} · {r.sheet}, baris {r.row}</small><div className="mt-1 flex flex-wrap gap-x-4 text-sm"><span>Current SRP: <b>{price(r.current)}</b></span><span>Repricing: <b>{price(r.repricing)}</b></span></div>{r.notes?<p className="text-sm">{r.notes}</p>:null}{r.reason?<p className="text-sm text-red-700 dark:text-red-300">{r.reason}</p>:null}</li>)}</ul>
    {visible.length>limit?<button className="rounded-lg border px-3 py-2" onClick={()=>setLimit(n=>n+25)}>Lihat 25 berikutnya</button>:null}
    {preview.skipped.length?<details><summary>Tab yang tidak dipakai</summary><p>{preview.skipped.join(", ")}</p></details>:null}
    {saved===null?<button className="rounded-xl bg-blue-700 px-4 py-2 font-bold text-white disabled:opacity-50" disabled={!preview.newCount||!!busy||preview.total>preview.entries.length} onClick={()=>void run("import")}>{busy==="import"?"Menyimpan…":`Simpan ${preview.newCount} artikel VAS baru`}</button>:null}
   </div>:null}
 </section>;
}
