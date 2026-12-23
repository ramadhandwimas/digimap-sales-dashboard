import {allocateRupiah,monthlyDailyTargets,withM238DatedRoster} from "./daily-target-plan";
import {monthlyTeamTargets,TEAM_TARGET_KEYS,type TeamTargetKind} from "./m238-team-monthly-targets";
import {isValidSale,saleKind,type SalesRow} from "./m238-sales-sanitize";

import {appleWeeksInMonth} from "./m238-week-periods";

export type TargetMode="weekly"|"monthly";
export type TargetValues=Record<TeamTargetKind,number|null>;
export type TargetProgressRow={name:string;target:TargetValues;actual:TargetValues;targetExempt?:boolean};
export type TargetProgress={period:string;mode:TargetMode;from:string;to:string;asOf:string|null;missingDates:string[];live:boolean;store:TargetProgressRow;staff:TargetProgressRow[];shareTotal:number;missingTargetMonths?:string[]};
export const TARGET_LABELS={amount:"Total Value",device:"Device",accessories:"ACC",vas:"VAS"} as const;
const date=(v:number)=>new Date(v).toISOString().slice(0,10);
const day=86400000;
const numValues=(v:number|null):TargetValues=>({amount:v,device:v,accessories:v,vas:v});
const next=(d:string,n:number)=>date(Date.parse(d)+n*day);
export function monthWeeks(period:string){
 const first=period+"-01",end=date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0));
 const windows:{start:string;from:string;to:string}[]=[];
 for(let start=next(first,-new Date(first).getUTCDay());start<=end;start=next(start,7)){
  const last=next(start,6);windows.push({start,from:start<first?first:start,to:last>end?end:last});
 }
 return {first,end,windows};
}
export function targetWindow(period:string,mode:TargetMode,week?:string){
 const month=monthWeeks(period);
 if(mode==="monthly")return {from:month.first,to:month.end};
 const selected=appleWeeksInMonth(period).find(w=>w.from===week);return selected?{from:selected.from,to:selected.to}:null;
}
function buildTargetSlice(period:string,mode:TargetMode,window:{from:string;to:string},today:string,config:unknown[][],roster:unknown[][],booked:SalesRow[],liveRows:SalesRow[]){
 const {from,to}=window,monthly=monthlyTeamTargets(period,config.map(r=>r.slice(16,21)),roster),plan=monthlyDailyTargets(config,period);
 const eligible=(r:SalesRow)=>r.date>=from&&r.date<=to&&r.date<=today&&isValidSale(r,false);
 const bookedRows=booked.filter(r=>r.store==="M238"&&eligible(r));
 const useLive=!bookedRows.some(r=>r.date===today);
 const live=useLive?liveRows.filter(r=>r.date===today&&(!r.store||r.store==="M238")&&eligible(r)):[];
 const combined=[...bookedRows,...live],observed=new Set(combined.map(r=>r.date)),asOf=[...observed].sort().at(-1)??null;
 const missingDates:string[]=[];
 // Don't count today as missing: its cutoff is not necessarily complete.
 for(let d=from;d<=to&&d<today;d=next(d,1))if(!observed.has(d))missingDates.push(d);
 function targets(values:TargetValues):TargetValues{
  if(mode==="monthly")return {...values};
  const out=numValues(null);
  for(const key of TEAM_TARGET_KEYS){
   const value=values[key];if(value===null)continue;
   // Match the existing weekday plan; prorate the confirmed monthly amount.
   const splits=allocateRupiah(value,plan.days.map(d=>d[key]));
   out[key]=plan.days.reduce((sum,d,i)=>sum+(d.date>=from&&d.date<=to?splits[i]:0),0);
  }
  return out;
 }
 const store={name:"TOTAL TOKO",target:targets(monthly.store),actual:numValues(asOf?0:null)},people=new Map(monthly.staff.map(p=>[p.id,{name:p.name,target:targets(p.targets),actual:numValues(asOf?0:null),...(p.targetExempt?{targetExempt:true}:{})}]));
 // When the roster accounts for the whole target, preserve both the published
 // weekly store total and each person's monthly total, including rounding.
 if(mode==="weekly"&&Math.abs(monthly.shareTotal-1)<1e-7){
  const weeks=monthWeeks(period).windows,staff=monthly.staff;
  for(const key of TEAM_TARGET_KEYS){
   const value=monthly.store[key];if(value===null)continue;
   const daily=allocateRupiah(value,plan.days.map(d=>d[key]));
   const remaining=staff.map(p=>p.targets[key]??0);
   for(const week of weeks){
    const total=plan.days.reduce((sum,d,i)=>sum+(d.date>=week.from&&d.date<=week.to?daily[i]:0),0);
    const distributed=allocateRupiah(total,remaining);
    if(week.from===from){
     staff.forEach((p,i)=>{if(p.targets[key]!==null)people.get(p.id)!.target[key]=distributed[i]});
     break;
    }
    distributed.forEach((v,i)=>{remaining[i]-=v});
   }
  }
 }
 for(const row of combined){
  const kind=saleKind(row);
  for(const p of [store,people.get(row.id)])if(p){p.actual.amount=(p.actual.amount??0)+row.amount;if(kind!=="other")p.actual[kind]=(p.actual[kind]??0)+row.amount}
 }
 const staff=[...people.values()].sort((a,b)=>a.name.localeCompare(b.name,"id"));
 return {data:{period,mode,from,to,asOf,missingDates,live:live.length>0,store,staff,shareTotal:monthly.shareTotal} satisfies TargetProgress,people};
}
export function buildTargetProgress(period:string,mode:TargetMode,window:{from:string;to:string},today:string,config:unknown[][],roster:unknown[][],booked:SalesRow[],liveRows:SalesRow[]):TargetProgress{
 return buildTargetSlice(period,mode,window,today,config,roster,booked,liveRows).data;
}

