export type CreditSnapshot={used:number;resetDate:string;checkedAt:string};
export function validateSnapshot(value:unknown):value is CreditSnapshot{
 if(!value||typeof value!=="object")return false;
 const {used,resetDate,checkedAt}=value as Partial<CreditSnapshot>;
 if(typeof used!=="number"||!Number.isFinite(used)||used<0||used>300||typeof resetDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(resetDate)||typeof checkedAt!=="string")return false;
 const date=new Date(resetDate+"T00:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===resetDate&&Number.isFinite(Date.parse(checkedAt));
}
export function parseSnapshot(text:string|null):CreditSnapshot|null{
 if(!text)return null;
 try{const value:unknown=JSON.parse(text);return validateSnapshot(value)?value:null;}catch{return null;}
}
export function getCreditStatus(snapshot:CreditSnapshot|null,now=new Date()):{state:"unknown"|"expired"|"limit"|"critical"|"warning"|"ok";label:string}{
 if(!validateSnapshot(snapshot))return {state:"unknown",label:"Belum tercatat"};
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const today=["year","month","day"].map(type=>parts.find(p=>p.type===type)?.value).join("-");
 if(today>=snapshot.resetDate)return {state:"expired",label:"Perlu update siklus"};
 const stale=now.getTime()-Date.parse(snapshot.checkedAt)>86400000?" · Catatan >24 jam":"";
 if(snapshot.used>=300)return {state:"limit",label:"Limit habis"+stale};
 if(snapshot.used>=270)return {state:"critical",label:"Perlu perhatian (≥90%)"+stale};
 if(snapshot.used>=225)return {state:"warning",label:"Hemat kredit (≥75%)"+stale};
 return {state:"ok",label:"Di bawah 75%"+stale};
}

export type OfficialCreditSnapshot=CreditSnapshot&{
 periodStart:string;plan:"Free";total:number;remaining:number;productionDeploys:number;deploymentCredits:number;computeCredits:number;webRequests:number;requestCredits:number;bandwidthCredits:number;aiCredits:number;source:"Netlify Usage & billing";
};
const validDate=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const finiteCredit=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=300;
const count=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
export function validateOfficialSnapshot(v:unknown):v is OfficialCreditSnapshot{
 if(!validateSnapshot(v))return false;
 const s=v as OfficialCreditSnapshot;
 return s.plan==="Free"&&s.total===300&&s.source==="Netlify Usage & billing"&&validDate(s.periodStart)&&s.periodStart<s.resetDate&&finiteCredit(s.remaining)&&Math.abs(s.used+s.remaining-s.total)<=0.21&&count(s.productionDeploys)&&count(s.webRequests)&&[s.deploymentCredits,s.computeCredits,s.requestCredits,s.bandwidthCredits,s.aiCredits].every(finiteCredit)&&Math.abs(s.deploymentCredits+s.computeCredits+s.requestCredits+s.bandwidthCredits+s.aiCredits-s.used)<=0.21;
}
export function parseOfficialRow(row:unknown[]|undefined):OfficialCreditSnapshot|null{
 if(!row||row.length!==15)return null;
 const [checkedAt,periodStart,resetDate,plan,total,used,remaining,productionDeploys,deploymentCredits,computeCredits,webRequests,requestCredits,bandwidthCredits,aiCredits,source]=row;
 const snapshot={checkedAt,periodStart,resetDate,plan,total,used,remaining,productionDeploys,deploymentCredits,computeCredits,webRequests,requestCredits,bandwidthCredits,aiCredits,source};
 return validateOfficialSnapshot(snapshot)?snapshot:null;
}
export function officialSnapshotIsStale(snapshot:OfficialCreditSnapshot,now=new Date()){
 return now.getTime()-Date.parse(snapshot.checkedAt)>2*60*60*1000;
}
