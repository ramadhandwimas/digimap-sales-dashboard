import {monthlyDailyTargets} from "./daily-target-plan";

// Config Q:Z contains monthly targets and weekday weights, without staff data.
export const SUMMARY_TARGET_CONFIG_RANGE="Config!Q1:Z";
export function summaryTargetPlanner(compact:unknown[][]){
 const config=compact.map(row=>Array(16).fill(null).concat(row)),plans=new Map<string,ReturnType<typeof monthlyDailyTargets>|null>();
 return (date:string):number|null=>{
  if(!/^20\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(date))return null;
  const period=date.slice(0,7);
  if(!plans.has(period)){try{plans.set(period,monthlyDailyTargets(config,period))}catch{plans.set(period,null)}}
  const plan=plans.get(period);
  if(!plan)return null; // malformed plan: never overwrite a previously stored target with an invented value
  const day=plan.days.find(row=>row.date===date);return day?.amount??null;
 };
}
export function applySummaryTargets<T extends {date:string;target:number}>(rows:T[],targetFor:(date:string)=>number|null):T[]{
 return rows.map(row=>{const target=targetFor(row.date);return target===null||target===row.target?row:{...row,target}});
}
export function sumSummaryTargets(from:string,to:string,targetFor:(date:string)=>number|null){
 let total=0;for(let cursor=Date.parse(from+"T00:00:00Z"),end=Date.parse(to+"T00:00:00Z");cursor<=end;cursor+=86400000){const target=targetFor(new Date(cursor).toISOString().slice(0,10));if(target===null)return null;total+=target}
 return total;
}
