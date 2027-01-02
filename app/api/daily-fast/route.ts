import {rosterHistory,reconcileRosterDay,weeklyDayIndex,type RosterRecord} from "@/lib/m238-roster-history";
import {dailyTargetFromConfig} from "@/lib/daily-target-plan";
import {allocateRupiah,staffTargetExempt,withDatedTargetRange,withM238DatedRoster} from "@/lib/daily-target-plan";
import {buildTargetRecovery} from "@/lib/target-recovery";
import {loadDailyRecoveryRows} from "@/lib/m238-daily-recovery-source";
import {readExchangeState} from "@/lib/exchange-detail-store";
import {NextRequest,NextResponse} from "next/server";
import {getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {cacheFromValues,isoDate} from "@/lib/m238-fast-sales";
import {GET as fixedDailyGET} from "@/app/api/daily-fixed/route";

const SOURCE_ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0",MASTER_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk",STORE="M238",CACHE="DAILY SALES CACHE";
const s=(v:unknown)=>String(v??"").trim(),up=(v:unknown)=>s(v).toUpperCase(),n=(v:unknown)=>typeof v==="number"?v:Number(String(v??"").replace(/[^0-9.-]/g,""))||0;
const jakartaDate=new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"});
const jakartaTime=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Jakarta",hour:"2-digit",minute:"2-digit",hour12:false});
function today(){return jakartaDate.format(new Date())}
function unavailable(v:string){return/OFF|CUTI|TRAINING|MEETING|\bRO\b|SAKIT|SICK|LEAVE|^NONE$/i.test(v)}
function isSupervisor(v:string){return/SUPERVISOR|\bSPV\b/i.test(v)}
function shareValue(v:unknown){const x=n(v);return x>1?x/100:Math.max(0,x)}
function neutral(v:string){const x=up(v);if(/OFF/.test(x))return"OFF";if(/CUTI|LEAVE/.test(x))return"Cuti";if(/TRAINING/.test(x))return"Training";if(/MEETING/.test(x))return"Meeting";if(/SAKIT|SICK/.test(x))return"Sakit";if(/\bRO\b/.test(x))return"RO";return s(v)||"IN"}
const SHIFT:Record<string,{start:number;end:number}>={D047:{start:540,end:1020},D072:{start:660,end:1140},D083:{start:720,end:1200},D093:{start:780,end:1260},D103:{start:840,end:1320},D2274:{start:540,end:990},D2275:{start:720,end:1170},D2276:{start:870,end:1320}};
function nowMinutes(){const p=jakartaTime.formatToParts(new Date());return Number(p.find(x=>x.type==="hour")?.value||0)*60+Number(p.find(x=>x.type==="minute")?.value||0)}
function liveMeta(date:string,status:string,amount:number,target:number){if(unavailable(status))return{liveStatus:neutral(status),statusTone:"neutral",shiftStart:"",shiftEnd:"",shiftProgress:0,paceTarget:0};const shift=SHIFT[up(status)];if(!shift)return{liveStatus:amount>=target&&target>0?"Achieve":amount>0?"Need Push":"Belum Produktif",statusTone:amount>=target&&target>0?"green":amount>0?"yellow":"neutral",shiftStart:"",shiftEnd:"",shiftProgress:0,paceTarget:0};const hh=(v:number)=>`${String(Math.floor(v/60)).padStart(2,"0")}.${String(v%60).padStart(2,"0")}`;if(date!==today()){const ok=target>0&&amount>=target;return{liveStatus:ok?"Achieve":amount>0?"Need Push":"Belum Produktif",statusTone:ok?"green":amount>0?"yellow":"red",shiftStart:hh(shift.start),shiftEnd:hh(shift.end),shiftProgress:1,paceTarget:target}}const now=nowMinutes();if(now<shift.start)return{liveStatus:"Belum Masuk Shift",statusTone:"neutral",shiftStart:hh(shift.start),shiftEnd:hh(shift.end),shiftProgress:0,paceTarget:0};const elapsed=Math.min(Math.max(0,now-shift.start),shift.end-shift.start),progress=Math.min(1,elapsed/(shift.end-shift.start)),pace=target*progress;if(target>0&&amount>=pace)return{liveStatus:"Achieve",statusTone:"green",shiftStart:hh(shift.start),shiftEnd:hh(shift.end),shiftProgress:progress,paceTarget:pace};if(amount>0)return{liveStatus:"Need Push",statusTone:"yellow",shiftStart:hh(shift.start),shiftEnd:hh(shift.end),shiftProgress:progress,paceTarget:pace};return{liveStatus:elapsed<120?"Belum Produktif":"Need Push",statusTone:elapsed<120?"neutral":"yellow",shiftStart:hh(shift.start),shiftEnd:hh(shift.end),shiftProgress:progress,paceTarget:pace}}

type StaffBase={id:string;name:string;position:string;share:number;status:string;configShare?:number};
type VisibilityStaff={configShare?:unknown;id?:unknown;name?:unknown;share?:unknown;status?:unknown;position?:unknown;amount?:unknown;qty?:unknown;invoices?:unknown;accessories?:unknown;vas?:unknown};
function hasSales(p:VisibilityStaff){return [p.amount,p.qty,p.invoices,p.accessories,p.vas].some(v=>n(v)!==0)}
const MONTHS:Record<string,number>={JANUARI:1,FEBRUARI:2,MARET:3,APRIL:4,MEI:5,JUNI:6,JULI:7,AGUSTUS:8,SEPTEMBER:9,OKTOBER:10,NOVEMBER:11,DESEMBER:12};
function monthFromRow(r:unknown[]){for(const c of r.slice(0,3)){const m=MONTHS[up(c)];if(m)return m}return 0}function pad(v:number){return String(v).padStart(2,"0")}
function carry(r:unknown[],idx:number){const value=up(r[3+idx]);if(value)return value;for(let i=idx-1;i>=0;i--){const prev=up(r[3+i]);if(!prev)continue;if(/TRAINING|MEETING|CUTI|SAKIT|SICK|LEAVE|\bRO\b/.test(prev))return prev;break}return"IN"}
async function scheduleFor(date:string,email:string,key:string,cacheRows:ReturnType<typeof cacheFromValues>[],sourceRows?:unknown[][],history:RosterRecord[]=[]):Promise<{staff:StaffBase[];found:boolean}>{const weekly=sourceRows??(await getSheetRanges(MASTER_ID,["'Schedule weekly'!A1:J600"],email,key))[0];const nameToId=new Map(cacheRows.map(r=>[up(r.name),r.id]));for(let r=0;r<weekly.length-2;r++){const month=monthFromRow(weekly[r]);if(!month)continue;const days=weekly[r].slice(3,10).map(v=>n(v)).filter(v=>v>0&&v<=31);if(days.length!==7)continue;const di=weeklyDayIndex(date,month,days,Number(weekly[r].slice(0,3).find(v=>/^20\d{2}$/.test(s(v))))||undefined);if(di<0)continue;let h=r+1;if(up(weekly[h]?.[1])!=="NAME"&&up(weekly[h]?.[0])!=="NIK")h=r+2;if(up(weekly[h]?.[1])!=="NAME"&&up(weekly[h]?.[0])!=="NIK")continue;const staff:StaffBase[]=[];for(let i=h+1;i<Math.min(weekly.length,h+24);i++){const row=weekly[i],name=s(row?.[1]);if(!name)continue;const first=up(row?.[0]);if(/^D0\d{2}|FULL|OFF|CUTI/.test(first)||/^D0\d{2}|FULL|OFF|CUTI/.test(up(name)))break;const position=s(row?.[2])||"Sales Assistant";let id=s(row?.[0]);if(!/^\d{6,10}$/.test(id))id=nameToId.get(up(name))||"";if(id)staff.push({id,name,position,share:0,status:carry(row,di)})}if(staff.length)return{staff:reconcileRosterDay(staff,history,date,(id,name,position,status)=>({id,name,position,status,share:0})),found:true}}return{staff:[],found:false}}
// Reconcile ALL scheduled staff, not only sellers returned by the live source.
// The live source controls monetary results; roster and target come from the
// same authoritative schedule/config used by the cache path.
async function filterFallbackToSchedule(staff:unknown,date:string,email:string,key:string,cacheRows:ReturnType<typeof cacheFromValues>[],history:RosterRecord[],config:unknown[][],total:{target?:unknown;accTarget?:unknown;vasTarget?:unknown},fresh=false){
 if(!Array.isArray(staff))return [];
 const weekly=fresh?(await getSheetRangesFresh(MASTER_ID,["'Schedule weekly'!A1:J600"],email,key))[0]:undefined;
 const schedule=await scheduleFor(date,email,key,cacheRows,weekly,history),byId=new Map<string,Record<string,any>>(),byName=new Map<string,Record<string,any>>();
 for(const entry of staff){if(!entry||typeof entry!=="object")continue;const p=entry as Record<string,any>;if(s(p.id))byId.set(s(p.id),p);else if(s(p.name))byName.set(up(p.name),p)}
 const shareById=new Map<string,number>(),shareByName=new Map<string,number>(),traineeIds=new Set<string>(),traineeNames=new Set<string>();
 for(const r of config.slice(27,55)){if(up(r[7])!==STORE||!s(r[8])||!s(r[9])||isSupervisor(s(r[10])))continue;const sh=shareValue(r[11]);shareById.set(s(r[8]),sh);shareByName.set(up(r[9]),sh);if(staffTargetExempt(r[10])){traineeIds.add(s(r[8]));traineeNames.add(up(r[9]))}}
 const planned=dailyTargetFromConfig(config,date);
 const target={amount:total.target==null?planned.amount:n(total.target),accessories:total.accTarget==null?planned.accessories:n(total.accTarget),vas:total.vasTarget==null?planned.vas:n(total.vasTarget)};
 const scheduled=schedule.staff.filter(p=>!isSupervisor(p.position)).map(p=>({...p,configShare:staffTargetExempt(p.position)||traineeIds.has(p.id)||traineeNames.has(up(p.name))?0:shareById.get(p.id)??shareByName.get(up(p.name))??0}));
 const withoutTarget=(p:StaffBase)=>traineeIds.has(p.id)||traineeNames.has(up(p.name))||staffTargetExempt(p.position);
 const active=scheduled.filter(p=>!unavailable(p.status)&&!withoutTarget(p)),configured=active.filter(p=>(p.configShare||0)>0),fallbackWeight=configured.length?configured.reduce((a,p)=>a+(p.configShare||0),0)/configured.length:1;
 const weights=active.map(p=>(p.configShare||0)>0?p.configShare||0:fallbackWeight),sum=weights.reduce((a,v)=>a+v,0);
 const rounded=active.length?{amount:allocateRupiah(target.amount,weights),accessories:allocateRupiah(target.accessories,weights),vas:allocateRupiah(target.vas,weights)}:null;
 const byTarget=new Map(active.map((p,i)=>[p.id,{share:sum?weights[i]/sum:0,targets:{amount:rounded!.amount[i],accessories:rounded!.accessories[i],vas:rounded!.vas[i]}}]));
 const zero={amount:0,device:0,accessories:0,vas:0,qty:0,invoices:0,upt:0,atv:0,lob:{iphone:0,mac:0,ipad:0,watch:0,airpods:0},vasDetail:{qoala:{qty:0,value:0},telkomsel:{qty:0,value:0},xl:{qty:0,value:0},indosat:{qty:0,value:0}}};
 const emptyTarget={amount:0,accessories:0,vas:0};
 const matched=new Set<Record<string,any>>();
 const rows=scheduled.flatMap(p=>{
  const seller=byId.get(p.id)||byName.get(up(p.name));if(seller)matched.add(seller);
  const off=unavailable(p.status),noTarget=withoutTarget(p);
  if(off&&!hasSales(seller||{}))return [];
  const allocation=byTarget.get(p.id),targets=allocation?.targets||emptyTarget;
  return [{...zero,...seller,id:p.id,name:p.name,position:p.position,status:p.status,configShare:p.configShare,share:allocation?.share||0,targets,scheduledForSales:!off&&!noTarget,...liveMeta(date,p.status,n(seller?.amount),targets.amount),...(noTarget?{liveStatus:"Tanpa target",statusTone:"neutral"}:{})}];
 });
 // Preserve transaction owners who are off roster, including online and
 // transferred staff. They receive no target and never inherit another NIK.
 const extra=[...byId.values(),...byName.values()].filter(p=>!matched.has(p)&&!isSupervisor(s(p.position))&&hasSales(p)).map(p=>{
  const status=/ONLINE/i.test(s(p.position))||/DIGIMAP|MAPEMALL/i.test(s(p.name))?"ONLINE":"EXTRA";
  return {...p,status,share:0,configShare:0,targets:emptyTarget,scheduledForSales:false,...liveMeta(date,status,n(p.amount),0),...(p.liveStatus==="Tanpa target"||traineeIds.has(s(p.id))||traineeNames.has(up(p.name))||staffTargetExempt(p.position)?{liveStatus:"Tanpa target",statusTone:"neutral"}:{})};
 });
 return [...rows,...extra];
}


function fallbackAllocation(staff:{targets?:{amount?:unknown};share?:unknown}[],total:{target?:unknown}={}){
 const allocated=staff.reduce((sum,p)=>sum+n(p.targets?.amount),0);
 return {allocated,balance:total.target==null?0:n(total.target)-allocated,shareTotal:staff.reduce((sum,p)=>sum+n(p.share),0)};
}
async function baseGET(req:NextRequest,date:string,fresh:boolean,email:string,key:string,exchangePromise:ReturnType<typeof readExchangeState>,configPromise:Promise<unknown[][]>,historyPromise:Promise<RosterRecord[]>){
 // Both resources are independent. Do not make the usual cache path wait to
 // start reading the roster while Sheets confirms exchange state.
 const liveRequest=()=>{const url=req.nextUrl.clone();url.searchParams.set("refresh","1");return new NextRequest(url,{headers:req.headers})};
 // A normal refresh reads the snapshot that Upload SPW just committed.
 // Rebuilding from the source is reserved for a forced rebuild, exchange,
 // or an absent/invalid snapshot.
 const readCommitted=req.nextUrl.searchParams.get("share")==="1"||req.nextUrl.searchParams.get("refresh")==="1";

 const readSnapshot=readCommitted?getSheetRangesFresh:getSheetRanges;
 const snapshot=fresh?null:readSnapshot(MASTER_ID,[`'${CACHE}'!A2:Z20000`,"'Schedule weekly'!A1:J600"],email,key).then(rows=>({rows,error:null}),error=>({rows:null,error}));
 const [exchange,history,liveConfig]=await Promise.all([exchangePromise,historyPromise,configPromise]),fallbackRequest=readCommitted||history.length?liveRequest():req,exchangeDate=exchange.details.some(r=>r[3]==="CONFIRMED"&&r[5]===date)||exchange.legacy.length>0;
 if(fresh||exchangeDate){const live=await fixedDailyGET(liveRequest()),json=await live.json();const staff=await filterFallbackToSchedule(json.staff,date,email,key,[],history,liveConfig,json.total||{},readCommitted||fresh);return NextResponse.json({...json,staff,targetAllocation:fallbackAllocation(staff,json.total),fastSource:"fixed-refresh-schedule",validationStatus:"LIVE_REFRESH",dataSource:"daily-fixed",warning:null,scheduleSource:"MASTER DATA M238 → Schedule weekly",fastUpdatedAt:new Date().toISOString()},{status:live.status,headers:{"cache-control":"no-store"}})}
 try{
  const [snapshotResult,config]=await Promise.all([snapshot,configPromise]);
  if(!snapshotResult?.rows)throw snapshotResult?.error??new Error("Daily cache tidak tersedia.");
  const [cacheRaw=[],weekly=[]]=snapshotResult.rows,cleared=cacheRaw.some(r=>up(r[25])==="CLEARED"),fast=cacheRaw.filter(r=>isoDate(r[0])===date).map(cacheFromValues).filter(r=>r.store===STORE);
  if(!fast.length&&!cleared){const fallback=await fixedDailyGET(fallbackRequest),json=await fallback.json(),staff=await filterFallbackToSchedule(json.staff,date,email,key,[],history,liveConfig,json.total||{},readCommitted||fresh);return NextResponse.json({...json,staff,targetAllocation:fallbackAllocation(staff,json.total),fastSource:"fixed-fallback-schedule",validationStatus:"NO_CACHE",dataSource:"daily-fixed",scheduleSource:"MASTER DATA M238 → Schedule weekly",warning:"Daily Sales cache belum tersedia; menggunakan live fallback dengan roster Schedule weekly."},{status:fallback.status,headers:{"cache-control":"no-store"}})}
  const hasMismatch=fast.some(r=>r.validation==="MISMATCH");
  if(hasMismatch){console.warn("Fast processing mismatch detected",date);const fallback=await fixedDailyGET(fallbackRequest),json=await fallback.json(),staff=await filterFallbackToSchedule(json.staff,date,email,key,fast,history,liveConfig,json.total||{},readCommitted||fresh);return NextResponse.json({...json,staff,targetAllocation:fallbackAllocation(staff,json.total),fastSource:"fixed-mismatch-schedule",fastWarning:"Fast processing mismatch detected",validationStatus:"MISMATCH",dataSource:"daily-fixed",scheduleSource:"MASTER DATA M238 → Schedule weekly",warning:"Cache terdeteksi MISMATCH; live fallback tetap memakai roster Schedule weekly."},{status:fallback.status,headers:{"cache-control":"no-store"}})}
  const scheduleResult=await scheduleFor(date,email,key,fast,weekly,history),shareById=new Map<string,number>(),shareByName=new Map<string,number>(),traineeIds=new Set<string>(),traineeNames=new Set<string>();
  for(const r of config.slice(27,55)){if(up(r[7])!==STORE||!s(r[8])||!s(r[9])||isSupervisor(s(r[10])))continue;const sh=shareValue(r[11]);shareById.set(s(r[8]),sh);shareByName.set(up(r[9]),sh);if(staffTargetExempt(r[10])){traineeIds.add(s(r[8]));traineeNames.add(up(r[9]))}}
  const target=dailyTargetFromConfig(config,date);
  const scheduled=scheduleResult.staff.filter(p=>!isSupervisor(p.position)).map(p=>({...p,configShare:staffTargetExempt(p.position)||traineeIds.has(p.id)||traineeNames.has(up(p.name))?0:shareById.get(p.id)??shareByName.get(up(p.name))??0})),withoutTarget=(p:StaffBase)=>traineeIds.has(p.id)||traineeNames.has(up(p.name))||staffTargetExempt(p.position),active=scheduled.filter(p=>!unavailable(p.status)&&!withoutTarget(p)),configured=active.filter(p=>(p.configShare||0)>0),fallbackWeight=configured.length?configured.reduce((a,p)=>a+(p.configShare||0),0)/configured.length:1,weightById=new Map(active.map(p=>[p.id,(p.configShare||0)>0?(p.configShare||0):fallbackWeight])),sumWeight=[...weightById.values()].reduce((a,v)=>a+v,0),withShares=scheduled.map(p=>({...p,share:!unavailable(p.status)&&sumWeight>0?(weightById.get(p.id)||0)/sumWeight:0})),fastById=new Map(fast.map(r=>[r.id,r]));
  const make=(p:StaffBase)=>{const c=fastById.get(p.id),targets={amount:target.amount*p.share,accessories:target.accessories*p.share,vas:target.vas*p.share},base={...p,amount:c?.amount||0,accessories:c?.accessories||0,vas:c?.vas||0,qty:c?.qty||0,invoices:c?.invoices||0,upt:c?.upt||0,atv:c?.atv||0,targets,lob:{iphone:c?.iphone||0,mac:c?.mac||0,ipad:c?.ipad||0,watch:c?.watch||0,airpods:c?.airpods||0},vasDetail:{qoala:{qty:c?.qoalaQty||0,value:c?.qoalaValue||0},telkomsel:{qty:c?.telkomselQty||0,value:c?.telkomselValue||0},xl:{qty:c?.xlQty||0,value:c?.xlValue||0},indosat:{qty:c?.indosatQty||0,value:c?.indosatValue||0}}};return{...base,...liveMeta(date,p.status,base.amount,targets.amount),...(withoutTarget(p)?{liveStatus:"Tanpa target",statusTone:"neutral"}:{})}};
  const visibleScheduled=withShares.filter(p=>(!unavailable(p.status)&&(p.share>0||withoutTarget(p)))||hasSales(fastById.get(p.id)||{})),scheduledIds=new Set(withShares.map(p=>p.id));
  const extraStaff:StaffBase[]=fast.filter(r=>r.id&&!scheduledIds.has(r.id)&&hasSales(r)).map(r=>({id:r.id,name:r.name||r.id,position:"Sales (non-schedule)",share:0,status:"EXTRA"}));
  const staff=[...visibleScheduled.map(p=>({...make(p),scheduledForSales:!unavailable(p.status)&&!withoutTarget(p)})),...extraStaff.map(p=>({...make(p),scheduledForSales:false}))];
  const sumRows=(rows:typeof fast)=>rows.reduce((a,r)=>({amount:a.amount+r.amount,accessories:a.accessories+r.accessories,vas:a.vas+r.vas,qty:a.qty+r.qty,invoices:a.invoices+r.invoices}),{amount:0,accessories:0,vas:0,qty:0,invoices:0});
  const total=sumRows(fast),visibleIds=new Set(staff.map(p=>p.id)),visibleRows=fast.filter(r=>visibleIds.has(r.id)),unassignedRows=fast.filter(r=>!visibleIds.has(r.id)),visibleStaffTotal=sumRows(visibleRows),unassignedTotal=sumRows(unassignedRows),unassignedStaff=[...new Map(unassignedRows.filter(r=>r.id).map(r=>[r.id,{id:r.id,name:r.name||r.id}])).values()],nonMatch=fast.map(r=>r.validation).find(v=>v&&v!=="MATCH")||"",validationStatus=cleared?"CLEARED":nonMatch||"MATCH",warning=cleared?"Menunggu upload SPW baru":nonMatch?`Cache berstatus ${nonMatch}; angka ditampilkan dengan warning sampai audit selesai.`:null;
  const reconciliation={balanced:Math.abs(total.amount-(visibleStaffTotal.amount+unassignedTotal.amount))<1&&total.qty===visibleStaffTotal.qty+unassignedTotal.qty,store:total,visibleStaff:visibleStaffTotal,unassigned:{...unassignedTotal,staffCount:unassignedStaff.length,staff:unassignedStaff},formula:"store = visibleStaff + unassigned",source:"DAILY SALES CACHE + Schedule weekly visible roster"};
  return NextResponse.json({date,staff,total:{...total,target:target.amount,accTarget:target.accessories,vasTarget:target.vas,upt:total.invoices?total.qty/total.invoices:0},reconciliation,snapshotLocked:date<=today(),targetSnapshotLocked:date<=today(),salesSnapshotLocked:!cleared,scheduleSource:scheduleResult.found?"MASTER DATA M238 → Schedule weekly":"MASTER DATA M238 → Schedule weekly (not found)",scheduleRemark:scheduleResult.found?"Staff in-charge hanya berasal dari roster Schedule weekly tanggal terpilih.":"Schedule weekly tanggal ini belum ditemukan; roster staff tidak memakai fallback lama.",targetSource:"Config Q:U monthly target × Config W:Z weekday weights + Config L28:L staff share",storage:"MASTER DATA M238 → DAILY SALES CACHE",fastSource:cleared?"cleared":"primary",fastWarning:warning||undefined,validationStatus,dataSource:cleared?"cleared":"DAILY SALES CACHE",warning,fastUpdatedAt:fast[0]?.updatedAt},{headers:{"cache-control":"no-store"}})
 }catch(e){console.error("daily-fast",e);const fallback=await fixedDailyGET(fallbackRequest),json=await fallback.json();try{const staff=await filterFallbackToSchedule(json.staff,date,email,key,[],history,liveConfig,json.total||{},readCommitted||fresh);return NextResponse.json({...json,staff,targetAllocation:fallbackAllocation(staff,json.total),fastSource:"fixed-error-schedule",validationStatus:"CACHE_ERROR",dataSource:"daily-fixed",scheduleSource:"MASTER DATA M238 → Schedule weekly",warning:"Daily Sales cache gagal dibaca; live fallback tetap memakai roster Schedule weekly."},{status:fallback.status,headers:{"cache-control":"no-store"}})}catch(scheduleError){console.error("daily-fast schedule fallback",scheduleError);return NextResponse.json({...json,staff:[],fastSource:"fixed-error-no-roster",validationStatus:"CACHE_ERROR",dataSource:"daily-fixed",warning:"Roster Schedule weekly gagal dibaca; daftar staff disembunyikan agar tidak menampilkan staff yang salah."},{status:fallback.status,headers:{"cache-control":"no-store"}})}}
}
export async function GET(req:NextRequest){
 const current=today(),date=req.nextUrl.searchParams.get("date")||current,fresh=req.nextUrl.searchParams.get("fresh")==="1";
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return NextResponse.json({error:"Koneksi Google Sheets belum tersedia"},{status:503});
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return NextResponse.json({error:"Tanggal Sales tidak valid."},{status:400});
 const freshRoster=fresh||req.nextUrl.searchParams.get("share")==="1"||req.nextUrl.searchParams.get("refresh")==="1";
 const exchange=readExchangeState({email,key},{report:true}),rosterRead=(freshRoster?getSheetRangesFresh:getSheetRanges)(SOURCE_ID,withDatedTargetRange(["Config!A1:AZ120"],date),email,key);
 const config=rosterRead.then(([rows=[],dated=[]])=>withM238DatedRoster(rows,dated,date)),history=rosterRead.then(([,dated=[]])=>rosterHistory(dated));
 void config.catch(()=>{});void history.catch(()=>{});
 const recoveryTask=date===current?Promise.all([config,loadDailyRecoveryRows(email,key,date,exchange)]).then(([cfg,rows])=>buildTargetRecovery(cfg,rows,date),()=>null):null;
 let response:Response;
 try{response=await baseGET(req,date,fresh,email,key,exchange,config,history)}
 catch{return NextResponse.json({error:"Data Daily Sales belum berhasil diverifikasi. Coba lagi."},{status:503,headers:{"cache-control":"no-store"}})}
 if(!recoveryTask||!response.ok)return response;
 const data=await response.json();
 try{
  const recovery=await recoveryTask;
  if(!recovery)throw new Error("Target recovery tidak dapat dibaca.");
  data.targetRecovery=recovery;
  const day=recovery.days.find(p=>p.date===date);
  if(recovery.status==="READY"&&day){
   const active=(data.staff||[]).filter((p:any)=>!unavailable(s(p.status))&&!staffTargetExempt(p.position)&&!/SUPERVISOR|\bSPV\b|ONLINE/i.test(s(p.position))&&Number(p.share)>0),weights=active.map((p:any)=>Number(p.share));
   if(active.length){
    const device=allocateRupiah(day.target.device,weights),acc=allocateRupiah(day.target.accessories,weights),vas=allocateRupiah(day.target.vas,weights),allocated=new Map<string,{device:number;accessories:number;vas:number;amount:number}>(active.map((p:any,i:number)=>[s(p.id),{device:device[i],accessories:acc[i],vas:vas[i],amount:device[i]+acc[i]+vas[i]}]));
    data.staff=data.staff.map((p:any)=>{const targets=allocated.get(s(p.id));return targets?{...p,targets,...liveMeta(date,s(p.status),n(p.amount),targets.amount)}:p});
   }
   data.baselineTarget=day.base;data.total={...data.total,target:day.target.amount,accTarget:day.target.accessories,vasTarget:day.target.vas};
   data.targetSource="Target bulanan Config + gap setelah cutoff, dibagi ke sisa hari sesuai bobot dan schedule staff";
   if(data.targetAllocation){const allocated=(data.staff||[]).reduce((sum:number,p:any)=>sum+n(p.targets?.amount),0);data.targetAllocation={...data.targetAllocation,allocated,balance:day.target.amount-allocated}}
  }
 }catch{data.targetRecoveryWarning="Rencana pengejaran belum tersedia. Target awal tetap ditampilkan."}
 return NextResponse.json(data,{headers:{"cache-control":"no-store"}});
}

