import {reconcileRosterDay,rosterBeforePeriod,weeklyDayIndex,type RosterRecord} from "./m238-roster-history";

export type DutyStaff={id:string;name:string;position:string;status:string};
export type DutyRoster={date:string;available:boolean;staff:DutyStaff[];warning?:string};
const text=(v:unknown)=>String(v??"").trim(),up=(v:unknown)=>text(v).toUpperCase();
const months:Record<string,number>={JANUARI:1,FEBRUARI:2,MARET:3,APRIL:4,MEI:5,JUNI:6,JULI:7,AGUSTUS:8,SEPTEMBER:9,OKTOBER:10,NOVEMBER:11,DESEMBER:12};
const validId=(id:string)=>/^\d{6,10}$/.test(id);
const channel=(p:DutyStaff)=>/ONLINE|DIGIMAP|MAPEMALL/i.test(p.position+" "+p.name.replace(/[^A-Z0-9]/gi,""));
const supervisor=(p:DutyStaff)=>/SUPERVISOR|\bSPV\b/i.test(p.position);
// Blank cells, JEDA, OFF, RO, leave, training, meeting and unknown codes
// are not attendance. Never infer a floor shift from a sale or a prior day.
export const isDutyShift=(status:string)=>/^(?:D\d{3,4}|FULL|IN|PAGI|MIDDLE|SIANG)$/i.test(text(status));
export function buildDutyRoster(date:string,weekly:unknown[][],config:unknown[][],history:RosterRecord[]):DutyRoster{
 const effective=rosterBeforePeriod(history,date)||config;
 const known=new Map(effective.filter(r=>up(r[0])==="M238"&&validId(text(r[1]))&&text(r[2])).map(r=>[up(r[2]),text(r[1])]));
 for(let i=0;i<weekly.length-2;i++){
  const header=weekly[i],month=header.slice(0,3).map(v=>months[up(v)]).find(Boolean);
  if(!month)continue;
  const days=header.slice(3,10).map(Number),year=Number(header.slice(0,3).find(v=>/^20\d{2}$/.test(text(v))))||undefined;
  const index=weeklyDayIndex(date,month,days,year);if(index<0)continue;
  let h=i+1;
  if(up(weekly[h]?.[0])!=="NIK"&&up(weekly[h]?.[1])!=="NAME")h++;
  if(up(weekly[h]?.[0])!=="NIK"&&up(weekly[h]?.[1])!=="NAME")continue;
  const dayHeader=up(weekly[h]?.[3]);if(/^(MON|MONDAY|SENIN)$/.test(dayHeader)&&index!==((new Date(date+"T12:00:00Z").getUTCDay()+6)%7))continue;
  const people:DutyStaff[]=[],unlinked:string[]=[];
  for(let j=h+1;j<Math.min(weekly.length,h+75);j++){
   const row=weekly[j],first=up(row[0]),name=text(row[1]),position=text(row[2])||"Sales Assistant",status=up(row[index+3]);
   if(months[first]||/^(?:D\d{3,4}(?:\s|$)|PAGI$|MIDDLE$|SIANG$|FULL$|OFF$|CUTI$)/i.test(first))break;
   if(!name)continue;
   const id=validId(text(row[0]))?text(row[0]):known.get(up(name))||"";
   if(!id){if(isDutyShift(status)&&!supervisor({id,name,position,status})&&!channel({id,name,position,status}))unlinked.push(name);continue}
   people.push({id,name,position,status});
  }
  const current=reconcileRosterDay(people,history,date,(id,name,position,status)=>({id,name,position,status}));
  const byId=new Map(current.filter(p=>validId(p.id)&&isDutyShift(p.status)&&!supervisor(p)&&!channel(p)).map(p=>[p.id,p]));
  return {date,available:true,staff:[...byId.values()],...(unlinked.length?{warning:`${unlinked.length} staff terjadwal belum memiliki NIK. Lengkapi Schedule sebelum memeriksa kewajiban pengisian.`}:{})};
 }
 return {date,available:false,staff:[],warning:"Schedule tanggal ini belum tersedia. Reminder belum bisa dihitung."};
}
export function staffOnDuty<T extends {id:string|number}>(staff:T[],roster:DutyRoster|undefined|null):T[]{
 if(!roster?.available)return [];
 const ids=new Set(roster.staff.map(p=>String(p.id)));
 return staff.filter(p=>ids.has(String(p.id)));
}
export function dutyPending(roster:DutyRoster|undefined|null,submitted:{staffId:string|number}[]):DutyStaff[]{
 const ids=new Set(submitted.map(p=>String(p.staffId)));
 return (roster?.available?roster.staff:[]).filter(p=>!ids.has(String(p.id)));
}
