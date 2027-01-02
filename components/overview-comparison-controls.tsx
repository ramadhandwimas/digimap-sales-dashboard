"use client";
import {useState} from "react";
import {comparisonModeLabel,comparisonRangeLabel,type ComparisonFilter,type ComparisonMetadata,type ComparisonMetric} from "@/lib/m238-overview-comparison";
const num=new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}),money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
export function compactComparisonMoney(v:number){const a=Math.abs(v),unit=a>=1e9?[1e9," M"]:a>=1e6?[1e6," jt"]:null;return unit?"Rp"+new Intl.NumberFormat("id-ID",{maximumFractionDigits:2}).format(v/Number(unit[0]))+unit[1]:money.format(v)}
const monthName=(m:number)=>new Intl.DateTimeFormat("id-ID",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(2000,m-1,1)));
const jakartaYear=()=>Number(new Intl.DateTimeFormat("sv-SE",{year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date()));
const field="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-white/15 dark:bg-[#2c2c2e] dark:text-white";
export function ComparisonControls({value,onChange}:{value:ComparisonFilter;onChange:(x:ComparisonFilter)=>void}){
 const year=jakartaYear(),max=Math.max(year,value.current);const years=Array.from({length:max-2026+1},(_,i)=>max-i),previous=Array.from({length:value.current-2025},(_,i)=>value.current-1-i);
 return <section className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#1c1c1e]">
  <div className="grid grid-cols-2 gap-3">
   <label className="min-w-0 text-xs text-slate-500">Tahun utama<select aria-label="Tahun utama compare" className={field} value={value.current} onChange={e=>{const current=Number(e.target.value);onChange({...value,current,previous:current-1,mode:value.mode==="full-year"&&current>=year?"ytd":value.mode})}}>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label>
   <label className="min-w-0 text-xs text-slate-500">Tahun pembanding<select aria-label="Tahun pembanding" className={field} value={value.previous} onChange={e=>onChange({...value,previous:Number(e.target.value)})}>{previous.map(y=><option key={y} value={y}>{y}</option>)}</select></label>
  </div>
  <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" aria-label="Mode compare">{(["ytd","month","full-year"] as const).map(mode=><button type="button" key={mode} disabled={mode==="full-year"&&value.current>=year} aria-pressed={value.mode===mode} className={"rounded-lg px-1 py-2 text-xs font-bold disabled:opacity-40 "+(value.mode===mode?"bg-blue-600 text-white":"text-slate-600 dark:text-slate-300")} onClick={()=>onChange({...value,mode})}>{comparisonModeLabel(mode)}</button>)}</div>
  {value.mode!=="full-year"?<label className="mt-3 block text-xs text-slate-500">{value.mode==="ytd"?"Sampai bulan":"Bulan"}<select className={field} aria-label="Bulan compare" value={value.month} onChange={e=>onChange({...value,month:Number(e.target.value)})}>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{monthName(i+1)}</option>)}</select></label>:null}
  {value.current>=year?<p className="mt-2 text-[11px] text-slate-500">Full Year tersedia untuk tahun yang sudah selesai.</p>:null}
 </section>
}
export function ComparisonPeriodNote({data}:{data?:ComparisonMetadata}){
 if(!data)return null;
 return <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300"><b className="block text-sm">{comparisonModeLabel(data.mode)} · Cut-off terakhir</b><span className="block">{comparisonRangeLabel(data.current)}</span><span className="block">vs {comparisonRangeLabel(data.previous)}{!data.previous.available&&data.previous.to?" (data belum lengkap)":""}</span>{!data.ready?<span className="mt-1 block font-semibold">Perbandingan belum tersedia untuk periode ini.</span>:data.mode==="full-year"&&!data.complete?<span className="mt-1 block font-semibold">Tahun belum lengkap; hanya cut-off tersedia yang dihitung.</span>:null}</div>
}
function formatValue(v:number|null,format:ComparisonMetric["format"],compact:boolean){if(v===null)return "—";return format==="money"?(compact?compactComparisonMoney(v):money.format(v)):num.format(v)+(format==="percent"?"%":"")}
export function ComparisonGrowth({metric}:{metric:ComparisonMetric}){return <span className={"text-[11px] font-bold "+(metric.growth===null?"text-slate-400":metric.growth>=0?"text-emerald-600":"text-rose-500")}>{metric.growth===null?"—":(metric.growth>=0?"+":"")+num.format(metric.growth)+(metric.format==="percent"?" pp":"%")}</span>}
export function ComparisonMetrics({data,years,exclude=[]}:{data?:ComparisonMetadata;years?:{previous:number;current:number};exclude?:string[]}){
 const[showFull,setShowFull]=useState(false);if(!data||!years)return null;
 const metrics=data.metrics.filter(m=>!exclude.includes(m.label));
 return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#1c1c1e]">
  <div className="flex items-center justify-between gap-2 px-3 py-3"><h3 className="text-sm font-bold">Perbandingan KPI</h3><button type="button" className="rounded-lg px-2 py-1 text-xs font-bold text-blue-600 dark:text-blue-400" onClick={()=>setShowFull(v=>!v)} aria-pressed={showFull}>{showFull?"Ringkas nominal":"Nominal lengkap"}</button></div>
  <div className="grid grid-cols-[1.15fr_1fr_1fr_.65fr] gap-2 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-500 dark:bg-white/5"><span>KPI</span><span className="text-right">{years.current}</span><span className="text-right">{years.previous}</span><span className="text-right">Growth</span></div>
  {metrics.map(metric=><div key={metric.label} className="border-t border-slate-100 px-3 py-2.5 dark:border-white/10"><div className="grid grid-cols-[1.15fr_1fr_1fr_.65fr] items-center gap-2 text-xs"><b className="min-w-0">{metric.label}</b><span className="min-w-0 text-right font-semibold tabular-nums" title={formatValue(metric.current,metric.format,false)}>{formatValue(metric.current,metric.format,true)}</span><span className="min-w-0 text-right tabular-nums" title={formatValue(metric.previous,metric.format,false)}>{formatValue(metric.previous,metric.format,true)}</span><span className="text-right"><ComparisonGrowth metric={metric}/></span></div>{showFull&&metric.format==="money"?<div className="mt-1 flex flex-wrap justify-between gap-1 text-[11px] text-slate-500"><span>{years.current}: {formatValue(metric.current,"money",false)}</span><span>{years.previous}: {formatValue(metric.previous,"money",false)}</span></div>:null}{metric.coverage&&(metric.current===null||metric.previous===null)?<p className="mt-1 text-[10px] text-slate-500">{metric.coverage}</p>:null}</div>)}
 </section>
}
