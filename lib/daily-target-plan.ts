export type PlannedTarget={amount:number;device:number;accessories:number;vas:number};
const n=(v:unknown)=>typeof v==="number"?v:Number(String(v??"").replace(/[^0-9.-]/g,""))||0;
const dayName=(date:string)=>new Intl.DateTimeFormat("id-ID",{weekday:"long",timeZone:"UTC"}).format(new Date(`${date}T00:00:00Z`)).toLowerCase();
export function allocateRupiah(total:number,weights:number[]){
 const sum=weights.reduce((a,b)=>a+Math.max(0,b),0),effective=sum?weights.map(x=>Math.max(0,x)):weights.map(()=>1),denominator=sum||weights.length;
 const exact=effective.map(w=>Math.round(total)*w/denominator),rounded=exact.map(Math.floor),order=exact.map((x,i)=>({i,f:x-rounded[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
 for(let left=Math.round(total)-rounded.reduce((a,b)=>a+b,0),i=0;i<left;i++)rounded[order[i%order.length].i]++;
 return rounded;
}
export function monthlyDailyTargets(config:unknown[][],period:string){
 const label=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(`${period}-01T00:00:00Z`)).toLowerCase(),row=config.find(r=>String(r[16]||"").trim().toLowerCase()===label);
 const monthly={amount:n(row?.[17]),device:n(row?.[18]),accessories:n(row?.[19]),vas:n(row?.[20])};
 const count=new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0)).getUTCDate(),dates=Array.from({length:count},(_,i)=>`${period}-${String(i+1).padStart(2,"0")}`);
 const raw=dates.map(date=>{const r=config.find(r=>String(r[22]||"").trim().toLowerCase()===dayName(date));return{amount:Math.max(0,n(r?.[23])),accessories:Math.max(0,n(r?.[24])),vas:Math.max(0,n(r?.[25]))}});
 if(monthly.amount<=0)return{configured:false,monthly,days:dates.map((date,i)=>({date,...raw[i],device:Math.max(0,raw[i].amount-raw[i].accessories-raw[i].vas)}))};
 if(monthly.accessories+monthly.vas>monthly.amount)throw Error(`Target ACC + VAS ${period} melebihi target Value bulanan.`);
 const amounts=allocateRupiah(monthly.amount,raw.map(r=>r.amount)),acc=allocateRupiah(monthly.accessories,raw.map(r=>r.accessories||r.amount)),vas=allocateRupiah(monthly.vas,raw.map(r=>r.vas||r.amount));
 const days=dates.map((date,i)=>({date,amount:amounts[i],accessories:acc[i],vas:vas[i],device:amounts[i]-acc[i]-vas[i]}));
 if(days.some(d=>d.device<0))throw Error(`Bobot harian ACC/VAS ${period} tidak sesuai dengan bobot Value. Periksa Config W:Z.`);
 return{configured:true,monthly:{...monthly,device:monthly.amount-monthly.accessories-monthly.vas},days};
}
export function dailyTargetFromConfig(config:unknown[][],date:string):PlannedTarget{
 const plan=monthlyDailyTargets(config,date.slice(0,7));return plan.days.find(d=>d.date===date)||{amount:0,device:0,accessories:0,vas:0};
}

// Role-based exemption is independent of the schedule and any old Config %T.
export function staffTargetExempt(position:unknown){
 const role=String(position??"").trim().toUpperCase().replace(/[\s._-]+/g,"");
 return role==="MT"||role==="MANAGEMENTTRAINEE"||role==="DW"||role==="DAILYWORKER";
}
// Compatibility for older clients/tests importing the previous predicate.
export function mtWithoutSalesTarget(position:unknown,_share?:unknown){
 return staffTargetExempt(position);
}

export const M238_DATED_TARGETS_RANGE="'Bobot Target M238'!A2:H120";
export const M238_DATED_TARGETS_START="2026-12";
export const useDatedTargetWeights=(period:string)=>/^20\d{2}-(?:0[1-9]|1[0-2])/.test(period);
export const withDatedTargetRange=(ranges:string[],period:string)=>useDatedTargetWeights(period)?[...ranges,M238_DATED_TARGETS_RANGE]:ranges;
const targetRole=(v:unknown)=>String(v??"").trim().replace(/\s+/g," ").toUpperCase();
export function effectiveM238TargetWeight(role:unknown,base:unknown,dated:unknown[][],period:string):unknown{
 if(staffTargetExempt(role))return 0;
 if(!useDatedTargetWeights(period)||period.slice(0,7)<M238_DATED_TARGETS_START)return base;
 let since="",value=base;
 for(const row of dated){
  const start=String(row[0]??"").trim(),weight=row[2];
  if(!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(start)||start>period.slice(0,7)||start<since||targetRole(row[1])!==targetRole(role)||typeof weight!=="number"||!Number.isFinite(weight)||weight<0||weight>1)continue;
  since=start;value=weight;
 }
 return value;
}
// The roster journal lives in E:H beside (not inside) the dated weight table.
function historicalStaffConfig(rows:unknown[][],dated:unknown[][],period:string,compact:boolean){
 const exact=period.length>=10,selected=period.slice(0,exact?10:7);
 const snapshots=dated.filter(r=>String(r[4]??"").slice(0,exact?10:7)>selected&&r[5]&&r[7]).sort((a,b)=>String(a[4]).localeCompare(String(b[4])));
 if(!snapshots.length)return rows;
 const before=JSON.parse(String(snapshots[0][7])).before;
 if(!Array.isArray(before)||before.length!==21||before.some(r=>!Array.isArray(r)||r.length!==5))throw Error("Riwayat roster M238 tidak valid.");
 const offset=compact?0:7,base=compact||rows.length<=33?0:27,out=rows.map(r=>r.slice());
 for(let i=0;i<21;i++){while(out.length<=base+i)out.push([]);for(let j=0;j<5;j++)out[base+i][offset+j]=before[i][j]}
 return out;
}
// Full Config rows and the compact H:L roster share the same structure at
// different offsets. Return copies only for rows whose weight was overridden.
export function withM238DatedRoster(rows:unknown[][],dated:unknown[][],period:string,compact=false){
 const offset=compact?0:7;
 const source=dated.length&&useDatedTargetWeights(period)?historicalStaffConfig(rows,dated,period,compact):rows;
 return source.map(r=>{
  if(targetRole(r[offset])!=="M238"||!r[offset+1])return r;
  const weight=r[offset+4],newWeight=effectiveM238TargetWeight(r[offset+3],weight,dated,period);
  if(newWeight===weight)return r;
  const out=r.slice();out[offset+4]=newWeight;return out;
 });
}
