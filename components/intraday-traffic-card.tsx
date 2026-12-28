"use client";
import {useRef,useState} from "react";
import type {IntradayController} from "./use-intraday-traffic";
import {intradayInsights,evaluateIntradayTraffic,intradayNumber,intradayTime,intradayCvr,type IntradayReportInput} from "@/lib/m238-intraday-traffic";
const intervalLabel=(row:{from:string;to:string})=>row.from.replace(":00","")+"–"+row.to.replace(":00","");
const observed=(v:string|undefined)=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("id-ID",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(v))+" WIB":null;
const rupiah=(v:number|null)=>v===null?"—":new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(v);
export default function IntradayTrafficCard({report,control,demoSlotChange}:{report:IntradayReportInput;control?:IntradayController;demoSlotChange?:NonNullable<IntradayController['slotChange']>}){
 const m=evaluateIntradayTraffic(report),insight=intradayInsights(report),[selected,setSelected]=useState("");
 const provisional=m.provisionalCvr!==null;
 const [refreshNotice,setRefreshNotice]=useState(""),lastManualRefresh=useRef(0);
 const manualRefresh=async()=>{
  if(!control||control.busy)return;
  if(Date.now()-lastManualRefresh.current<5*60*1000){setRefreshNotice("Tunggu 5 menit sebelum memeriksa kembali.");return}
  lastManualRefresh.current=Date.now();setRefreshNotice("");
  const outcome=await control.refresh();
  if(outcome==="updated")setRefreshNotice("Snapshot SF terbaru berhasil dimuat.");
  else if(outcome==="unchanged")setRefreshNotice("Data SF belum berubah. Menunggu update dari SF / BRON.");
  else if(outcome==="unavailable")setRefreshNotice("SF belum bisa diperiksa. Data terakhir tetap dipertahankan.");
 };

 const chosen=control?.options.includes(selected)?selected:"";
 const slot=control?.slotChange??(report.demo===true&&report.intradayTraffic?.mode==='preview'?demoSlotChange:null);
 return <section className="min-w-0 rounded-2xl border bg-white p-3 shadow-sm dark:bg-slate-950" aria-label="Traffic dan CVR intraday">
  <div className="mb-2 flex items-center justify-between gap-2">
   <strong className="text-sm">Traffic &amp; CVR</strong>
   {control&&<button type="button" aria-label="Periksa ulang snapshot StoreForce Daily" title="Periksa ulang data SF terakhir" aria-busy={control.busy} disabled={control.busy} onClick={()=>void manualRefresh()} className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm transition active:scale-95 disabled:opacity-90 dark:border-slate-700 dark:bg-slate-900">
    {/* The StoreForce symbol alone spins; the button background stays still. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/storeforce-refresh-mark.png" alt="" aria-hidden="true" width={42} height={48} className={`h-12 w-10 object-contain ${control.busy?"motion-safe:animate-spin":""}`}/>
   </button>}
  </div>
  {control&&(control.busy||refreshNotice)&&<p role="status" aria-live="polite" className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">{control.busy?"Memeriksa data SF terakhir…":refreshNotice}</p>}
  <details className="group" aria-label="Rincian traffic dan CVR">
  <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
   <div className="grid grid-cols-2 gap-2"><div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900"><span className="block text-xs text-slate-500">{m.trafficSource==="daily"?"Traffic · SF Daily":m.trafficSource==="intervals"&&!report.demo?"Traffic · subtotal interval":"Traffic · SF"}</span><strong className="block text-xl font-black">{intradayNumber(m.traffic)}</strong><small>{m.traffic===null?"Belum terverifikasi":"pengunjung"}</small></div><div className="rounded-xl bg-blue-50 p-3 dark:bg-blue-950"><span className="block text-xs text-slate-500">{provisional?"CVR sementara":"CVR"}</span><strong className="block text-xl font-black text-blue-700 dark:text-blue-300">{intradayCvr(m.cvr??m.provisionalCvr)}</strong><small>{m.invoices===null?"Invoice SPW belum tersedia":intradayNumber(m.invoices)+" invoice SPW"}</small></div></div>
   <p className="mt-2 text-[11px] text-slate-500">SPW {m.spwAsOf?"data s.d. "+intradayTime(m.spwAsOf):"data terakhir (jam belum tersedia)"} · {m.trafficSource==="daily"?"SF Daily: "+m.dailyPeriod:"SF data s.d. "+intradayTime(m.sfAsOf)}</p>{m.dailyCapturedAt&&<p className="mt-1 text-[11px] text-slate-500">{m.dailyProvenance==="user screenshot"?"Screenshot SF":"Data menu Daily"} · Dibaca {observed(m.dailyCapturedAt)}</p>}{m.reason&&<p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{provisional?"CVR sementara dari data SPW dan SF terakhir. Periode belum terkonfirmasi sama; otomatis berubah saat data diperbarui.":m.reason}</p>}
   <span className="mt-2 block text-right text-xs font-semibold text-blue-600">Lihat detail <span aria-hidden className="inline-block group-open:rotate-90">›</span></span>
  </summary>
  <div className="mt-3 space-y-2 border-t pt-3 text-sm">
  {control&&<div className="space-y-2 rounded-xl border p-3"><p className="font-bold">Verifikasi cutoff SPW (opsional)</p><p className="text-xs text-slate-500">CVR sementara otomatis mengikuti invoice SPW dan traffic SF terakhir. Konfirmasi periode hanya jika ingin CVR terverifikasi atau perbandingan per 2 jam; jangan gunakan jam upload atau jumlah transaksi SF.</p>
   {control.spw&&<p className="text-xs">{intradayNumber(control.spw.distinctInvoices)} invoice unik SPW · {rupiah(control.spw.amount)}</p>}
   <select aria-label="Pilih cutoff SPW" value={chosen} disabled={control.busy||!control.matching} onChange={e=>setSelected(e.target.value)} className="min-h-11 w-full rounded-lg border bg-transparent px-2"><option value="">Pilih cutoff SPW</option>{control.options.map(t=><option key={t} value={t}>{intradayTime(t)}</option>)}</select>
   <button type="button" disabled={!chosen||control.busy||!control.matching} onClick={()=>control.confirm(chosen)} className="min-h-11 w-full rounded-lg bg-blue-600 px-2 font-bold text-white disabled:opacity-40">Konfirmasi cutoff SPW</button>
   {control.snapshot?.spw.verified&&<p className="text-xs font-bold text-emerald-700">Cutoff SPW terkonfirmasi: {intradayTime(control.snapshot.spw.asOf)}</p>}
   {control.warning&&<p role="status" className="text-xs text-amber-700">{control.warning}</p>}
  </div>}
  {report.intradayTraffic?.sf.verified&&observed(report.intradayTraffic.sf.sourceAsOf)&&<p className="text-xs text-slate-500">SF source as-of: {observed(report.intradayTraffic.sf.sourceAsOf)}{observed(report.intradayTraffic.sf.capturedAt)?` · Dibaca ${observed(report.intradayTraffic.sf.capturedAt)}`:""}</p>}
  <p className="font-bold">Traffic per 2 jam</p>{m.intervals.length?<><div className="space-y-2">{m.intervals.map(row=><div key={row.from} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2"><span>{intervalLabel(row)}</span><div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-blue-500" style={{width:`${m.intervalTraffic?row.traffic/m.intervalTraffic*100:0}%`}}/></div><b>{intradayNumber(row.traffic)}</b></div>)}</div><div className="flex justify-between border-t pt-2"><span>Subtotal interval</span><b>{intradayNumber(m.intervalTraffic)}</b></div>{m.peak.length>0&&<p className="rounded-xl bg-blue-50 p-2 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{m.peakPartial?"Peak sementara":"Peak hour"}: {m.peak.map(intervalLabel).join(", ")} · {intradayNumber(m.peak[0].traffic)} pengunjung</p>}{m.peakPartial&&<p className="text-xs text-amber-700">{m.intervalReason}</p>}</>:<p className="text-xs text-slate-500">{m.intervalReason}</p>}
  <div className="space-y-2 border-t pt-3"><p className="font-bold">Analisa traffic &amp; sales</p><div className="grid grid-cols-2 gap-2">
   {[[ "Sales / Pengunjung",rupiah(insight.salesPerVisitor)],["Gap target",rupiah(insight.gap)],["Kebutuhan per 2 jam",rupiah(insight.requiredPer2h)],["Sisa slot sampai 22.00",intradayNumber(insight.remaining)],["Traffic LY",intradayNumber(insight.trafficLY)],["Traffic growth vs LY",intradayCvr(insight.trafficGrowth)]].map(([label,value])=><div key={label} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900"><span className="block text-xs text-slate-500">{label}</span><b>{value}</b></div>)}
  </div>{slot?<div className="rounded-xl border p-2 text-xs"><b>{report.demo?'Contoh perubahan':'Perubahan'} {intervalLabel(slot)} (dua snapshot terkonfirmasi)</b><p>Sales {rupiah(slot.amount)} · {intradayNumber(slot.invoices)} invoice · {intradayNumber(slot.traffic)} pengunjung</p><p>Sales / pengunjung {rupiah(slot.salesPerVisitor)}</p></div>:<p className="text-xs text-slate-500">Perubahan sales &amp; invoice per 2 jam: belum tersedia tanpa dua cutoff SPW yang cocok.</p>}</div>
  </div>
  </details>
 </section>
}
