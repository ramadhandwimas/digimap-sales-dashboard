"use client";

import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {ArrowUpRight,CalendarDays,ClipboardCheck,FileSpreadsheet,Target} from "lucide-react";
import {CartesianGrid,Line,LineChart,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import type {MonitorSnapshot} from "@/lib/lob-champion-monitor";
import {MONITOR_ROSTERS,monitorRowStatus,type MonitorRoster} from "@/lib/lob-monitor-roster";

const money=(v:number)=>"Rp"+v.toLocaleString("id-ID",{maximumFractionDigits:0});
const percent=(v:number)=>v.toLocaleString("id-ID",{maximumFractionDigits:1})+"%";
const dateFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"});
const dayLabel=new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"});
const hourFmt=new Intl.DateTimeFormat("en-GB",{hour:"numeric",hourCycle:"h23",timeZone:"Asia/Jakarta"});
const clockFmt=new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"});
const box="min-w-0 rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151a21]";
const muted="text-slate-500 dark:text-slate-400";
const badgeTones={
 done:"bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
 pending:"bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
 missing:"bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
 off:"bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
};
type Upload={spw:{timestamp:string;rows:number}|null};
type Sales={summary:{amount:number;device:number;accessories:number;vas:number;achievement:number;gap:number};target:{amount:number;device:number;accessories:number;vas:number};daily:{date:string;amount:number}[]};
async function read<T>(url:string,signal:AbortSignal):Promise<T|null>{
 try{const response=await fetch(url,{cache:"no-store",signal});if(!response.ok)return null;const value=await response.json();return value&&!value.error?value:null}catch{return null}
}
function QuickLink({href,children}:{href:string;children:React.ReactNode}){
 return <Link href={href} className="inline-flex items-center gap-1 rounded-md text-[12px] font-semibold text-blue-700 hover:underline focus-visible:outline-2 dark:text-blue-300">{children}<ArrowUpRight aria-hidden className="size-3"/></Link>;
}
export function DesktopClosingPanel({data,period,revision}:{data:Sales|null;period:string;revision:number}){
 const [now,setNow]=useState(()=>new Date());
 const today=dateFmt.format(now);
 const [upload,setUpload]=useState<Upload|null|undefined>();
 const [monitor,setMonitor]=useState<MonitorSnapshot|null|undefined>();
 const [roster,setRoster]=useState<MonitorRoster|null>();
 useEffect(()=>{const timer=window.setInterval(()=>setNow(new Date()),30000);return()=>window.clearInterval(timer)},[]);
 useEffect(()=>{
  const c=new AbortController();
  const update=<T,>(url:string,set:(value:T|null)=>void)=>void read<T>(url,c.signal).then(value=>{if(!c.signal.aborted)set(value)});
  setUpload(undefined);setMonitor(undefined);setRoster(undefined);
  update<Upload>("/api/upload-status",setUpload);
  update<MonitorSnapshot>("/api/lob-champion-monitor",setMonitor);
  update<MonitorRoster>("/api/lob-champion-roster?date="+today,setRoster);
  return()=>c.abort();
 },[revision,today]);
 const verified=!!monitor&&typeof monitor.firstDate==="string"&&today>=monitor.firstDate&&!!monitor.days;
 const received=verified?(monitor.days[today]??[]):[];
 const beforeClosing=Number(hourFmt.format(now))<22;
 const uploadTime=upload?.spw?.timestamp;
 const uploadDate=uploadTime&&/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(uploadTime)?new Date(uploadTime):null;
 const displayUpload=uploadDate&&Number.isFinite(+uploadDate)?dayLabel.format(uploadDate)+" · "+clockFmt.format(uploadDate)+" WIB":uploadTime??null;
 const copasToday=period===today.slice(0,7)&&!!data?.daily.some(row=>row.date===today);
 return <aside className={box+" overflow-hidden"} aria-labelledby="m238-home-closing">
  <div className="border-b border-slate-100 px-4 py-3.5 dark:border-slate-700">
   <h2 id="m238-home-closing" className="text-base font-extrabold">Perlu dicek</h2>
   <p className={muted+" mt-1 flex items-center gap-1.5 text-xs"}><CalendarDays aria-hidden className="size-3.5"/>{dayLabel.format(now)} · Operasional hari ini</p>
  </div>
  <div className="divide-y divide-slate-100 px-4 dark:divide-slate-700">
   <div className="space-y-1 py-3"><div className="flex items-center gap-1.5 text-sm font-bold"><FileSpreadsheet aria-hidden className="size-4 text-blue-600 dark:text-blue-300"/>Upload SPW terakhir</div>
   <p className={muted+" text-xs"}>{upload===undefined?"Memuat…":displayUpload??(upload?"Belum ada log upload":"Status tidak terbaca")}</p><QuickLink href="/data-tools#upload-spw">Buka Upload SPW</QuickLink></div>
   <div className="space-y-1 py-3"><div className="flex items-center gap-1.5 text-sm font-bold"><ClipboardCheck aria-hidden className="size-4 text-blue-600 dark:text-blue-300"/>Cut Off Data</div>
   <p className={muted+" text-xs"}>{copasToday?"Data Copas hari ini ada. Cek apakah semua transaksi sudah masuk.":"Cek transaksi sebelum simpan closing."}</p><QuickLink href="/data-tools#cut-off">Cek Cut Off</QuickLink></div>
   <div className="py-3">
    <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold">Laporan LOB</h3><span className={muted+" text-xs tabular-nums"}>{verified?received.length+"/4 masuk":"—"}</span></div>
    <ul className="my-2.5 space-y-2.5">{MONITOR_ROSTERS.map(({label,name})=>{
     const shift=roster?.date===today?roster.shifts[label]??"unknown":"unknown";
     const status=verified?monitorRowStatus(received.includes(label),beforeClosing,shift):{
      text:shift==="off"?"OFF":monitor===undefined?"Memuat…":"Belum terverifikasi",state:"off" as const,detail:shift==="off"?"Report toko belum terverifikasi":null};
     return <li key={label} className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1 text-xs">
      <div className="min-w-0"><span className={muted+" block text-[11px]"}>{label}</span><strong className="font-bold">{name}</strong>{status.detail&&<small className={muted+" block"}>{status.detail}</small>}</div>
      <span className={"max-w-full rounded px-1.5 py-1 text-[10px] font-semibold "+badgeTones[status.state]}>{status.text}</span>
     </li>;
    })}</ul>
    <QuickLink href="/lob-champion">Buka monitoring LOB</QuickLink>
   </div>
  </div>
 </aside>;
}

export function DesktopSalesMetrics({data}:{data:Sales}){
 const {summary:s,target:t}=data;
 const metrics=[
  {label:"Sales",value:money(s.amount),detail:"Tercatat di Data Copas"},
  {label:"Target",value:t.amount>0?money(t.amount):"—",detail:"Target bulan terpilih"},
  {label:"Achievement",value:t.amount>0?percent(s.achievement):"—",detail:"Sales ÷ target"},
  {label:"Gap",value:t.amount>0?money(s.gap):"—",detail:"Sisa ke target"},
 ];
 return <section aria-label="Ringkasan penjualan" className="grid grid-cols-4 gap-3">
   {metrics.map((m,i)=><div key={m.label} className={box+" px-3.5 py-3.5 xl:px-4"}>
    <p className={muted+" text-xs font-semibold"}>{m.label}</p>
    <p title={m.value} className={"mt-1 whitespace-nowrap text-[clamp(0.93rem,1.58vw,1.64rem)] font-extrabold leading-tight tracking-tight tabular-nums "+(i===0?"text-blue-700 dark:text-blue-300":"")}>{m.value}</p>
    <p className={muted+" mt-1.5 text-[11px]"}>{m.detail}</p>
   </div>)}
  </section>;
}

export function DesktopSalesOverview({data}:{data:Sales}){
 const {summary:s,target:t}=data;
 const trend=useMemo(()=>{let total=0;return [...data.daily].sort((a,b)=>a.date.localeCompare(b.date)).map(r=>({date:r.date,sales:total+=r.amount}))},[data.daily]);
 const rows=[{label:"Device",actual:s.device,target:t.device},{label:"ACC",actual:s.accessories,target:t.accessories},{label:"VAS",actual:s.vas,target:t.vas}];
 return <>
  <section className={box+" p-4"} aria-labelledby="m238-home-trend">
   <div className="flex flex-wrap items-start justify-between gap-2">
    <div><h2 id="m238-home-trend" className="font-extrabold">Sales vs Target</h2><p className={muted+" mt-0.5 text-xs"}>Sales kumulatif per hari, dibanding target bulan penuh.</p></div>
    {t.amount>0&&<span className="flex items-center gap-1.5 rounded bg-slate-100 px-2 py-1 text-[11px] font-semibold dark:bg-slate-800"><Target aria-hidden className="size-3"/>Target {money(t.amount)}</span>}
   </div>
   <div className="mt-3 h-[175px] text-blue-600 dark:text-blue-300">
    {trend.length>0?<ResponsiveContainer width="100%" height="100%">
     <LineChart data={trend} margin={{top:10,right:12,bottom:0,left:0}}>
      <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12}/>
      <XAxis dataKey="date" tickFormatter={v=>String(v).slice(8)} tick={{fontSize:11}} minTickGap={20}/>
      <YAxis width={49} tickFormatter={v=>Math.abs(v)>=1e9?(v/1e9).toLocaleString("id-ID")+" M":Math.round(v/1e6)+" jt"} tick={{fontSize:11}}/>
      <Tooltip labelFormatter={v=>dayLabel.format(new Date(String(v)+"T00:00:00Z"))} formatter={v=>[money(Number(v)),"Sales kumulatif"]} contentStyle={{background:"var(--block-surface, white)",borderColor:"var(--block-border, #e2e8f0)",color:"var(--block-text, #0f172a)"}}/>
      {t.amount>0&&<ReferenceLine y={t.amount} ifOverflow="extendDomain" stroke="#64748b" strokeDasharray="5 5"/>}
      <Line type="linear" dataKey="sales" stroke="currentColor" strokeWidth={2.5} dot={trend.length===1} isAnimationActive={false}/>
     </LineChart>
    </ResponsiveContainer>:<p className={muted+" grid h-full place-items-center text-sm"}>Belum ada penjualan tercatat untuk periode ini.</p>}
   </div>
  </section>
  <section className={box+" px-4 py-3.5"}>
   <h2 className="font-extrabold">Penjualan per kategori</h2>
   <table className="mt-2 w-full text-xs tabular-nums">
    <thead className={muted+" text-left"}><tr><th scope="col" className="py-1.5">Kategori</th><th scope="col" className="text-right">Sales</th><th scope="col" className="text-right">Target</th><th scope="col" className="text-right">Ach.</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.label} className="border-t border-slate-100 dark:border-slate-700"><th scope="row" className="py-2 text-left font-semibold">{r.label}</th><td className="whitespace-nowrap text-right font-bold">{money(r.actual)}</td><td className="whitespace-nowrap text-right">{r.target>0?money(r.target):"—"}</td><td className="text-right">{r.target>0?percent(r.actual/r.target*100):"—"}</td></tr>)}</tbody>
   </table>
  </section>
 </>;
}
