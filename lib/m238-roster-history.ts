export const ROSTER_FIRST=28,ROSTER_LAST=48,ROSTER_COUNT=ROSTER_LAST-ROSTER_FIRST+1;
export const ROSTER_CONFIG_RANGE="Config!H28:L48";
export const ROSTER_HISTORY_RANGE="'Bobot Target M238'!A2:H120";
export const ROSTER_HISTORY_HEADER=["Roster effective date","Roster operation","Updated by","Roster before / after JSON"];
export type RosterCells=unknown[][];
export type RosterRecord={effectiveDate:string;operation:string;actor:string;before:RosterCells;after:RosterCells};
const text=(v:unknown)=>String(v??"").trim();
export function validDate(value:string){return /^20\d{2}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value+"T12:00:00Z").toISOString().slice(0,10)===value}
export const jakartaDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export function normalizeRoster(rows:unknown[][]):RosterCells{return Array.from({length:ROSTER_COUNT},(_,i)=>Array.from({length:5},(_,j)=>rows[i]?.[j]??""))}
function validCells(v:unknown):v is RosterCells{return Array.isArray(v)&&v.length===ROSTER_COUNT&&v.every(row=>Array.isArray(row)&&row.length===5&&row.every(x=>typeof x==="string"||typeof x==="number"||x===null))}
export function rosterHistory(rows:unknown[][]):RosterRecord[]{
 const out:RosterRecord[]=[];
 for(const row of rows){
  if(!row.slice(4,8).some(x=>text(x)))continue;
  const effectiveDate=text(row[4]),operation=text(row[5]),actor=text(row[6]);let snapshot;
  try{snapshot=JSON.parse(text(row[7]))}catch{throw Error("Riwayat roster tidak valid. Hubungi SPV.")}
  if(!validDate(effectiveDate)||!operation||!actor||!validCells(snapshot?.before)||!validCells(snapshot?.after))throw Error("Riwayat roster tidak valid. Hubungi SPV.");
  out.push({effectiveDate,operation,actor,before:snapshot.before,after:snapshot.after})
 }
 return out.sort((a,b)=>a.effectiveDate.localeCompare(b.effectiveDate));
}
// Historical reports keep the first recorded roster before a later mutation.
// A month filter uses the roster applicable in that month; a daily filter uses the exact date.
export function rosterBeforePeriod(records:RosterRecord[],period:string){
 const month=period.slice(0,7),exact=period.length>=10;
 return records.find(r=>(exact?r.effectiveDate:r.effectiveDate.slice(0,7))>(exact?period.slice(0,10):month))?.before;
}
export function overlayHistoricalRoster(rows:unknown[][],records:RosterRecord[],period:string,compact=false){
 const before=rosterBeforePeriod(records,period);if(!before)return rows;
 const offset=compact?0:7,base=compact||rows.length<=33?0:27,out=rows.map(r=>r.slice());
 for(let i=0;i<ROSTER_COUNT;i++){while(out.length<=base+i)out.push([]);for(let j=0;j<5;j++)out[base+i][offset+j]=before[i][j]}
 return out;
}
export function applyRosterMutations<T extends {id:string;name:string;position:string}>(people:T[],records:RosterRecord[],afterDate:string,toDate:string,create:(id:string,name:string,position:string)=>T):T[]{
 let next=people.map(p=>({...p}));
 for(const event of records.filter(e=>e.effectiveDate>afterDate&&e.effectiveDate<=toDate)){
  const oldIds=new Set(event.before.filter(r=>text(r[0]).toUpperCase()==="M238").map(r=>text(r[1])));
  const active=event.after.filter(r=>text(r[0]).toUpperCase()==="M238"&&text(r[1])&&text(r[2])&&!/ONLINE/i.test(text(r[3])));
  const ids=new Set(active.map(r=>text(r[1])));
  next=next.filter(p=>!oldIds.has(p.id)||ids.has(p.id));
  for(const r of active){const id=text(r[1]),name=text(r[2]),position=text(r[3]),index=next.findIndex(p=>p.id===id);if(index>=0)next[index]={...next[index],name,position};else if(!oldIds.has(id))next.push(create(id,name,position))}
 }
 return next;
}