// Full Apple weeks can span two calendar months. Allocate each month's
// confirmed target separately using the established daily and staff weights;
// merge by staff ID, never guess missing monthly targets or duplicate actuals.
export function buildAppleTargetProgress(period:string,mode:TargetMode,window:{from:string;to:string},today:string,config:unknown[][],roster:unknown[][],dated:unknown[][],booked:SalesRow[],liveRows:SalesRow[]):TargetProgress{
 if(mode==="monthly")return buildTargetProgress(period,mode,window,today,config,withM238DatedRoster(roster,dated,period,true),booked,liveRows);
 const months=[...new Set([window.from.slice(0,7),window.to.slice(0,7)])];
 const parts=months.map(month=>{
  const {first,end}=monthWeeks(month);
  const range={from:window.from>first?window.from:first,to:window.to<end?window.to:end};
  return {month,...buildTargetSlice(month,"weekly",range,today,config,withM238DatedRoster(roster,dated,month,true),booked,liveRows)};
 });
 const missingTargetMonths=parts.filter(part=>TEAM_TARGET_KEYS.some(k=>part.data.store.target[k]===null)).map(part=>part.month);
 if(parts.length===1)return {...parts[0].data,period,missingTargetMonths};
 const latest=parts.map(p=>p.data.asOf).filter((d):d is string=>Boolean(d)).sort().at(-1)??null;
 const mergeRows=(rows:Array<TargetProgressRow|undefined>,name:string):TargetProgressRow=>{
  const target=numValues(null),actual=numValues(latest?0:null);
  const exempt=rows.every(r=>r?.targetExempt===true);
  for(const k of TEAM_TARGET_KEYS){
   if(!exempt&&rows.every(r=>r&&(r.targetExempt||r.target[k]!==null)))target[k]=rows.reduce((sum,r)=>sum+(r?.target[k]??0),0);
   if(latest)actual[k]=rows.reduce((sum,r)=>sum+(r?.actual[k]??0),0);
  }
  return {name,target,actual,...(exempt?{targetExempt:true}:{})};
 };
 const ids=[...new Set(parts.flatMap(part=>[...part.people.keys()]))];
 const staff=ids.map(id=>{const rows=parts.map(part=>part.people.get(id));return mergeRows(rows,rows.find(Boolean)?.name??id)}).sort((a,b)=>a.name.localeCompare(b.name,"id"));
 const store=mergeRows(parts.map(p=>p.data.store),"TOTAL TOKO");
 const shareTotal=parts.find(p=>Math.abs(p.data.shareTotal-1)>1e-7)?.data.shareTotal??1;
 return {period,mode,from:window.from,to:window.to,asOf:latest,missingDates:parts.flatMap(p=>p.data.missingDates),live:parts.some(p=>p.data.live),store,staff,shareTotal,missingTargetMonths};
}
export function targetProgressMetric(p:TargetProgressRow,key:TeamTargetKind){
 const target=p.target[key],actual=p.actual[key];
 return {target,actual,ach:target!==null&&target>0&&actual!==null?actual/target*100:null,gap:target!==null&&actual!==null?Math.max(0,target-actual):null};
}
