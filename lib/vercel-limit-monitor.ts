const labels={
 deployment_storage:["Deployment Storage","GB"],function_storage:["Functions Storage","GB"],fluid_cpu:["Fluid Active CPU","seconds"],cdn_requests:["CDN Requests","count"],function_invocations:["Function Invocations","count"],isr_reads:["ISR Reads","count"],fluid_memory:["Fluid Provisioned Memory","GB-Hrs"],origin_transfer:["Fast Origin Transfer","MB"],data_transfer:["Fast Data Transfer","MB"],blob_storage:["Blob Data Storage","MB"],blob_simple:["Blob Simple Operations","count"],blob_advanced:["Blob Advanced Operations","count"],blob_transfer:["Blob Data Transfer","MB"],build_time:["Build Time","hours"],cdn_cpu:["CDN Request CPU Duration","seconds"],isr_writes:["ISR Writes","count"],function_duration:["Function Duration","GB-Hrs"]
} as const;
export type MetricId=keyof typeof labels;
export type VercelMetric=[MetricId,number,number,number,string,number|null];
export type VercelSnapshot={checkedAt:string;plan:"Hobby";period:string;bonusUntil:string;metrics:VercelMetric[];source:"Vercel Usage"};
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e15;
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const safeText=(s:unknown,max:number):s is string=>typeof s==="string"&&s.length>0&&s.length<=max&&!/[<>\r\n]/.test(s);
export function validVercelSnapshot(v:unknown):v is VercelSnapshot{
 if(!v||typeof v!=="object")return false;
 const s=v as Partial<VercelSnapshot>;
 if(s.plan!=="Hobby"||s.source!=="Vercel Usage"||!safeText(s.period,120)||!s.period.startsWith("Last 30 Days")||typeof s.checkedAt!=="string"||!Number.isFinite(Date.parse(s.checkedAt))||!(s.bonusUntil===""||date(s.bonusUntil))||!Array.isArray(s.metrics)||s.metrics.length!==Object.keys(labels).length)return false;
 const ids=new Set<string>();
 for(const m of s.metrics){
  if(!Array.isArray(m)||m.length!==6||typeof m[0]!=="string"||!Object.hasOwn(labels,m[0])||ids.has(m[0])||!finite(m[1])||!finite(m[2])||m[2]<=0||!finite(m[3])||m[3]<m[2]||!safeText(m[4],40)||!(m[5]===null||finite(m[5])&&m[5]>=m[2])||(!s.bonusUntil&&(m[3]!==m[2]||m[5]!==null)))return false;
  ids.add(m[0]);
 }
 return true;
}
export function parseVercelRow(row:unknown[]|undefined):VercelSnapshot|null{
 if(!row||row.length!==6||typeof row[4]!=="string"||row[4].length>12000)return null;
 try{const [checkedAt,plan,period,bonusUntil,raw,source]=row;const value={checkedAt,plan,period,bonusUntil,metrics:JSON.parse(raw as string),source};return validVercelSnapshot(value)?value:null}catch{return null}
}
const format=(n:number)=>n.toLocaleString("id-ID",{maximumFractionDigits:3});
export function formatQuota(id:MetricId,value:number){
 const unit=labels[id][1];
 if(unit==="seconds"){const h=Math.floor(value/3600),m=Math.floor(value%3600/60),s=Math.round(value%60);return [h?h+"j":"",m?m+"m":"",s||!h&&!m?s+"d":""].filter(Boolean).join(" ")}
 if(unit==="MB")return value>=1000?format(value/1000)+" GB":value>0&&value<1?format(value*1000)+" kB":format(value)+" MB";
 return format(value)+(unit==="count"?"":unit==="hours"?" jam":" "+unit);
}
export const metricLabel=(id:MetricId)=>labels[id][0];
export function vercelMetricStatus(m:VercelMetric,s:VercelSnapshot,now=new Date()){
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 // Use normal cap once the bonus end date arrives; exact expiration hour is not known.
 const bonusActive=Boolean(s.bonusUntil&&today<s.bonusUntil),limit=bonusActive?m[3]:m[2],percent=m[1]/limit*100;
 return {limit,bonusActive,percent,remaining:Math.max(0,limit-m[1]),normalPercent:m[1]/m[2]*100,state:percent>=100?"limit":percent>=90?"critical":percent>=75?"warning":"ok"} as const;
}
export const vercelSnapshotStale=(s:VercelSnapshot,now=new Date())=>now.getTime()-Date.parse(s.checkedAt)>2*60*60*1000;
