import {allocateRupiah,monthlyDailyTargets} from "./daily-target-plan";
import {monthlyTeamTargets,TEAM_TARGET_KEYS,type TeamTargetKind} from "./m238-team-monthly-targets";
import {isValidSale,saleKind,type SalesRow} from "./m238-sales-sanitize";

export type TargetMode="weekly"|"monthly";
export type TargetValues=Record<TeamTargetKind,number|null>;
export type TargetProgressRow={name:string;target:TargetValues;actual:TargetValues;targetExempt?:boolean};
export type TargetProgress={period:string;mode:TargetMode;from:string;to:string;asOf:string|null;missingDates:string[];live:boolean;store:TargetProgressRow;staff:TargetProgressRow[];shareTotal:number};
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
 return month.windows.find(w=>w.start===week)??null;
}
export function buildTargetProgress(period:string,mode:TargetMode,window:{from:string;to:string},today:string,config:unknown[][],roster:unknown[][],booked:SalesRow[],liveRows:SalesRow[]):TargetProgress{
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
 return {period,mode,from,to,asOf,missingDates,live:live.length>0,store,staff,shareTotal:monthly.shareTotal};
}
export function targetProgressMetric(p:TargetProgressRow,key:TeamTargetKind){
 const target=p.target[key],actual=p.actual[key];
 return {target,actual,ach:target!==null&&target>0&&actual!==null?actual/target*100:null,gap:target!==null&&actual!==null?Math.max(0,target-actual):null};
}
