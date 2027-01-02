import {allocateRupiah} from "./daily-target-plan";
import type {QoalaStaffReport} from "./qoala-staff-report";

type Share={id:string;name:string;share:number};
// Keep the configured %T exactly. Never redistribute invalid/missing weights.
export function qoalaTargetBreakdown(target:number,shares:Share[],report:QoalaStaffReport|null){
 const unique=new Set(shares.map(s=>s.id));
 const shareTotal=shares.reduce((sum,s)=>sum+s.share,0);
 const valid=Number.isSafeInteger(target)&&target>=0&&shares.length>0&&unique.size===shares.length&&shares.every(s=>s.id&&Number.isFinite(s.share)&&s.share>0&&s.share<=1)&&Math.abs(shareTotal-1)<1e-7;
 const amounts=valid?allocateRupiah(target,shares.map(s=>s.share)):null;
 const sales=new Map(report?.staff.map(s=>[s.id,s])||[]);
 const rows=shares.map((s,i)=>{const actual=sales.get(s.id),amount=amounts?.[i]??null;return {...s,target:amount,actual:actual?.qoalaValue??null,qty:actual?.qoalaQty??null,achievement:actual&&amount&&amount>0?actual.qoalaValue/amount*100:null};}).sort((a,b)=>(b.actual??0)-(a.actual??0)||a.name.localeCompare(b.name));
 return {valid,shareTotal,allocated:amounts?amounts.reduce((sum,n)=>sum+n,0):null,rows};
}
