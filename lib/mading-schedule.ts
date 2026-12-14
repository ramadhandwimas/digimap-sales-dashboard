export type MadingScheduleStaff={id:string;name:string;position:string;status:string};
export type MadingSchedule={date:string;source:string;available:boolean;shifts:{pagi:MadingScheduleStaff[];middle:MadingScheduleStaff[];siang:MadingScheduleStaff[]};o2o:MadingScheduleStaff[];o2oShifts:{pagi:MadingScheduleStaff[];siang:MadingScheduleStaff[]};leaveSick:MadingScheduleStaff[];off:MadingScheduleStaff[];training:MadingScheduleStaff[];other:MadingScheduleStaff[]};

const up=(v:string)=>String(v||"").trim().toUpperCase();
const unavailable=(status:string)=>/CUTI|LEAVE|SAKIT|SICK|TRAINING|MEETING|(^|\b)(OFF|RO)(\b|$)/.test(status);
// Schedule weekly uses shorter weekday shifts alongside the existing weekend codes.
const pagi=(status:string)=>/\b(?:D047|D2274|PAGI|OPENING)\b/.test(status);
const middle=(status:string)=>/\b(?:D072|D083|D2275|MIDDLE|MID)\b/.test(status);
const siang=(status:string)=>/\b(?:D093|D103|D2276|SIANG|CLOSING)\b/.test(status);
export function groupMadingSchedule(date:string,source:string,staff:MadingScheduleStaff[]):MadingSchedule{
 const result:MadingSchedule={date,source,available:staff.length>0,shifts:{pagi:[],middle:[],siang:[]},o2o:[],o2oShifts:{pagi:[],siang:[]},leaveSick:[],off:[],training:[],other:[]};
 for(const person of staff){const status=up(person.status);
  if(/CUTI|LEAVE|SAKIT|SICK/.test(status)){result.leaveSick.push(person);continue}
  if(/TRAINING|MEETING/.test(status)){result.training.push(person);continue}
  if(/(^|\b)(OFF|RO)(\b|$)/.test(status)){result.off.push(person);continue}
  if(pagi(status)){result.shifts.pagi.push(person);continue}
  if(middle(status)){result.shifts.middle.push(person);continue}
  if(siang(status)){result.shifts.siang.push(person);continue}
  result.other.push(person);
 }
 const active=staff.filter(person=>!unavailable(up(person.status)));
 const choose=(inShift:(status:string)=>boolean)=>{const rows=active.filter(person=>inShift(up(person.status)));const pic=rows.find(person=>/CASHIER|KASIR/.test(up(person.position)))||rows.find(person=>/^ANDHEA\b/.test(up(person.name)))||rows.find(person=>/^BAGAS\b/.test(up(person.name)));return pic?[pic]:[]};
 result.o2oShifts.pagi=choose(pagi);
 result.o2oShifts.siang=choose(status=>middle(status)||siang(status));
 result.o2o=[...result.o2oShifts.pagi,...result.o2oShifts.siang];
 return result;
}
