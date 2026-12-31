import {createHash} from "node:crypto";
import {ROSTER_FIRST,ROSTER_COUNT,normalizeRoster,validDate,rosterHistory,type RosterCells} from "./m238-roster-history";
import {effectiveM238TargetWeight} from "./daily-target-plan";
const clean=(v:unknown)=>String(v??"").trim();
const roleKey=(v:unknown)=>clean(v).replace(/\s+/g," ").toUpperCase();
const fixed=(r:unknown[])=>/SUPERVISOR|\bSPV\b|ONLINE/i.test(clean(r[3]));
const blank=(r:unknown[])=>r.every(v=>clean(v)==="");
const rawWeight=(x:unknown)=>typeof x==="number"?x:Number(clean(x).replace("%","").replace(",","."))/(clean(x).endsWith("%")?100:1);
export type StaffRow={row:number;id:string;name:string;position:string;share:number;locked:boolean};
export type StaffDraft={row:number;id:string;name:string;position:string};
export function rosterRevision(rows:RosterCells){return createHash("sha256").update(JSON.stringify(normalizeRoster(rows))).digest("hex")}
export function rosterState(rows:RosterCells,dated:unknown[][],period:string){
 const normalized=normalizeRoster(rows),roles=new Map<string,{position:string;share:number}>();
 const members:StaffRow[]=[],emptyRows:number[]=[];
 for(let i=0;i<ROSTER_COUNT;i++){
  const r=normalized[i],row=ROSTER_FIRST+i;
  if(blank(r)){emptyRows.push(row);continue}
  if(roleKey(r[0])!=="M238"||!clean(r[1])||!clean(r[2])||!clean(r[3]))throw Error("Area roster berisi data tidak dikenal. Config tidak diubah.");
  const share=rawWeight(effectiveM238TargetWeight(r[3],r[4],dated,period));if(!Number.isFinite(share)||share<0||share>1)throw Error("Bobot target Config tidak valid.");
  members.push({row,id:clean(r[1]),name:clean(r[2]),position:clean(r[3]),share,locked:fixed(r)});
  if(!fixed(r)){const key=roleKey(r[3]),old=roles.get(key);if(old&&Math.abs(old.share-share)>1e-7)throw Error("Bobot posisi tidak konsisten. Hubungi SPV.");roles.set(key,{position:clean(r[3]),share})}
 }
 return {members,emptyRows,roles:[...roles.values()],revision:rosterRevision(normalized),shareTotal:members.filter(m=>!m.locked).reduce((a,m)=>a+m.share,0)};
}
export function planRoster(rows:RosterCells,dated:unknown[][],draft:unknown,revision:string,effectiveDate:string,today:string){
 const before=normalizeRoster(rows),current=rosterState(before,dated,effectiveDate);
 if(current.revision!==revision)throw Error("Roster sudah berubah. Muat ulang sebelum menyimpan.");
 if(!validDate(effectiveDate)||effectiveDate<today||Date.parse(effectiveDate)-Date.parse(today)>31*86400000)throw Error("Tanggal berlaku harus hari ini sampai 31 hari ke depan.");
 const history=rosterHistory(dated);if(history.some(r=>r.effectiveDate>effectiveDate))throw Error("Ada mutasi yang dijadwalkan setelah tanggal ini. Gunakan tanggal yang sama atau lebih baru.");
 if(!Array.isArray(draft)||draft.length>ROSTER_COUNT)throw Error("Daftar staff tidak valid.");
 const available=new Set([...current.emptyRows,...current.members.filter(m=>!m.locked).map(m=>m.row)]),positions=new Map(current.roles.map(r=>[roleKey(r.position),r]));
 const usedRows=new Set<number>(),ids=new Set(current.members.filter(m=>m.locked).map(m=>m.id)),after=before.map(r=>r.slice());
 for(const row of available)after[row-ROSTER_FIRST]=["","","","",""];
 for(const value of draft){
  const r=value as StaffDraft;if(!r||!Number.isInteger(r.row)||!available.has(r.row)||usedRows.has(r.row))throw Error("Baris staff tidak valid.");
  const id=clean(r.id),name=clean(r.name),position=positions.get(roleKey(r.position));
  if(!/^\d{6,10}$/.test(id)||!name||name.length>100||/[\r\n\u0000-\u001f]/.test(name)||!position)throw Error("Isi NIK 6–10 digit, nama, dan posisi yang tersedia.");
  if(ids.has(id))throw Error("NIK tidak boleh terdaftar dua kali.");ids.add(id);usedRows.add(r.row);
  const original=before[r.row-ROSTER_FIRST],sameRole=roleKey(original[3])===roleKey(position.position);
  // Retain original numeric/text representation when its identity is unchanged.
  after[r.row-ROSTER_FIRST]=[original[0]||"M238",clean(original[1])===id?original[1]:typeof original[1]==="number"&&!id.startsWith("0")?Number(id):id,clean(original[2])===name?original[2]:name,sameRole?original[3]:position.position,sameRole?original[4]:position.share];
 }
 const next=rosterState(after,dated,effectiveDate);
 if(Math.abs(next.shareTotal-1)>1e-7)throw Error("Total bobot target staff harus 100%. Seimbangkan susunan posisi sebelum menyimpan.");
 const changed=after.flatMap((r,i)=>JSON.stringify(r)===JSON.stringify(before[i])?[]:[ROSTER_FIRST+i]);
 if(!changed.length)throw Error("Tidak ada perubahan roster.");
 return {before,after,changed,revision:next.revision,state:next};
}
