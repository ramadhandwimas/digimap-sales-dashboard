export const ACC_AR_TARGET=10, VAS_AR_TARGET=5, UPT_TARGET=2;
export const attachRate=(part:number,total:number):number|null=>Number.isFinite(part)&&Number.isFinite(total)&&total>0?part/total*100:null;
export const measuredUpt=(qty:number,invoices:number):number|null=>Number.isFinite(qty)&&Number.isFinite(invoices)&&invoices>0?qty/invoices:null;
export const metricTone=(value:number|null,target:number):"negative"|"positive"|undefined=>value===null||!Number.isFinite(value)?undefined:value>=target?"positive":"negative";
export function metricText(value:number|null,target:number,percent=false){
 if(value===null||!Number.isFinite(value))return "—";
 const digits=percent?2:1;
 // Do not make a below-target metric appear to hit the target due to rounding.
 const rounded=Number(value.toFixed(digits));
 const shown=rounded>=target&&value<target?'<'+target.toLocaleString("id-ID",{minimumFractionDigits:percent?0:1}):value.toLocaleString("id-ID",{minimumFractionDigits:digits,maximumFractionDigits:digits});
 return shown+(percent?"%":"");
}
