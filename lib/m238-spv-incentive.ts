export const SPV_MAX_INCENTIVE=3_000_000;
export const SPV_MIN_POINTS=85;
export const SPV_CATEGORIES=[
 {key:"device",label:"Device",weight:60},
 {key:"accessories",label:"Accessories",weight:30},
 {key:"vas",label:"VAS",weight:10},
] as const;
type Category=typeof SPV_CATEGORIES[number]["key"];
export type SpvAmounts=Record<Category|"amount",number>;
export type SpvOverview={period:string;target:SpvAmounts;summary:SpvAmounts;homeDataStatus?:{cutoffDate?:string|null;snapshotAt?:string|null};daily?:{date:string}[]};
export function calculateSpvIncentive(overview:SpvOverview){
 const rows=SPV_CATEGORIES.map(({key,label,weight})=>{
  const actual=overview.summary?.[key],target=overview.target?.[key];
  const ready=Number.isFinite(actual)&&Number.isFinite(target)&&target>0;
  const achievement=ready?actual/target*100:null;
  const points=achievement===null?null:Math.min(weight,Math.max(0,achievement/100*weight));
  return{key,label,weight,actual,target,achievement,points,contribution:points===null?null:Math.round(points/100*SPV_MAX_INCENTIVE),gap:ready?Math.max(0,target-actual):null};
 });
 const ready=rows.every(r=>r.points!==null)&&Number.isFinite(overview.target?.amount)&&overview.target.amount>0&&Number.isFinite(overview.summary?.amount);
 const points=ready?Math.min(100,rows.reduce((sum,r)=>sum+(r.points??0),0)):null;
 const eligible=points!==null&&points>=SPV_MIN_POINTS-1e-9;
 const total=points===null?null:eligible?Math.min(SPV_MAX_INCENTIVE,rows.reduce((sum,r)=>sum+(r.contribution??0),0)):0;
 const storeAchievement=ready?overview.summary.amount/overview.target.amount*100:null;
 return {rows,ready,points,eligible,total,potentialRemaining:total===null?null:SPV_MAX_INCENTIVE-total,storeAchievement};
}

const EPS=1e-9;
type SpvScore=ReturnType<typeof calculateSpvIncentive>;
export function spvPointsShortfall(score:SpvScore){
 return score.points===null?null:Math.max(0,SPV_MIN_POINTS-score.points);
}
export function spvSalesFocus(score:SpvScore){
 if(!score.ready||score.points===null)return null;
 const qualifying=!score.eligible,goal=qualifying?SPV_MIN_POINTS:100,needed=Math.max(0,goal-score.points);
 if(needed<=EPS)return null;
 const options=score.rows.filter(r=>r.points!==null&&r.weight-r.points>EPS).map(r=>{
  const available=r.weight-r.points!,gain=Math.min(needed,available);
  const sales=Math.max(0,Math.ceil(r.target*(r.points!+gain)/r.weight-r.actual-EPS));
  return{key:r.key,label:r.label,available,gain,sales,remaining:Math.max(0,needed-gain),goal,qualifying,canReach:available+EPS>=needed};
 });
 // To reach eligibility in one category, pick the least additional sales.
 // Otherwise start with the largest remaining contribution to the target.
 if(qualifying){
  options.sort((a,b)=>Number(b.canReach)-Number(a.canReach)||(a.canReach&&b.canReach?a.sales-b.sales:b.gain-a.gain||a.sales-b.sales));
 }else{
  options.sort((a,b)=>b.gain-a.gain||a.sales-b.sales);
 }
 return options[0]??null;
}
function isDate(date:string){
 return /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)&&!Number.isNaN(Date.parse(date+"T00:00:00Z"))&&new Date(date+"T00:00:00Z").toISOString().slice(0,10)===date;
}
export function projectSpvIncentive(overview:SpvOverview,today:string){
 const score=calculateSpvIncentive(overview);
 if(!score.ready||!isDate(today)||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(overview.period))return null;
 const period=overview.period,month=today.slice(0,7);
 if(period>month)return null;
 const dates=[...(overview.daily??[]).map(r=>r.date),overview.homeDataStatus?.cutoffDate??""].filter(d=>isDate(d)&&d.startsWith(period+"-"));
 if(dates.some(d=>d>today))return null;
 const asOf=dates.sort().at(-1);
 if(!asOf)return null;
 const daysInMonth=new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0)).getUTCDate();
 const closed=period<month,elapsed=Number(asOf.slice(8,10)),factor=closed?1:daysInMonth/elapsed;
 const summary={...overview.summary};
 for(const key of ["amount","device","accessories","vas"] as const)summary[key]*=factor;
 return {asOf,elapsed,daysInMonth,closed,score:calculateSpvIncentive({...overview,summary})};
}
