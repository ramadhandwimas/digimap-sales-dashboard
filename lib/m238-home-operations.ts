export type HomeDataStatus={snapshotAt:string|null;spwDate:string|null;cutoffDate:string|null};
export type HomeQueueSummary={date:string;checkedAt:string;waiting:number;checking:number;oldest:{number:string;createdAt:string}|null;scope:"store"|"own"};
export type FocusStaff={id:string;name:string;scheduledForSales?:boolean;position?:string;status?:string;liveStatus?:string;amount:number;device?:number;accessories:number;vas:number;targets?:{amount:number;device?:number;accessories:number;vas:number}};
export type FocusDaily={date:string;staff:FocusStaff[];validationStatus?:string;fastSource?:string;fastUpdatedAt?:string;warning?:string|null;fastWarning?:string;targetRecoveryWarning?:string;reconciliation?:{balanced?:boolean};scheduleSource?:string;scheduleRemark?:string};
export const jakartaDay=(date=new Date())=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
export function dataStatusTone(status:HomeDataStatus|undefined,day:string,now:number,failed:boolean,refreshing:boolean){
 if(refreshing)return "Memeriksa";
 if(failed||!status||!status.snapshotAt||!Number.isFinite(Date.parse(status.snapshotAt)))return "Belum terverifikasi";
 const yesterday=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
 if(now-Date.parse(status.snapshotAt)>360000||(!status.cutoffDate||status.cutoffDate<yesterday)||(!status.spwDate||status.spwDate!==day)&&status.cutoffDate!==day)return "Perlu dicek";
 // A timestamp and dates confirm source availability, not a complete audit.
 return "Data terbaca";
}
export function dailyFocus(data:FocusDaily,day:string){
 if(data.date!==day||!Array.isArray(data.staff)||data.reconciliation?.balanced===false||/not found|gagal dibaca|belum ditemukan/i.test((data.scheduleSource||"")+" "+(data.scheduleRemark||""))||/CLEARED|MISMATCH|CACHE_ERROR|PENDING_CLASSIFICATION|NO_CACHE/i.test(data.validationStatus||""))return null;
 const rows=[];
 for(const staff of data.staff){
  if(staff.scheduledForSales!==true||/SUPERVISOR|\bSPV\b|ONLINE|CASHIER|KASIR/i.test(staff.position||"")||/OFF|CUTI|TRAINING|MEETING|\bRO\b|SAKIT|SICK|LEAVE/i.test(staff.status||"")||staff.liveStatus==="Belum Masuk Shift"||staff.liveStatus==="Tanpa target")continue;
  const t=staff.targets;
  if(!t||!Number.isFinite(t.amount)||t.amount<=0||!Number.isFinite(t.accessories)||!Number.isFinite(t.vas))continue;
  const targetDevice=t.device??(t.amount-t.accessories-t.vas);
  // For a classified primary snapshot Device is the remainder; never infer
  // from a snapshot marked missing, unclassified or mismatched.
  const device=staff.device??(data.fastSource==="primary"&&/^(MATCH|PENDING_AUDIT)$/.test(data.validationStatus||"")?staff.amount-staff.accessories-staff.vas:NaN);
  const categories=[{label:"Device",target:targetDevice,actual:device},{label:"ACC",target:t.accessories,actual:staff.accessories},{label:"VAS",target:t.vas,actual:staff.vas}]
    .filter(x=>Number.isFinite(x.target)&&x.target>0&&Number.isFinite(x.actual)&&x.actual<x.target)
    .map(x=>({...x,achievement:x.actual/x.target*100,gap:Math.max(0,Math.round(x.target-x.actual))})).sort((a,b)=>a.achievement-b.achievement||b.gap-a.gap);
  if(categories[0])rows.push({id:staff.id,name:staff.name,...categories[0],categories});
 }
 return rows.sort((a,b)=>a.achievement-b.achievement||b.gap-a.gap).slice(0,3);
}
export function queueSummary(orders:{number:string;status:string;createdAt:string}[],date:string,checkedAt:string,scope:"store"|"own"):HomeQueueSummary{
 const waiting=orders.filter(o=>o.status==="waiting");
 const oldest=waiting.filter(o=>Number.isFinite(Date.parse(o.createdAt))).sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt))[0];
 return {date,checkedAt,scope,waiting:waiting.length,checking:orders.filter(o=>o.status==="checking").length,oldest:oldest?{number:oldest.number,createdAt:oldest.createdAt}:null};
}
