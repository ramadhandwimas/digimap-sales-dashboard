import {appleFiscalWeek, appleWeekOption, buildWeekPeriods, jakartaDate, normalizeWeekLabel, weekPeriodsWithCurrent} from "./m238-week-periods";
import {overviewPeriodYears, validOverviewPeriod} from "./m238-overview-period";

export const validLiveMonth=(month:string)=>validOverviewPeriod(month)&&month>="2026-01";
export const validRolloverDate=(date:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;
export const weekStart=(date:string)=>validRolloverDate(date)?appleFiscalWeek(date).from:"";
export function rolloverMonths(minYear=2026,today=jakartaDate()){
 return overviewPeriodYears(today).filter(y=>y>=minYear).sort((a,b)=>a-b).flatMap(y=>Array.from({length:12},(_,i)=>`${y}-${String(i+1).padStart(2,"0")}`));
}
export function formatWeekPeriod(date:string){
 return validRolloverDate(date)?`${appleWeekOption(appleFiscalWeek(date))} · ${date.slice(0,4)}`:date;
}
export function previousWeekStart(date:string){
 return validRolloverDate(date)?new Date(Date.parse(weekStart(date))-7*86400000).toISOString().slice(0,10):"";
}
export function focusNeedsArchive(params:URLSearchParams){
 const anchor=params.get("week")||params.get("weekStart")||params.get("from")||params.get("month")||"";
 return anchor.startsWith("2025-");
}
export function selectFocusPeriod(rows:unknown[][],params:URLSearchParams,iso:(v:unknown)=>string,today=jakartaDate()){
 const mode=params.get("mode")==="month"?"month":params.get("mode")==="range"?"range":"week";
 const recorded=buildWeekPeriods(rows.map(r=>iso(r[0])),rows.map(r=>r[14]),rows.map(()=>"M238"));
 const available=weekPeriodsWithCurrent(recorded,today);
 const raw=params.get("weekStart")||params.get("week")||"";
 const chosen=validRolloverDate(raw)?appleFiscalWeek(raw):raw?[...available].reverse().find(w=>normalizeWeekLabel(w.label)===normalizeWeekLabel(raw))??appleFiscalWeek(today):appleFiscalWeek(today);
 const week=chosen.from;
 const requestedMonth=params.get("month")||today.slice(0,7);
 if(!validOverviewPeriod(requestedMonth))throw Error("Bulan tidak valid");
 const month=requestedMonth;
 const monthEnd=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
 const from=mode==="week"?chosen.from:mode==="month"?month+"-01":params.get("from")||month+"-01";
 const to=mode==="week"?chosen.to:mode==="month"?monthEnd:params.get("to")||monthEnd;
 if(!validRolloverDate(from)||!validRolloverDate(to)||from>to)throw Error("Range tanggal tidak valid");
 const selected=rows.filter(r=>{const date=iso(r[0]);return date>=from&&date<=to});
 const availableWeeks=[...new Set([...available.map(w=>w.from),week])].sort();
 const availableMonths=rolloverMonths(2025,today);
 const periodLabel=mode==="week"?formatWeekPeriod(week):mode==="month"?new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(month+"-01")):`${from} – ${to}`;
 return {mode,week,month,from,to,selected,availableWeeks,availableMonths,periodLabel};
}
// The old labels on existing rows are not year-qualified. The audited
// September 2026 rows are attributable to these exact three fiscal windows.
// No other legacy label is ever implicitly carried into a different year.
const legacyWeeks:Record<string,string>={"Week 11 Q4":"2026-09-06","Week 12 Q4":"2026-09-13","Week 13 Q4":"2026-09-20"};
export function normalizeTargetPeriod(scope:string,period:string){
 if(scope==="monthly")return validOverviewPeriod(period)?period:"";
 if(scope==="weekly")return validRolloverDate(period)&&weekStart(period)===period?period:"";
 if(scope==="range"){const[a,b,...rest]=period.split(/[|:]/);return !rest.length&&validRolloverDate(a)&&validRolloverDate(b)&&a<=b?`${a}|${b}`:""}
 return "";
}
export function targetPeriodMatches(scope:string,requested:string,stored:string,updatedAt:string){
 if(normalizeTargetPeriod(scope,stored)===requested)return true;
 return scope==="weekly"&&/^2026-09-\d{2}/.test(updatedAt)&&legacyWeeks[normalizeWeekLabel(stored)]===requested;
}
