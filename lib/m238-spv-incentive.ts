export const SPV_MAX_INCENTIVE=3_000_000;
export const SPV_MIN_POINTS=85;
export const SPV_CATEGORIES=[
 {key:"device",label:"Device",weight:60},
 {key:"accessories",label:"Accessories",weight:30},
 {key:"vas",label:"VAS",weight:10},
] as const;
type Category=typeof SPV_CATEGORIES[number]["key"];
export type SpvAmounts=Record<Category|"amount",number>;
export type SpvOverview={period:string;target:SpvAmounts;summary:SpvAmounts;homeDataStatus?:{cutoffDate?:string|null;snapshotAt?:string|null}};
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
