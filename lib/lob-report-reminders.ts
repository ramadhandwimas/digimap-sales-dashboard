import type {MonitorSnapshot} from "./lob-champion-monitor";
import {MONITOR_ROSTERS,type MonitorRoster} from "./lob-monitor-roster";
const dateFmt=new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"});
const hourFmt=new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"Asia/Jakarta"});
export const reminderToday=(now:Date)=>dateFmt.format(now);
export function reminderWindow(now:Date){
 const today=reminderToday(now),from=today.slice(0,7)+"-01";
 const date=Number(hourFmt.format(now))>=22?today:new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
 return {from,date,today};
}
export type RosterDays=Record<string,MonitorRoster["shifts"]>;
export function missingLobReports(snapshot:MonitorSnapshot,now:Date,roster:RosterDays){
 const {from,date,today}=reminderWindow(now);
 const checked=new Date(snapshot.checkedAt);
 if(!Number.isFinite(+checked)||+checked>+now+15000||+now-+checked>6*60_000)return null;
 let end=date;
 if(end===today&&(reminderToday(checked)!==today||Number(hourFmt.format(checked))<22))end=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
 const start=snapshot.firstDate>from?snapshot.firstDate:from;
 if(end<start)return {from:start,date:end,rows:[]};
 const rows=MONITOR_ROSTERS.map(({label,name})=>{
  const on:number[]=[],cover:number[]=[],unknown:number[]=[];
  for(let t=Date.parse(start);t<=Date.parse(end);t+=86400000){
   const day=new Date(t).toISOString().slice(0,10);
   if(snapshot.days[day]?.includes(label))continue;
   const n=Number(day.slice(-2)),shift=roster[day]?.[label];
   if(shift==="on")on.push(n);
   else if(shift==="off"||shift==="other")cover.push(n);
   else unknown.push(n);
  }
  return {label,name,on,cover,unknown};
 }).filter(r=>r.on.length||r.cover.length||r.unknown.length);
 return {from:start,date:end,rows};
}
