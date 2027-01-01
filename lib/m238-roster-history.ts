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


// Schedule identities, unlike sales, can follow a roster slot after a recorded
// replacement. Resolve the event on the selected day, never from the current name.
export type RosterShift={id:string;name:string;position:string;status:string};
const rosterPeople=(rows:RosterCells)=>rows.filter(r=>text(r[0]).toUpperCase()==="M238"&&text(r[1])&&text(r[2])&&!/ONLINE/i.test(text(r[3]))&&!/(DIGIMAP|MAPEMALL)/i.test(text(r[2]).replace(/[^A-Z0-9]/gi,"")));
const rosterIds=(rows:RosterCells)=>new Set(rosterPeople(rows).map(r=>text(r[1])));
export function reconcileRosterDay<T extends RosterShift>(people:T[],records:RosterRecord[],date:string,create:(id:string,name:string,position:string,status:string)=>T,includeNewFrom?:string):T[]{
 if(!records.length)return people;
 let next=people.map(p=>({...p}));
 const effective=records.filter(r=>r.effectiveDate<=date);
 for(const event of effective){
  const before=rosterIds(event.before),after=rosterIds(event.after);
  // Only a genuine replacement in the same Config row carries that slot's
  // existing shift. An unrelated new hire receives no inferred attendance.
  for(let i=0;i<event.before.length;i++){
   const oldId=text(event.before[i][1]),row=event.after[i],newId=text(row?.[1]);
   if(!before.has(oldId)||after.has(oldId)||!after.has(newId)||before.has(newId))continue;
   const old=next.find(p=>p.id===oldId);
   const incoming=next.findIndex(p=>p.id===newId);
   if(old&&incoming<0)next.push(create(newId,text(row[2]),text(row[3]),old.status));
   else if(old&&incoming>=0&&!next[incoming].status&&old.status)next[incoming]={...next[incoming],status:old.status};
  }
  next=next.filter(p=>!before.has(p.id)||after.has(p.id));
  if(includeNewFrom&&event.effectiveDate>=includeNewFrom){
   for(const row of rosterPeople(event.after)){
    const id=text(row[1]);
    if(!before.has(id)&&!next.some(p=>p.id===id))next.push(create(id,text(row[2]),text(row[3]),""));
   }
  }
 }
 // The journal also protects days before a future mutation when a weekly
 // sheet has already been refreshed. Unmanaged/manual DWs remain untouched.
 const applicable=records.find(r=>r.effectiveDate>date)?.before??effective[effective.length-1]?.after;
 if(!applicable)return next;
 const known=new Set(records.flatMap(r=>[...rosterIds(r.before),...rosterIds(r.after)]));
 const active=new Map(rosterPeople(applicable).map(r=>[text(r[1]),r]));
 next=next.filter(p=>!known.has(p.id)||active.has(p.id)).map(p=>{
  const row=active.get(p.id);
  return row?{...p,name:text(row[2]),position:text(row[3])}:p;
 });
 // Prevent duplicate active IDs if an imported sheet has an old and new row.
 const seen=new Set<string>();
 return next.filter(p=>!p.id||(!seen.has(p.id)&&(seen.add(p.id),true)));
}
type WeekPerson={uid:string;id:string;name:string;position:string;shifts:string[]};
type RosterWeek={start:string;people:WeekPerson[]};
export function reconcileRosterWeek<T extends RosterWeek>(week:T,records:RosterRecord[],includeNewFrom=week.start):T{
 if(!records.length)return week;
 const byKey=new Map<string,WeekPerson>();
 const create=(id:string,name:string,position:string,status:string)=>({uid:id,id,name,position,status});
 for(let i=0;i<7;i++){
  const d=new Date(week.start+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+i);
  const day=d.toISOString().slice(0,10),rows=reconcileRosterDay(week.people.map(p=>({uid:p.uid,id:p.id,name:p.name,position:p.position,status:p.shifts[i]??""})),records,day,create,includeNewFrom);
  for(const row of rows){
   const key=row.id||row.uid;
   const p=byKey.get(key)??{uid:row.uid,id:row.id,name:row.name,position:row.position,shifts:Array(7).fill("NONE")};
   p.name=row.name;p.position=row.position;p.shifts[i]=row.status;
   byKey.set(key,p);
  }
 }
 return {...week,people:[...byKey.values()]};
}

// Weekly headers name the START month (e.g. December 28–January 3).
// Use actual UTC calendar arithmetic so the two readers agree across year-end.
export function weeklyDayIndex(date:string,month:number,days:number[],explicitYear?:number){
 if(!month||days.length!==7||!days.includes(Number(date.slice(8))))return -1;
 const year=Number(date.slice(0,4));
 for(const startYear of explicitYear?[explicitYear]:[year-1,year,year+1]){
  const start=new Date(Date.UTC(startYear,month-1,days[0],12));
  if(start.getUTCMonth()!==month-1)continue;
  const columns=days.map((_,i)=>{const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);return d});
  if(!columns.every((d,i)=>d.getUTCDate()===days[i]))continue;
  const found=columns.findIndex(d=>d.toISOString().slice(0,10)===date);
  if(found>=0)return found;
 }
 return -1;
}
