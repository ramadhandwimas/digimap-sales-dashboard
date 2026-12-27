"use client";
import type {CutoffDifference} from "@/lib/m238-cutoff-source";
export type CutoffVoucher={count:number;amount:number;storedCount:number;storedAmount:number};
const rupiah=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
const signed=(value:number)=>value===0?"Rp0":`${value<0?"−":"+"}${rupiah(Math.abs(value))}`;
const day=(date:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
export function CutoffVoucherNotice({voucher}:{voucher?:CutoffVoucher|null}){
 if(!voucher)return null;
 return <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
  <p className="font-bold">Voucher dikecualikan dari penjualan</p><p className="mt-1">{rupiah(voucher.amount)} · {voucher.count} baris</p>
  {voucher.storedCount>0&&<p className="mt-1 text-xs">Voucher historis di Data Copas: {rupiah(voucher.storedAmount)} ({voucher.storedCount} baris). Tidak dihitung dan tidak dihapus.</p>}
 </div>
}
export function CutoffDifferences({differences}:{differences:CutoffDifference[]}){
 if(!differences.length)return null;
 return <section aria-label="Rincian selisih Cut Off" className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/30">
  <div className="font-bold text-amber-900 dark:text-amber-200">{differences.length} tanggal / toko perlu diperiksa</div>
  <p className="text-xs text-slate-600 dark:text-slate-300">Selisih = SPW − Data Copas. Voucher tidak dihitung. Nominal yang sama belum tentu detail transaksi sama.</p>
  {differences.map(r=><article key={r.date+"-"+r.store} className="rounded-xl border bg-white p-3 dark:bg-slate-950">
   <div className="flex flex-wrap items-center justify-between gap-2"><strong>{day(r.date)} · {r.store}</strong><span className="font-black text-rose-700 dark:text-rose-300">{r.deltaAmount?signed(r.deltaAmount):"Rp0 · Detail berbeda"}</span></div>
   <dl className="mt-2 grid grid-cols-2 gap-2"><div><dt className="text-xs text-slate-500">SPW (penjualan)</dt><dd className="font-bold break-words">{rupiah(r.spw.amount)}</dd><dd className="text-xs">{r.spw.count} baris · {r.spw.qty} qty</dd></div><div><dt className="text-xs text-slate-500">Data Copas (penjualan)</dt><dd className="font-bold break-words">{rupiah(r.copas.amount)}</dd><dd className="text-xs">{r.copas.count} baris · {r.copas.qty} qty</dd></div></dl>
   <details className="mt-2 border-t pt-2"><summary className="cursor-pointer font-semibold">Rincian baris yang belum cocok</summary><p className="mt-1 text-xs">Data Copas tidak cocok di SPW: {r.copasOnly.count} baris · {rupiah(r.copasOnly.amount)} · {r.copasOnly.qty} qty</p><p className="mt-1 text-xs">SPW tidak cocok di Data Copas: {r.spwOnly.count} baris · {rupiah(r.spwOnly.amount)} · {r.spwOnly.qty} qty</p><p className="mt-1 text-xs">RAW tidak cocok di SPW: {r.rawOnly.count} baris · {rupiah(r.rawOnly.amount)}</p></details>
  </article>)}
 </section>
}
