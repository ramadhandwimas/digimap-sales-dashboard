import {allocateRupiah,mtWithoutSalesTarget} from "./daily-target-plan";

export const TEAM_TARGET_KEYS=["amount","device","accessories","vas"] as const;
export type TeamTargetKind=typeof TEAM_TARGET_KEYS[number];
type Targets=Record<TeamTargetKind,number|null>;
export type MonthlyTeamTargets={period:string;store:Targets;allocated:Targets;shareTotal:number;staff:{id:string;name:string;position:string;share:number|null;targetExempt?:boolean;targets:Targets}[]};
const text=(value:unknown)=>String(value??"").trim();
const fields=(values:Array<number|null>):Targets=>({amount:values[0],device:values[1],accessories:values[2],vas:values[3]});
function currency(value:unknown){
 if(typeof value==="number")return Number.isFinite(value)&&value>=0?Math.round(value):null;
 const s=text(value).replace(/^Rp\s*/i,"").replace(/\s/g,"");
 if(!s||!/^\d+(?:[.,]\d{3})*$/.test(s))return null;
 const amount=Number(s.replace(/[.,]/g,""));return Number.isSafeInteger(amount)?amount:null;
}
function ratio(value:unknown){
 if(value===null||value===undefined||text(value)==="")return null;
 const raw=text(value).replace(/\s/g,""),numeric=Number(raw.replace(/%$/,"").replace(",","."));
 const percent=raw.endsWith("%")||numeric>1,share=percent?numeric/100:numeric;
 return Number.isFinite(share)&&share>=0&&share<=1?share:null;
}
// Monthly staff targets use the configured %T, never daily shifts or sales history.
export function monthlyTeamTargets(period:string,configTargets:unknown[][],configStaff:unknown[][]):MonthlyTeamTargets{
 const label=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(period+"-01T00:00:00Z")).toLowerCase();
 const source=configTargets.find(row=>text(row[0]).toLowerCase()===label);
 const amounts=TEAM_TARGET_KEYS.map((_,i)=>currency(source?.[i+1]));
 const roster=new Map<string,{id:string;name:string;position:string;share:number|null;targetExempt?:boolean}>();
 for(const row of configStaff){
  const[store,id,name,position]=row.map(text);
  if(store?.toUpperCase()!=="M238"||!id||!name||/SUPERVISOR|\bSPV\b|\bONLINE\b|digimap\.co\.id/i.test(`${name} ${position}`))continue;
  const targetExempt=mtWithoutSalesTarget(position,row[4]);
  roster.set(id,{id,name,position:position||"Staff M238",share:targetExempt?null:ratio(row[4]),...(targetExempt?{targetExempt}:{} )});
 }
 const members=[...roster.values()],weights=members.map(m=>m.share??0),shareTotal=weights.reduce((sum,q)=>sum+q,0);
 const distribution=amounts.map(amount=>amount===null?null:members.length&&Math.abs(shareTotal-1)<1e-7?allocateRupiah(amount,weights):weights.map(w=>Math.round(amount*w)));
 const staff=members.map((m,i)=>({...m,targets:fields(distribution.map(split=>m.share===null||!split?null:split[i]))}));
 const allocated=fields(TEAM_TARGET_KEYS.map(k=>{const values=staff.flatMap(m=>m.targets[k]===null?[]:[m.targets[k]]);return values.length?values.reduce((a,b)=>a+b,0):null}));
 return {period,store:fields(amounts),allocated,shareTotal,staff};
}
