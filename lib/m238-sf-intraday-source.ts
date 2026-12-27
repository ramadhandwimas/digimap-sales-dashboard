export const SF_HEADERS=["date","store","start","end","traffic","trafficLY","sourceAsOf","capturedAt","status","source","sourceWeekEnding"] as const;
export const SF_RANGE="'Traffic Intraday SF'!A1:K10000";
export type VerifiedSfBucket={from:string;to:string;traffic:number;trafficLY:number|null;sourceAsOf:string;capturedAt:string;sourceWeekEnding:string};
export type SfDay={date:string;buckets:VerifiedSfBucket[];warning:string|null};
const text=(v:unknown)=>String(v??"").trim();
export const validIntradayDate=(v:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
export const slotMinute=(v:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
const count=(v:unknown):number|null=>{
 if(typeof v==="number")return Number.isSafeInteger(v)&&v>=0?v:null;
 if(typeof v==="string"&&/^\d+$/.test(v.trim())&&Number.isSafeInteger(Number(v)))return Number(v);
 return null;
};
const iso=(v:string)=>/^20\d{2}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&validIntradayDate(v.slice(0,10))&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
const localDate=(ms:number)=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(ms));
const localTime=(ms:number)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Jakarta",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(ms));
function weekContains(date:string,end:string){return validIntradayDate(end)&&Date.parse(end+"T00:00:00Z")>=Date.parse(date+"T00:00:00Z")&&Date.parse(end+"T00:00:00Z")-Date.parse(date+"T00:00:00Z")<=6*86400000;}
export function parseSfDay(values:unknown[][],date:string,nowMs=Date.now()):SfDay{
 const unavailable=(warning:string):SfDay=>({date,buckets:[],warning});
 if(!validIntradayDate(date)||date>localDate(nowMs))return unavailable("Tanggal traffic tidak valid.");
 if(values.length>=10000||!SF_HEADERS.every((h,i)=>text(values[0]?.[i]).toLowerCase()===h.toLowerCase()))return unavailable("Header atau batas sumber SF belum terverifikasi.");
 const bucketMap=new Map<string,VerifiedSfBucket>(),rejected=new Set<string>();
 for(const row of values.slice(1)){
  if(text(row[0])!==date||text(row[1])!=="M238")continue;
  const [from,to]=[text(row[2]),text(row[3])],start=slotMinute(from),end=slotMinute(to);
  // Ignore out-of-business hours; 08–10, when verified, is part of the cumulative total.
  if(start===null||end===null||start<480||end>1320||start%120!==0||end-start!==120){rejected.add(from);continue;}
  const traffic=count(row[4]),trafficLY=text(row[5])===""?null:count(row[5]),sourceAsOf=text(row[6]),capturedAt=text(row[7]),sourceWeekEnding=text(row[10]),sourceMs=iso(sourceAsOf),capturedMs=iso(capturedAt);
  if(text(row[8])!=="complete"||text(row[9])!=="StoreForce Statistics"||traffic===null||(text(row[5])!==""&&trafficLY===null)||sourceMs===null||capturedMs===null||!capturedAt.endsWith("Z")||capturedMs<sourceMs||capturedMs>nowMs||sourceMs>nowMs||localDate(sourceMs)!==date||localTime(sourceMs)<to||!weekContains(date,sourceWeekEnding)){
   rejected.add(from);continue;
  }
  const value={from,to,traffic,trafficLY,sourceAsOf,capturedAt,sourceWeekEnding};
  const previous=bucketMap.get(from);
  if(previous&&(previous.traffic!==traffic||previous.trafficLY!==trafficLY||previous.sourceWeekEnding!==sourceWeekEnding))return unavailable("Terdapat bucket SF ganda dengan nilai berbeda.");
  if(!previous||Date.parse(capturedAt)>Date.parse(previous.capturedAt))bucketMap.set(from,value);
 }
 // A rejected competing row cannot be silently overridden by another row for the same bucket.
 if([...rejected].some(k=>bucketMap.has(k)))return unavailable("Bucket SF memiliki bukti yang tidak konsisten.");
 const ordered=[...bucketMap.values()].sort((a,b)=>a.from.localeCompare(b.from));
 if(!ordered.length)return unavailable("Belum ada bucket traffic SF lengkap untuk tanggal ini.");
 let cursor=ordered[0].from==="08:00"?"08:00":"10:00";const buckets:VerifiedSfBucket[]=[];
 // No arbitrary first slot; a missing opening interval blocks all later values.
 if(rejected.has("08:00")&&!bucketMap.has("08:00"))return unavailable("Bucket opening 08–10 belum terverifikasi.");
 for(const b of ordered){if(b.from!==cursor)break;buckets.push(b);cursor=b.to;}
 if(!buckets.length)return unavailable("Bucket awal SF belum lengkap; traffic ditahan.");
 const warning=buckets.length!==ordered.length||rejected.size>0?"Ada bucket SF belum lengkap atau tidak berurutan; hanya periode lengkap terverifikasi ditampilkan.":null;
 return {date,buckets,warning};
}

export const SF_DAILY_HEADERS=["date","store","traffic","sourcePeriod","capturedAt","source","provenance","sourceAsOf"] as const;
export const SF_DAILY_RANGE="'Daily Traffic SF'!A1:H10000";
export type SfDailyTotal={date:string;store:"M238";source:"StoreForce Dashboard Daily";traffic:number;sourcePeriod:string;capturedAt:string;provenance:"authorized direct source"|"user screenshot";asOf:string|null};
export function parseSfDailyTotal(values:unknown[][],date:string,nowMs=Date.now()):SfDailyTotal|null{
 if(!validIntradayDate(date)||date>localDate(nowMs)||values.length>=10000||!SF_DAILY_HEADERS.every((h,i)=>text(values[0]?.[i]).toLowerCase()===h.toLowerCase()))return null;
 let latest:SfDailyTotal|null=null;
 for(const row of values.slice(1)){
  if(text(row[0])!==date||text(row[1])!=="M238")continue;
  const traffic=count(row[2]),sourcePeriod=text(row[3]),capturedAt=text(row[4]),captureMs=iso(capturedAt),provenance=text(row[6]),sourceAsOf=text(row[7]),sourceMs=sourceAsOf?iso(sourceAsOf):null;
  // Raw period labels may be in a different timezone. Do not infer a Jakarta cutoff from them.
  if(traffic===null||!sourcePeriod||sourcePeriod.length>100||captureMs===null||!capturedAt.endsWith("Z")||captureMs>nowMs||localDate(captureMs)<date||text(row[5])!=="StoreForce Dashboard Daily"||(provenance!=="authorized direct source"&&provenance!=="user screenshot")||(sourceAsOf&&(sourceMs===null||sourceMs>captureMs||localDate(sourceMs)!==date)))continue;
  const item:SfDailyTotal={date,store:"M238",source:"StoreForce Dashboard Daily",traffic,sourcePeriod,capturedAt,provenance,asOf:sourceMs===null?null:localTime(sourceMs)};
  if(latest&&captureMs===Date.parse(latest.capturedAt)&&JSON.stringify(item)!==JSON.stringify(latest))return null;
  if(!latest||captureMs>Date.parse(latest.capturedAt))latest=item;
 }
 return latest;
}
