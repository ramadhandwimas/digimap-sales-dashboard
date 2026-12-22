import type {MonitorLob} from "./lob-champion-monitor";

export const MONITOR_ROSTERS=[
 {label:"Mac",name:"Aprilia Nur Rachmawati"},
 {label:"iPad",name:"Muhammad Haykal Muflih"},
 {label:"Apple Watch",name:"Asri Annisa"},
 {label:"AirPods",name:"Astri Ramadhany"},
] as const satisfies ReadonlyArray<{label:MonitorLob;name:string}>;
export type ShiftState="off"|"on"|"other"|"unknown";
export type MonitorRoster={date:string;shifts:Record<MonitorLob,ShiftState>};
const months=[
 ["januari","january","jan"],["februari","february","feb"],["maret","march","mar"],["april","apr"],["mei","may"],["juni","june","jun"],["juli","july","jul"],["agustus","august","agu","aug"],["september","sep"],["oktober","october","okt","oct"],["november","nov"],["desember","december","des","dec"],
];
const labels=[["sun","minggu","min"],["mon","senin","sen"],["tue","selasa","sel"],["wed","rabu","rab"],["thu","kamis","kam"],["fri","jumat","jum"],["sat","sabtu","sab"]];
const normalize=(v:unknown)=>String(v??"").normalize("NFKC").toLowerCase().trim().replace(/\s+/g," ");
export function getMonitorRoster(date:string,weekly:unknown[][]):MonitorRoster{
 const shifts={Mac:"unknown",iPad:"unknown","Apple Watch":"unknown",AirPods:"unknown"} as Record<MonitorLob,ShiftState>;
 const [year,month,day]=date.split("-").map(Number);
 const dayTime=new Date(Date.UTC(year,month-1,day));
 const weekday=labels[dayTime.getUTCDay()]??[];
 for(let start=0;start<weekly.length-2;start++){
  const monthStart=months.findIndex(names=>weekly[start].slice(0,3).some(cell=>names.includes(normalize(cell))))+1;
  if(!monthStart)continue;
  const header=weekly[start+1],days=weekly[start].slice(3,10).map(Number);
  if(days.length!==7||days.some(d=>!Number.isInteger(d)||d<1||d>31)||normalize(header?.[1])!=="name")continue;
  const wrap=days.findIndex((value,i)=>i<6&&days[i+1]<value);
  const index=days.findIndex((d,i)=>d===day&&weekday.includes(normalize(header[3+i]))&&month===(wrap>=0&&i>wrap?(monthStart%12)+1:monthStart));
  if(index<0)continue;
  const matches=weekly.slice(start+2,start+24);
  for(const {label,name} of MONITOR_ROSTERS){
   const rows=matches.filter(row=>normalize(row[1])===normalize(name));
   if(rows.length!==1)continue;
   const status=normalize(rows[0][index+3]);
   if(/^(?:off|ro|day off|libur)$/.test(status))shifts[label]="off";
   else if(/training|meeting|cuti|sakit|sick|leave/.test(status))shifts[label]="other";
   else if(/^(?:d\d{3,4}|in|pagi|middle|siang|opening|closing|full)$/.test(status))shifts[label]="on";
  }
  break;
 }
 return {date,shifts};
}

export function monitorRowStatus(submitted:boolean,closing:boolean,shift:ShiftState){
 const status=submitted?{text:"✓ Sudah report",state:"done"} as const:
 closing?{text:"◷ Menunggu closing",state:"pending"} as const:{text:"! Belom report",state:"missing"} as const;
 if(shift==="off")return {text:"OFF",state:"off",detail:submitted?"✓ Sudah report (toko)":closing?"Menunggu closing (toko)":"Belom report (toko, perlu pengganti)"} as const;
 return {...status,detail:shift==="unknown"?"Jadwal belum terverifikasi":shift==="other"?"PIC tidak bertugas di toko":null};
}
