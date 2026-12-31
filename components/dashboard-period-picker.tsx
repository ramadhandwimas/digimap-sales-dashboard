"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import Sheet from "./mobile-dashboard-sheet";
import {appleFiscalWeek,normalizeWeekLabel,type WeekPeriod} from "../lib/m238-week-periods";
import {fiscalYearFor,fiscalYearsWeeks,periodLabel,validDateRange,type DashboardDateRange,type DashboardPeriodMode} from "../lib/m238-dashboard-period";
import {overviewPeriodYears} from "../lib/m238-overview-period";

type Props={
 mode:DashboardPeriodMode;period:string;range:DashboardDateRange|null;today:string;
 recordedWeeks:WeekPeriod[];weekState:"idle"|"loading"|"ready"|"error";
 loadWeeks:(force?:boolean)=>Promise<void>;onClose:()=>void;
 onApply:(mode:DashboardPeriodMode,month:string,range:DashboardDateRange|null,label?:string)=>void
};
const formatMonth=(p:string)=>new Intl.DateTimeFormat("id-ID",{month:"short",timeZone:"UTC"}).format(new Date(p+"-01T00:00:00Z"));
const formatDay=(d:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(d+"T00:00:00Z"));
const modes=[["daily","Daily"],["week","Week"],["month","Month"],["range","Range"]] as const;
const weekQuarter=(w:WeekPeriod)=>Number(w.label.slice(-1));
const startDate="2025-01-01";
export default function DashboardPeriodPicker({mode,period,range,today,recordedWeeks,weekState,loadWeeks,onClose,onApply}:Props){
 const initialWeek=appleFiscalWeek(mode==="week"&&range?range.from:today);
 const [draftMode,setMode]=useState<DashboardPeriodMode>(mode);
 const [draftMonth,setMonth]=useState(period);
 const [weekYear,setWeekYear]=useState(fiscalYearFor(initialWeek.from));
 const [quarter,setQuarter]=useState(weekQuarter(initialWeek));
 const [weekStart,setWeekStart]=useState(initialWeek.from);
 const [daily,setDaily]=useState(mode==="daily"&&range?range.from:today);
 const [from,setFrom]=useState(mode==="range"&&range?range.from:today.slice(0,7)+"-01");
 const [to,setTo]=useState(mode==="range"&&range?range.to:today);
 const attempted=useRef(false);
 useEffect(()=>{if(draftMode==="week"&&weekState==="idle"&&!attempted.current){attempted.current=true;void loadWeeks()}},[draftMode,weekState,loadWeeks]);
 const years=useMemo(()=>overviewPeriodYears(today),[today]);
 const fiscalYears=useMemo(()=>[...new Set([...years,fiscalYearFor(today),weekYear])].sort((a,b)=>b-a),[years,today,weekYear]);
 const weeks=useMemo(()=>fiscalYearsWeeks(weekYear,recordedWeeks).filter(w=>w.from>=startDate),[weekYear,recordedWeeks]);
 const visibleWeeks=weeks.filter(w=>weekQuarter(w)===quarter);
 const selectedWeek=visibleWeeks.find(w=>w.from===weekStart);
 const dateRangeValid=validDateRange(from,to)&&to<=today;
 const dailyValid=validDateRange(daily,daily)&&daily<=today;
 const canApply=draftMode==="week"?!!selectedWeek:draftMode==="month"?/^20\d{2}-(0[1-9]|1[0-2])$/.test(draftMonth):draftMode==="daily"?dailyValid:dateRangeValid;
 function resetCurrent(){
  if(draftMode==="daily")setDaily(today);
  else if(draftMode==="range"){setFrom(today.slice(0,7)+"-01");setTo(today)}
  else if(draftMode==="month")setMonth(today.slice(0,7));
  else{const w=appleFiscalWeek(today);setWeekYear(fiscalYearFor(w.from));setQuarter(weekQuarter(w));setWeekStart(w.from)}
 }
 function changeYear(y:number){
  if(draftMode==="month"){setMonth(y+"-"+draftMonth.slice(5));return}
  setWeekYear(y);setWeekStart("");
  const candidates=fiscalYearsWeeks(y,recordedWeeks).filter(w=>w.from>=startDate);
  if(!candidates.some(w=>weekQuarter(w)===quarter)&&candidates.length)setQuarter(weekQuarter(candidates[0]));
 }
 function apply(){
  if(!canApply)return;
  if(draftMode==="week"&&selectedWeek){onApply("week",selectedWeek.from.slice(0,7),{from:selectedWeek.from,to:selectedWeek.to},selectedWeek.label);return}
  if(draftMode==="month"){onApply("month",draftMonth,null);return}
  const r=draftMode==="daily"?{from:daily,to:daily}:{from,to};
  onApply(draftMode,r.from.slice(0,7),r,periodLabel(draftMode,r.from.slice(0,7),r,""));
 }
 const yearMode=draftMode==="week"||draftMode==="month";
 const footer=<button type="button" className="m238m-primary m238m-period-apply-button" disabled={!canApply} onClick={apply}>Terapkan</button>;
 return <Sheet open onClose={onClose} title="Pilih Periode" variant="period" footer={footer}>
  <div className="m238m-period-filter">
   <div className="m238m-segment m238m-period-mode" role="group" aria-label="Jenis periode">{modes.map(([id,label])=><button type="button" key={id} className={draftMode===id?"active":""} aria-pressed={draftMode===id} onClick={()=>setMode(id)}>{label}</button>)}</div>
   <div className={"m238m-period-toolbar"+(yearMode?" with-year":"")}>
    {yearMode?<label className="m238m-period-select"><span>{draftMode==="week"?"Fiscal Year":"Tahun"}</span><select value={draftMode==="week"?weekYear:Number(draftMonth.slice(0,4))} onChange={e=>changeYear(Number(e.target.value))}>{(draftMode==="week"?fiscalYears:years).map(y=><option key={y} value={y}>{y}</option>)}</select></label>:null}
    <button type="button" className="m238m-period-current" onClick={resetCurrent}>{draftMode==="daily"?"Hari ini":draftMode==="week"?"Week berjalan":draftMode==="range"?"Bulan berjalan":"Bulan ini"}</button>
   </div>
   {draftMode==="month"?<div className="m238m-period-grid" role="group" aria-label="Pilih bulan">{Array.from({length:12},(_,i)=>draftMonth.slice(0,4)+"-"+String(i+1).padStart(2,"0")).map(p=><button type="button" key={p} aria-pressed={draftMonth===p} className={draftMonth===p?"selected":""} onClick={()=>setMonth(p)}>{formatMonth(p)}</button>)}</div>:draftMode==="week"?<>
    <div className="m238m-segment m238m-period-quarter" role="group" aria-label="Quarter">{[1,2,3,4].map(q=><button type="button" key={q} aria-pressed={quarter===q} className={quarter===q?"active":""} disabled={!weeks.some(w=>weekQuarter(w)===q)} onClick={()=>{setQuarter(q);setWeekStart("")}}>Q{q}</button>)}</div>
    <div className="m238m-period-grid weeks" role="group" aria-label="Pilih week">{visibleWeeks.map(w=><button type="button" key={w.from} aria-pressed={weekStart===w.from} className={weekStart===w.from?"selected":""} onClick={()=>setWeekStart(w.from)}><strong>{normalizeWeekLabel(w.label)||w.label}</strong><small>{formatDay(w.from)} – {formatDay(w.to)}</small></button>)}</div>
    {!visibleWeeks.length?<p className="m238m-period-hint">Belum ada tanggal yang bisa dipilih di quarter ini.</p>:null}
    {weekState==="error"?<p className="m238m-period-hint">Menggunakan kalender fiskal. <button type="button" onClick={()=>void loadWeeks(true)}>Muat ulang data</button></p>:null}
   </>:<div className="m238m-period-dates">
    {draftMode==="daily"?<label><span>Tanggal</span><input type="date" min={startDate} max={today} value={daily} onChange={e=>setDaily(e.target.value)}/></label>:<>
     <label><span>Dari tanggal</span><input type="date" min={startDate} max={today} value={from} onChange={e=>setFrom(e.target.value)}/></label>
     <label><span>Sampai tanggal</span><input type="date" min={from||startDate} max={today} value={to} onChange={e=>setTo(e.target.value)}/></label>
    </>}
    {!canApply?<p className="m238m-period-hint" role="status">Pilih tanggal yang valid{draftMode==="range"?", maksimal 367 hari":""}.</p>:null}
   </div>}
  </div>
 </Sheet>
}
