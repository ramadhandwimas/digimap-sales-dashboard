import { appleFiscalWeek } from './m238-week-periods';
export type TrafficBucket={from:string;to:string;traffic:number};
export type TrafficDay={date:string;buckets:TrafficBucket[];warning?:string|null};
const DAY=86400000, s=(v:unknown)=>String(v??'').trim();
export const dateValid=(date:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
export const addDays=(date:string,n:number)=>new Date(Date.parse(date+'T00:00:00Z')+DAY*n).toISOString().slice(0,10);
export function trafficDate(v:unknown):string {
 const x=s(v),m=x.match(/^(\d{1,2})[/-](\d{1,2})[/-](20\d{2})$/);
 const d=typeof v==='number'&&Number.isInteger(v)&&v>=36526&&v<=73050?new Date(Date.UTC(1899,11,30)+v*DAY).toISOString().slice(0,10):m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:x;
 return dateValid(d)?d:'';
}
export function dailyTrafficMap(rows:unknown[][]){
 const found=new Map<string,number>(),conflicts=new Set<string>();
 for(const r of rows){const d=trafficDate(r[0]),v=r[1];if(!d||v===null||v===undefined||s(v)===''||!/^\d+$/.test(s(v)))continue;const n=Number(v);if(!Number.isSafeInteger(n)||n<0)continue;if(found.has(d)&&found.get(d)!==n)conflicts.add(d);else found.set(d,n);}
 for(const d of conflicts)found.delete(d);
 return found;
}
export function coverage(daily:ReadonlyMap<string,number>,dates:string[]){
 const present=dates.filter(d=>daily.has(d));return {total:present.length?present.reduce((a,d)=>a+daily.get(d)!,0):null,days:present.length,expected:dates.length,missing:dates.filter(d=>!daily.has(d)),zero:present.filter(d=>daily.get(d)===0).length};
}
function compareDates(daily:ReadonlyMap<string,number>,current:string[],prior:string[]){
 const pairs=current.map((d,i)=>[d,prior[i]]).filter(([a,b])=>b&&daily.has(a)&&daily.has(b));
 const now=pairs.reduce((a,[d])=>a+daily.get(d)!,0),then=pairs.reduce((a,[,d])=>a+daily.get(d)!,0);
 return {current:pairs.length?now:null,prior:pairs.length?then:null,matched:pairs.length,expected:current.length,pct:pairs.length&&then>0?(now-then)/then*100:null,priorDates:prior};
}
export function fiscalTrafficPeriods(anchor:string,today:string){
 const week=appleFiscalWeek(anchor),days=Array.from({length:7},(_,i)=>addDays(week.from,i)).filter(x=>x<today);
 const priorWeek=days.map(d=>addDays(d,-7));
 // Locate the same fiscal quarter/week in the preceding FY, rather than assuming 365 or 364 days in a 53-week year.
 const priorCandidates=[-371,-364,-357].map(n=>appleFiscalWeek(addDays(week.from,n))).filter(p=>p.label===week.label);
 const priorYear=priorCandidates.length===1?days.map((_,i)=>addDays(priorCandidates[0].from,i)):[];
 return{week,days,priorWeek,priorYear};
}
const months=['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
const shiftWindows:Record<string,[number,number]>={D047:[540,1020],D072:[660,1140],D083:[720,1200],D093:[780,1260],D103:[840,1320],D2274:[540,990],D2275:[720,1170],D2276:[870,1320]};
const off=/^(OFF|CUTI|RO|SAKIT|SICK|LEAVE|JEDA|PAMERAN|TRAINING(?:_IPHONE)?|MEETING|NONE)$/;
const time=(v:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):NaN;
function plannedSalesRoster(rows:unknown[][],date:string,today:string){
 const result:{windows:[number,number][];unknown:number;staff:number}[]=[];
 for(let r=0;r<rows.length-2;r++){
  const month=rows[r].slice(0,3).map(x=>months.indexOf(s(x).toUpperCase())).find(x=>x>=0);if(month===undefined)continue;
  const explicit=rows[r].slice(0,3).map(s).find(x=>/^20\d{2}$/.test(x)),days=rows[r].slice(3,10).map(Number);if(days.length!==7||days.some(d=>!Number.isInteger(d)||d<1||d>31))continue;
  // Existing current roster blocks omit year. Use only current calendar year (or adjacent year at Dec/Jan) with exact Monday–Sunday date sequence.
  const y=Number(date.slice(0,4)),possible=explicit?[Number(explicit)]:[y,y-1].filter(x=>Math.abs(x-Number(today.slice(0,4)))<=1&&Math.abs(Date.parse(today)-Date.UTC(x,month,days[0]))<370*DAY);
  const matches=possible.flatMap(year=>{const start=`${year}-${String(month+1).padStart(2,'0')}-${String(days[0]).padStart(2,'0')}`;if(!dateValid(start)||new Date(start+'T00:00:00Z').getUTCDay()!==1)return[];const seq=Array.from({length:7},(_,i)=>addDays(start,i));return seq.every((d,i)=>Number(d.slice(8))===days[i])&&seq.includes(date)?[seq.indexOf(date)]:[];});
  if(matches.length!==1)continue;let h=r+1;if(s(rows[h]?.[0]).toUpperCase()!=='NIK')h++;if(s(rows[h]?.[0]).toUpperCase()!=='NIK')continue;
  const windows:[number,number][]=[],seen=new Set<string>();let unknown=0,staff=0;
  for(let i=h+1;i<Math.min(rows.length,h+45);i++){
   const row=rows[i],name=s(row[1]),role=s(row[2]).toUpperCase();if(/^(PAGI|MIDDLE|SIANG|FULL|OFF|CUTI|D0\d+)$/.test(s(row[0]).toUpperCase()))break;
   if(!name||!/^(SALES ASSISTANT|SA|DW)$/.test(role)||/DIGIMAP|MAPEMALL/i.test(name))continue;
   const identity=name.toUpperCase();if(seen.has(identity)){unknown++;continue;}seen.add(identity);staff++;
   const code=s(row[matches[0]+3]).toUpperCase();if(shiftWindows[code])windows.push(shiftWindows[code]);else if(!off.test(code))unknown++;
  }
  if(staff)result.push({windows,unknown,staff});
 }
 return result.length===1?result[0]:null;
}
export const SF_STAFF_HEADERS=['date','store','start','end','staffHours','scheduledHeadcount','scope','source','capturedAt'] as const;
export const SF_STAFF_RANGE="'Staff Coverage SF'!A1:I10000";
export type SfStaffBucket={date:string;from:string;to:string;staffHours:number;scheduledHeadcount:number};
export function parseSfStaffCoverage(rows:unknown[][],nowMs=Date.now()):SfStaffBucket[]{
 if(rows.length>=10000||!SF_STAFF_HEADERS.every((h,i)=>s(rows[0]?.[i])===h))return [];
 const byKey=new Map<string,SfStaffBucket>(),bad=new Set<string>();
 for(const r of rows.slice(1)){
  const [date,store,from,to]=r.slice(0,4).map(s),key=`${date}|${from}|${to}`;
  if(store!=='M238'||!dateValid(date))continue;
  const rawHours=s(r[4]),rawHead=s(r[5]),hours=Number(rawHours),head=Number(rawHead),captured=s(r[8]);
  if(!Number.isFinite(time(from))||time(from)<480||time(to)>1320||time(from)%120!==0||time(to)-time(from)!==120||!/^\d+(?:\.\d+)?$/.test(rawHours)||!/^\d+$/.test(rawHead)||!Number.isFinite(hours)||hours<0||!Number.isSafeInteger(head)||head<0||hours>head*2+1e-7||(head===0)!==(hours===0)||s(r[6])!=='all scheduled staff'||s(r[7])!=='StoreForce At-a-Glance'||!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(captured)||!Number.isFinite(Date.parse(captured))||Date.parse(captured)>nowMs){bad.add(key);continue;}
  const value={date,from,to,staffHours:hours,scheduledHeadcount:head},prior=byKey.get(key);
  if(prior&&(prior.staffHours!==hours||prior.scheduledHeadcount!==head))bad.add(key);else byKey.set(key,value);
 }
 return [...byKey.entries()].filter(([key])=>!bad.has(key)).map(([,v])=>v);
}
export function weeklyTrafficInsights(daily:ReadonlyMap<string,number>,days:TrafficDay[],schedule:unknown[][],anchor:string,today:string,sfStaff:SfStaffBucket[]=[]){
 const {week,days:expected,priorWeek,priorYear}=fiscalTrafficPeriods(anchor,today),current=coverage(daily,expected),wow=compareDates(daily,expected,priorWeek),yoy=compareDates(daily,expected,priorYear);
 // A complete historical date must reconcile its contiguous buckets to the daily master total. Never scale or fill missing buckets.
 const verified=expected.flatMap(date=>{const rows=days.filter(d=>d.date===date);if(rows.length!==1||rows[0].warning||!daily.has(date))return[];const b=rows[0].buckets;if(!b.length||!(["08:00","10:00"].includes(b[0].from))||b.at(-1)?.to!=="22:00"||b.some((x,i)=>!Number.isFinite(time(x.from))||time(x.to)-time(x.from)!==120||!Number.isSafeInteger(x.traffic)||x.traffic<0||(i>0&&b[i-1].to!==x.from))||b.reduce((a,x)=>a+x.traffic,0)!==daily.get(date))return[];return[{date,buckets:b}];});
 // Same slots across all eligible dates; no ranking based on mismatched slot/date cohorts.
 const common=verified[0]?.buckets.filter(b=>verified.every(d=>d.buckets.some(x=>x.from===b.from&&x.to===b.to)))??[];
 const sfStaffInWeek=sfStaff.filter(r=>r.date>=week.from&&r.date<=week.to),sfScope=sfStaffInWeek.length>0;
 const planningDays=Array.from({length:7},(_,i)=>addDays(week.from,i)),fallbackPlans=sfScope?[]:planningDays.flatMap(d=>{const roster=plannedSalesRoster(schedule,d,today);return roster&&!roster.unknown?[{date:d,windows:roster.windows}]:[]});
 const plannedSlots=Array.from({length:7},(_,i)=>{const from=`${String(8+2*i).padStart(2,'0')}:00`,to=`${String(10+2*i).padStart(2,'0')}:00`,r=sfStaffInWeek.filter(x=>x.from===from&&x.to===to);return{from,to,days:r.length,staffHours:r.reduce((a,x)=>a+x.staffHours,0),avgHeadcount:r.length?r.reduce((a,x)=>a+x.scheduledHeadcount,0)/r.length:null};}).filter(x=>x.days);
 const slots=common.map(slot=>{let traffic=0,staffHours=0,covered=0,staffTraffic=0,unresolved=0,headcount=0;
  for(const d of verified){const t=d.buckets.find(x=>x.from===slot.from&&x.to===slot.to)!;traffic+=t.traffic;
   if(sfScope){const staff=sfStaffInWeek.find(x=>x.date===d.date&&x.from===slot.from&&x.to===slot.to);if(!staff){unresolved++;continue;}staffHours+=staff.staffHours;headcount+=staff.scheduledHeadcount;}
   else{const roster=fallbackPlans.find(x=>x.date===d.date);if(!roster){unresolved++;continue;}const minutes=roster.windows.map(([start,end])=>Math.max(0,Math.min(end,time(slot.to))-Math.max(start,time(slot.from))));staffHours+=minutes.reduce((a,x)=>a+x,0)/60;headcount+=minutes.filter(x=>x>0).length;}
   staffTraffic+=t.traffic;covered++;
  }
  return{from:slot.from,to:slot.to,traffic,days:verified.length,staffHours:covered?staffHours:null,staffDays:covered,avgScheduledHeadcount:covered?headcount/covered:null,staffTraffic:covered?staffTraffic:null,trafficPerStaffHour:covered&&staffHours>0?staffTraffic/staffHours:null,unresolved};
 });const max=Math.max(0,...slots.map(x=>x.traffic));
 return{week,current,wow,yoy,peak:slots.filter(x=>max>0&&x.traffic===max),slots,staffCoverage:{scope:sfScope?'all scheduled staff' as const:'SA/DW terjadwal' as const,source:sfScope?'StoreForce At-a-Glance':'Schedule weekly',scheduleDays:sfScope?new Set(sfStaffInWeek.map(x=>x.date)).size:fallbackPlans.length,expectedDays:planningDays.length,plannedSlots},sfDays:verified.length,asOf:expected.at(-1)||null};
}
export type WeeklyTrafficInsights=ReturnType<typeof weeklyTrafficInsights>;
