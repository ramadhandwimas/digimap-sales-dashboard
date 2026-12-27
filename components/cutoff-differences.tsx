"use client";
import {useState} from "react";
import CutoffCorrection from "@/components/cutoff-correction";
import type {CutoffDifference,CutoffReviewGroup,CutoffQtyReconciled} from "@/lib/m238-cutoff-source";
export type CutoffVoucher={count:number;amount:number;storedCount:number;storedAmount:number};
const rupiah=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
const signed=(value:number)=>value===0?"Rp0":`${value<0?"−":"+"}${rupiah(Math.abs(value))}`;
const day=(date:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
export function CutoffVoucherNotice({voucher}:{voucher?:CutoffVoucher|null}){
 if(!voucher)return null;
 return <div className="flex flex-wrap items-center justify-between gap-1 rounded-xl bg-blue-50 px-3 py-2.5 text-xs text-blue-900 dark:bg-blue-950 dark:text-blue-200">
  <span><b className="block text-sm">Voucher tidak dihitung</b>{voucher.count} baris · bukan penjualan</span><strong className="text-sm">{rupiah(voucher.amount)}</strong>
  {voucher.storedCount>0&&<span className="basis-full text-[11px] opacity-75">Voucher lama tetap tersimpan di Data Copas.</span>}
 </div>
}
export function CutoffQtyNotice({rows}:{rows:CutoffQtyReconciled[]}){
 if(!rows.length)return null;
 const total=rows.reduce((n,r)=>n+r.recordedQty-r.spwQty,0);
 return <details className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950" aria-label="Qty data lama dicocokkan">
  <summary className="cursor-pointer font-bold">{rows.length} baris lama sudah dicocokkan · {total>0?"+":""}{total} qty</summary>
  <p className="mt-1 text-xs">Nominal cocok; Qty hasil perkiraan SPW mengikuti nilai RAW dan Data Copas yang sama. Tidak ada transaksi yang diubah atau ditambahkan dari baris ini.</p>
  <div className="mt-2 divide-y divide-emerald-200">{rows.map((r,i)=><div key={i} className="py-2"><div className="flex justify-between gap-2"><b>{day(r.date)}</b><b>{r.spwQty} → {r.recordedQty} qty</b></div><p className="break-words text-xs">Invoice {r.invoice} · {r.article}</p><p className="text-xs">{rupiah(r.amount)} · {r.store}</p></div>)}</div>
 </details>
}
function ReviewLines({title,group,correction}:{title:string;group:CutoffReviewGroup;correction?:{date:string;store:string;demo:boolean;raw:CutoffReviewGroup;spw:CutoffReviewGroup}}){
 return <section className="space-y-1"><h4 className="text-xs font-bold">{title}</h4>{group.rows.length?<ul className="space-y-1">{group.rows.map((line,i)=><li key={i} className="rounded-lg border bg-white p-2 dark:bg-slate-950">
  <div className="flex flex-wrap items-baseline justify-between gap-x-2"><b className="break-all">{line.invoice}</b><span className="font-semibold">{line.qty} qty · {rupiah(line.amount)}</span></div>
  <p className="break-words text-xs">{line.article} · {line.description||"—"} · ID {line.staffId}</p>{line.occurrences>1?<p className="text-xs font-semibold">Baris identik ×{line.occurrences}</p>:null}{correction&&<CutoffCorrection date={correction.date} store={correction.store} line={line} demo={correction.demo} demoExpected={[...correction.raw.rows,...correction.spw.rows].find(r=>r.invoice===line.invoice&&r.article===line.article&&r.staffId===line.staffId)}/>}</li>)}</ul>:<p className="text-xs text-slate-500">Tidak ada baris berbeda.</p>}
 {group.omitted>0&&<p className="text-xs text-amber-700">{group.omitted} kelompok tambahan tidak ditampilkan. Cek tanggal ini secara terpisah dan audit sumber secara lengkap sebelum koreksi.</p>}</section>
}
function ReconciliationReview({difference:d,onUploadSpw,demo}:{difference:CutoffDifference;onUploadSpw?:()=>void;demo:boolean}){
 const [source,setSource]=useState<"unknown"|"spw"|"copas">("unknown"),[copied,setCopied]=useState(false);
 const groups=d.lineReview;
 const rawSame=!!groups&&JSON.stringify(groups.copas)===JSON.stringify(groups.raw)&&JSON.stringify(groups.spwVsCopas)===JSON.stringify(groups.spwVsRaw);
 async function copy(){if(!groups)return;const output=[d.date+" · "+d.store,...([["SPW vs Copas",groups.spwVsCopas],["Data Copas",groups.copas],["SPW vs RAW",groups.spwVsRaw],["RAW",groups.raw]] as const).flatMap(([name,g])=>g.rows.map(r=>[name,r.invoice,r.article,r.staffId,r.qty,r.amount,"×"+r.occurrences].join(" | ")))].join("\n");try{await navigator.clipboard.writeText(output);setCopied(true)}catch{setCopied(false)}}
 return <div className="space-y-3 border-t pt-3">
  <h3 className="font-bold">Cek Qty di POS / invoice asli</h3>
  {d.deltaAmount===0&&d.spw.qty!==d.copas.qty&&<p className="text-xs font-semibold text-amber-700">Nominal cocok, Qty perlu verifikasi.</p>}
  {groups?<><ReviewLines title="SPW (tidak cocok dengan Data Copas)" group={groups.spwVsCopas}/><ReviewLines title={rawSame?"Data Copas & RAW (sama)":"Data Copas (tidak cocok dengan SPW)"} group={groups.copas} correction={{date:d.date,store:d.store,demo,raw:groups.raw,spw:groups.spwVsCopas}}/>{!rawSame&&(groups.raw.rows.length||groups.spwVsRaw.rows.length||groups.raw.omitted||groups.spwVsRaw.omitted)?<><ReviewLines title="SPW (tidak cocok dengan RAW)" group={groups.spwVsRaw}/><ReviewLines title="RAW (tidak cocok dengan SPW)" group={groups.raw}/></>:null}<button type="button" onClick={()=>void copy()} className="min-h-11 w-full rounded-lg border bg-white px-3 text-sm font-bold dark:bg-slate-950">{copied?"Rincian disalin":"Salin rincian untuk cek invoice"}</button></>:<p className="text-xs">Rincian baris belum tersedia pada hasil ini. Cek data lagi setelah dashboard diperbarui.</p>}
  <p className="text-xs font-semibold">SPW hanya memuat harga satuan, invoice dan nominal. Qty dihitung dari nominal ÷ harga satuan; diskon atau harga berbeda bisa membuat Qty perkiraan salah.</p><ol className="list-decimal space-y-1 pl-4 text-xs"><li>Salin rincian, cari nomor invoice di ETP/POS.</li><li>Samakan SAP article, jumlah unit dan nominal dengan invoice asli.</li><li>Pilih sumber yang terbukti benar. Jika Qty SPW hanya perkiraan, jangan unggah ulang file sama untuk memaksa Qty berubah.</li></ol>
  <label className="block text-xs font-semibold">Hasil verifikasi invoice asli<select aria-label="Sumber yang sesuai invoice asli" className="mt-1 min-h-11 w-full rounded-lg border bg-white px-2 text-sm dark:bg-slate-950" value={source} onChange={e=>setSource(e.target.value as typeof source)}><option value="unknown">Belum diverifikasi</option><option value="spw">SPW sesuai invoice asli</option><option value="copas">Data Copas sesuai invoice asli</option></select></label>
  <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">{source==="spw"?"Minta SPV cek baris Data Copas dan RAW yang ditampilkan dengan invoice asli. Backup dulu, koreksi hanya baris yang terbukti salah melalui Master, jangan hapus seluruh invoice. Cek data lagi setelah koreksi.":source==="copas"?"Jika invoice asli membuktikan Data Copas benar, jangan hapus atau Cut Off ulang tanggal yang sudah tersimpan. Pilih mode Tanggal untuk memproses penjualan baru. Bila ada SPW yang memang salah, ambil file yang benar; unggah ulang file yang sama tidak memperbaiki Qty perkiraan.":"Belum ada dasar untuk memilih qty yang benar. Jangan paksa Cut Off atau ubah qty sampai bukti diverifikasi."}</p>
  {source==="copas"&&onUploadSpw?<button type="button" onClick={onUploadSpw} className="min-h-11 w-full rounded-lg bg-blue-600 p-2 text-sm font-bold text-white">Buka Upload SPW</button>:null}
  {source==="spw"&&onUploadSpw?<a href="https://docs.google.com/spreadsheets/d/160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0/edit" target="_blank" rel="noopener noreferrer" className="block rounded-lg border p-3 text-center text-sm font-bold">Buka Master Data Copas (verifikasi SPV)</a>:null}
  <p className="text-xs text-slate-500">Pilihan ini hanya panduan, tidak mengubah data atau membuka izin Cut Off.</p>
 </div>
}
export function CutoffDifferences({differences,onUploadSpw,demo=false}:{differences:CutoffDifference[];onUploadSpw?:()=>void;demo?:boolean}){
 if(!differences.length)return null;
 return <section aria-label="Rincian selisih Cut Off" className="min-w-0 rounded-2xl border bg-white p-3 text-sm dark:bg-slate-950">
  <div className="flex items-baseline justify-between gap-2 pb-2"><strong className="text-sm">{differences.length} tanggal perlu dicek</strong><span className="text-xs text-slate-500">SPW − Data Copas</span></div>
  <div className="divide-y">
  {differences.map(r=>{const qty=r.spw.qty-r.copas.qty;return <details key={r.date+"-"+r.store} className="group py-2">
   <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
    <span className="min-w-0"><b className="block text-sm">{day(r.date)}</b><span className="text-xs text-slate-500">{r.store}{qty? ` · ${qty<0?"−":"+"}${Math.abs(qty)} qty` : ""}</span></span>
    <span className="flex shrink-0 items-center gap-2 text-right"><span className="font-bold text-amber-700 dark:text-amber-300">{r.deltaAmount?signed(r.deltaAmount):"Rp0 · Detail berbeda"}</span><span className="text-slate-400 group-open:rotate-90" aria-hidden>›</span></span>
   </summary>
   <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
    <dl className="grid grid-cols-2 gap-2"><div><dt className="text-xs text-slate-500">SPW</dt><dd className="font-bold break-words">{rupiah(r.spw.amount)}</dd><dd className="text-xs">{r.spw.count} baris · {r.spw.qty} qty</dd></div><div><dt className="text-xs text-slate-500">Data Copas</dt><dd className="font-bold break-words">{rupiah(r.copas.amount)}</dd><dd className="text-xs">{r.copas.count} baris · {r.copas.qty} qty</dd></div></dl>
    <p className="border-t pt-2 text-xs text-slate-600 dark:text-slate-300">Belum cocok: SPW {r.spwOnly.count} baris · Copas {r.copasOnly.count} baris · RAW {r.rawOnly.count} baris.</p>
    <p className="text-xs text-slate-500">Nilai baris SPW: {rupiah(r.spwOnly.amount)} · Copas: {rupiah(r.copasOnly.amount)}.</p>
    <ReconciliationReview difference={r} onUploadSpw={onUploadSpw} demo={demo}/>
   </div>
  </details>})}
  </div>
 </section>
}
