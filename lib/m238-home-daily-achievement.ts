import {attachRate,measuredUpt,metricText,metricTone,ACC_AR_TARGET,VAS_AR_TARGET,UPT_TARGET} from "./m238-report-kpis";
import {aggregateSales,isValidSale,type SalesRow} from "./m238-sales-sanitize";

export const achievementKeys=["amount","device","accessories","vas"] as const;
export type AchievementKey=typeof achievementKeys[number];
export type AchievementValues=Record<AchievementKey,number>;
export type AchievementReport={demo?:boolean;period:string;asOf:string|null;checkedAt:string;liveToday:boolean;dailyUpt:number|null;mtdUpt:number|null;daySales:AchievementValues;target:AchievementValues;actual:AchievementValues;estimate:AchievementValues;point:AchievementValues};

export function buildHomeAchievement({today,checkedAt,target,booked,active,activeToday}:{today:string;checkedAt:string;target:AchievementValues;booked:SalesRow[];active:SalesRow[];activeToday:boolean}):AchievementReport{
 const period=today.slice(0,7),inPeriod=(row:SalesRow)=>row.date.startsWith(period)&&row.date<=today&&row.store==="M238"&&isValidSale(row);
 // SPW is a full replacement for today's source, never an addition to today's cut-off.
 // Earlier days always use booked Data Copas, regardless of the active file date.
 const rows=[...booked.filter(r=>!activeToday||r.date!==today),...(activeToday?active.filter(r=>r.date===today):[])].filter(inPeriod);
 const sums=aggregateSales(rows),actual={amount:sums.amount,device:sums.device,accessories:sums.accessories,vas:sums.vas};
 const asOf=activeToday?today:rows.reduce<string|null>((last,r)=>!last||r.date>last?r.date:last,null);
 const days=new Date(Number(period.slice(0,4)),Number(period.slice(5,7)),0).getDate(),elapsed=asOf?Number(asOf.slice(8,10)):0;
 const daily=aggregateSales(rows.filter(r=>r.date===asOf));
 const daySales={amount:daily.amount,device:daily.device,accessories:daily.accessories,vas:daily.vas};
 const estimate=Object.fromEntries(achievementKeys.map(k=>[k,elapsed?actual[k]*days/elapsed:0])) as AchievementValues;
 const score=(k:AchievementKey,weight:number)=>target[k]>0?Math.min(weight,Math.max(0,actual[k]/target[k]*weight)):0;
 const device=score("device",60),accessories=score("accessories",30),vas=score("vas",10);
 return{period,asOf,checkedAt,liveToday:activeToday,dailyUpt:measuredUpt(daily.qty,daily.invoices),mtdUpt:measuredUpt(sums.qty,sums.invoices),daySales,target,actual,estimate,point:{amount:device+accessories+vas,device,accessories,vas}};
}

const rupiah=(n:number)=>`${n<0?"-":""}Rp ${Math.abs(Math.round(n)).toLocaleString("id-ID")}`;
const percentage=(n:number,t:number)=>t>0?`${Math.round(n/t*100)}%`:"—";
export type AchievementCell={text:string;tone?:"negative"|"positive"|"blue"};
export function achievementTable(report:AchievementReport):{label:string;cells:AchievementCell[]}[]{
 const {target,actual,estimate,point}=report;
 const line=(label:string,fn:(k:AchievementKey)=>AchievementCell)=>({label,cells:achievementKeys.map(fn)});
 return [
  line("Target",k=>({text:target[k]>0?rupiah(target[k]):"—"})),
  line("MTD Sales",k=>({text:rupiah(actual[k]),tone:k==="amount"?"blue":undefined})),
  line("%Ach",k=>({text:percentage(actual[k],target[k])})),
  line("Variance",k=>({text:target[k]>0?rupiah(actual[k]-target[k]):"—",tone:target[k]>0?actual[k]<target[k]?"negative":"positive":undefined})),
  line("Estimasi",k=>({text:report.asOf?rupiah(estimate[k]):"—"})),
  line("%Est",k=>({text:report.asOf?percentage(estimate[k],target[k]):"—"})),
  line("Point Store",k=>({text:(k==="amount"?achievementKeys.slice(1).every(v=>target[v]>0):target[k]>0)?point[k].toFixed(k==="amount"?2:1):"—",tone:k==="amount"?"positive":undefined})),
 ];
}

export function achievementRemaining(report:AchievementReport){
 const daysInMonth=new Date(Number(report.period.slice(0,4)),Number(report.period.slice(5,7)),0).getDate();
 const remaining=report.asOf?daysInMonth-Number(report.asOf.slice(8,10)):null;
 const perDay=Object.fromEntries(achievementKeys.map(k=>[k,remaining!==null&&remaining>0&&report.target[k]>0?Math.max(0,report.target[k]-report.actual[k])/remaining:null])) as Record<AchievementKey,number|null>;
 return {remaining,perDay};
}

export function homeAchievementKpis(report:AchievementReport){
 const key=(values:AchievementValues,upt:number|null)=>[attachRate(values.accessories,values.amount),attachRate(values.vas,values.amount),upt];
 const daily=key(report.daySales,report.dailyUpt),mtd=key(report.actual,report.mtdUpt);
 return [{label:"AR ACC",target:ACC_AR_TARGET,percent:true},{label:"AR VAS",target:VAS_AR_TARGET,percent:true},{label:"UPT",target:UPT_TARGET,percent:false}].map((k,i)=>({...k,daily:{text:metricText(daily[i],k.target,k.percent),tone:metricTone(daily[i],k.target)},mtd:{text:metricText(mtd[i],k.target,k.percent),tone:metricTone(mtd[i],k.target)}}));
}
