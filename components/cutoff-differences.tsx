"use client";
import type {CutoffDifference} from "@/lib/m238-cutoff-source";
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
export function CutoffDifferences({differences}:{differences:CutoffDifference[]}){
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
   </div>
  </details>})}
  </div>
 </section>
}
