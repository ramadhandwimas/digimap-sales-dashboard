"use client";
import {useState} from "react";
import type {IntradayController} from "./use-intraday-traffic";
import {intradayInsights,evaluateIntradayTraffic,intradayNumber,intradayTime,intradayCvr,type IntradayReportInput} from "@/lib/m238-intraday-traffic";
const intervalLabel=(row:{from:string;to:string})=>row.from.replace(":00","")+"–"+row.to.replace(":00","");
const observed=(v:string|undefined)=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("id-ID",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(v))+" WIB":null;
const rupiah=(v:number|null)=>v===null?"—":new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(v);
export default function IntradayTrafficCard({report,control}:{report:IntradayReportInput;control?:IntradayController}){
 const m=evaluateIntradayTraffic(report),insight=intradayInsights(report),[selected,setSelected]=useState("");
 const chosen=control?.options.includes(selected)?selected:"";
 const slot=control?.slotChange;
 return <details className="group min-w-0 rounded-2xl border bg-white p-3 shadow-sm dark:bg-slate-950" aria-label="Traffic dan CVR intraday">
  <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden"><div className="mb-2 flex items-center justify-between gap-2"><strong className="text-sm">Traffic &amp; CVR</strong><span className="text-xs font-semibold text-blue-600">Lihat detail <span aria-hidden className="inline-block group-open:rotate-90">›</span></span></div>
   <div className="grid grid-cols-2 gap-2"><div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900"><span className="block text-xs text-slate-500">Traffic · SF</span><strong className="block text-xl font-black">{intradayNumber(m.traffic)}</strong><small>{m.traffic===null?"Belum terverifikasi":"pengunjung"}</small></div><div className="rounded-xl bg-blue-50 p-3 dark:bg-blue-950"><span className="block text-xs text-slate-500">CVR</span><strong className="block text-xl font-black text-blue-700 dark:text-blue-300">{intradayCvr(m.cvr)}</strong><small>{m.invoices===null?"Invoice belum terverifikasi":intradayNumber(m.invoices)+" invoice SPW"}</small></div></div>
   <p className="mt-2 text-[11px] text-slate-500">SPW data s.d. {intradayTime(m.spwAsOf)} · SF data s.d. {intradayTime(m.sfAsOf)}</p>{m.reason&&<p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{m.reason}</p>}
  </summary>
  <div className="mt-3 space-y-2 border-t pt-3 text-sm">
  {control&&<div className="space-y-2 rounded-xl border p-3"><p className="font-bold">Cutoff SPW</p><p className="text-xs text-slate-500">Pilih waktu akhir yang benar-benar tercantum/dikonfirmasi pada laporan SPW, bukan jam upload.</p>
   {control.spw&&<p className="text-xs">{intradayNumber(control.spw.distinctInvoices)} invoice unik SPW · {rupiah(control.spw.amount)}</p>}
   <select aria-label="Pilih cutoff SPW" value={chosen} disabled={control.busy||!control.matching} onChange={e=>setSelected(e.target.value)} className="min-h-11 w-full rounded-lg border bg-transparent px-2"><option value="">Pilih cutoff SPW</option>{control.options.map(t=><option key={t} value={t}>{intradayTime(t)}</option>)}</select>
   <button type="button" disabled={!chosen||control.busy||!control.matching} onClick={()=>control.confirm(chosen)} className="min-h-11 w-full rounded-lg bg-blue-600 px-2 font-bold text-white disabled:opacity-40">Konfirmasi cutoff SPW</button>
   {control.snapshot?.spw.verified&&<p className="text-xs font-bold text-emerald-700">Cutoff SPW terkonfirmasi: {intradayTime(control.snapshot.spw.asOf)}</p>}
   {control.warning&&<p role="status" className="text-xs text-amber-700">{control.warning}</p>}<button type="button" disabled={control.busy} onClick={()=>void control.refresh()} className="min-h-10 w-full rounded-lg border text-xs font-bold">Perbarui sumber traffic</button>
  </div>}
  {report.intradayTraffic?.sf.verified&&observed(report.intradayTraffic.sf.sourceAsOf)&&<p className="text-xs text-slate-500">SF source as-of: {observed(report.intradayTraffic.sf.sourceAsOf)}{observed(report.intradayTraffic.sf.capturedAt)?` · Dibaca ${observed(report.intradayTraffic.sf.capturedAt)}`:""}</p>}
  <p className="font-bold">Traffic per 2 jam</p>{m.intervals.length?<><div className="space-y-2">{m.intervals.map(row=><div key={row.from} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2"><span>{intervalLabel(row)}</span><div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-blue-500" style={{width:`${m.traffic?row.traffic/m.traffic*100:0}%`}}/></div><b>{intradayNumber(row.traffic)}</b></div>)}</div><div className="flex justify-between border-t pt-2"><span>Traffic kumulatif</span><b>{intradayNumber(m.traffic)}</b></div>{m.peak.length>0&&<p className="rounded-xl bg-blue-50 p-2 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">Peak hour: {m.peak.map(intervalLabel).join(", ")} · {intradayNumber(m.peak[0].traffic)} pengunjung</p>}</>:<p className="text-xs text-slate-500">{m.intervalReason}</p>}
  <div className="space-y-2 border-t pt-3"><p className="font-bold">Analisa traffic &amp; sales</p><div className="grid grid-cols-2 gap-2">
   {[[ "Sales / Pengunjung",rupiah(insight.salesPerVisitor)],["Gap target",rupiah(insight.gap)],["Kebutuhan per 2 jam",rupiah(insight.requiredPer2h)],["Sisa slot sampai 22.00",intradayNumber(insight.remaining)],["Traffic LY",intradayNumber(insight.trafficLY)],["Traffic growth vs LY",intradayCvr(insight.trafficGrowth)]].map(([label,value])=><div key={label} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900"><span className="block text-xs text-slate-500">{label}</span><b>{value}</b></div>)}
  </div>{slot?<div className="rounded-xl border p-2 text-xs"><b>Perubahan {intervalLabel(slot)} (dua snapshot terkonfirmasi)</b><p>Sales {rupiah(slot.amount)} · {intradayNumber(slot.invoices)} invoice · {intradayNumber(slot.traffic)} pengunjung</p><p>Sales / pengunjung {rupiah(slot.salesPerVisitor)}</p></div>:<p className="text-xs text-slate-500">Perubahan sales &amp; invoice per 2 jam: belum tersedia tanpa dua cutoff SPW yang cocok.</p>}</div>
  </div>
 </details>
}
