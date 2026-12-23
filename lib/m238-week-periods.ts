export type WeekPeriod={id:string;label:string;year:string;from:string;to:string};

// Calendar only: no amounts, staff identities, exchange state, or report aggregation.
export function buildWeekPeriods(dates:unknown[],labels:unknown[],stores:unknown[]){
 const byWeek=new Map<string,{label:string;year:string;first:string}>();
 const seenDates=new Map<unknown,string>();
 const seenLabels=new Map<unknown,string>();
 let priorRawDate:unknown,priorRawLabel:unknown;
 for(let i=0;i<dates.length;i++){
  if(stores[i]!=="M238"&&String(stores[i]??"").trim().toUpperCase()!=="M238")continue;
  const raw=dates[i],rawLabel=labels[i];
  if(raw===priorRawDate&&rawLabel===priorRawLabel)continue;
  priorRawDate=raw;priorRawLabel=rawLabel;
  let label=seenLabels.get(rawLabel);
  if(label===undefined){
   const match=String(rawLabel??"").trim().match(/^-?\s*week\s+(0?[1-9]|1[0-4])\s+q([1-4])$/i);
   label=match?`Week ${match[1]} Q${match[2]}`:"";
   if(seenLabels.size<256)seenLabels.set(rawLabel,label);
  }
  if(!label)continue;
  let date=seenDates.get(raw);
  if(date===undefined){
   const value=String(raw??"").trim();
   const match=value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
   const d=typeof raw==="number"&&raw>=36526&&raw<=73050
    ?new Date(Date.UTC(1899,11,30)+Math.floor(raw)*86400000)
    :new Date((match?`${match[3]}-${match[2].padStart(2,"0")}-${match[1].padStart(2,"0")}`:value.slice(0,10))+"T00:00:00Z");
   date=Number.isFinite(+d)?d.toISOString().slice(0,10):"";
   if(seenDates.size<5000)seenDates.set(raw,date);
  }
  if(!date)continue;
  const year=date.slice(0,4),id=`${year}:${label}`,prior=byWeek.get(id);
  if(!prior||date<prior.first)byWeek.set(id,{label,year,first:date});
 }
 const periods:WeekPeriod[]=[];
 const windows=new Set<string>();
 for(const {label,year,first} of [...byWeek.values()].sort((a,b)=>a.first.localeCompare(b.first))){
  const anchor=new Date(first+"T00:00:00Z"),start=+anchor-anchor.getUTCDay()*86400000;
  const from=new Date(start).toISOString().slice(0,10),to=new Date(start+6*86400000).toISOString().slice(0,10);
  // The same fiscal week can start in December and end in January.
  const windowKey=`${from}:${label}`;if(windows.has(windowKey))continue;
  windows.add(windowKey);periods.push({id:`${year}:${label}`,label,year,from,to});
 }
 return periods;
}

// Apple's fiscal year begins on the Sunday after the last Saturday in
// September. A 53-week year has its extra week in Q1.
// Reference: https://investor.apple.com/faq/ (FY 2027: 27 Sep 2026–25 Sep 2027).
const fiscalDay=86400000;
const fiscalIso=(n:number)=>new Date(n).toISOString().slice(0,10);
const fiscalEnd=(year:number)=>{const last=Date.UTC(year,8,30);return last-((new Date(last).getUTCDay()+1)%7)*fiscalDay};
export function appleFiscalWeek(iso:string):WeekPeriod{
 const date=Date.parse(iso+"T00:00:00Z");
 if(!Number.isFinite(date))throw Error("Tanggal Apple Week tidak valid.");
 const year=new Date(date).getUTCFullYear();
 const fiscalYear=date>fiscalEnd(year)?year+1:year;
 const beginning=fiscalEnd(fiscalYear-1)+fiscalDay;
 const weeksInYear=(fiscalEnd(fiscalYear)-beginning+fiscalDay)/(7*fiscalDay);
 const index=Math.floor((date-beginning)/(7*fiscalDay)),firstQuarter=weeksInYear===53?14:13;
 const quarter=index<firstQuarter?1:2+Math.floor((index-firstQuarter)/13);
 const number=index<firstQuarter?index+1:(index-firstQuarter)%13+1;
 const from=fiscalIso(beginning+index*7*fiscalDay),to=fiscalIso(beginning+(index*7+6)*fiscalDay);
 const label=`Week ${String(number).padStart(2,"0")} Q${quarter}`;
 return {id:from+":"+label,label,year:from.slice(0,4),from,to};
}
export function appleWeeksInMonth(period:string,recorded:readonly WeekPeriod[]=[]):WeekPeriod[]{
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(period))return [];
 const end=Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0);
 const first=appleFiscalWeek(period+"-01");
 const out:WeekPeriod[]=[];
 for(let d=Date.parse(first.from);d<=end;d+=7*fiscalDay){
  const fiscal=appleFiscalWeek(fiscalIso(d));
  // Real labels from Data Copas take precedence for the same complete window.
  const existing=recorded.find(w=>w.from===fiscal.from&&w.to===fiscal.to);
  out.push(existing??fiscal);
 }
 return out;
}
export function appleWeekOption(w:WeekPeriod){
 const fmt=(d:string,withMonth=true)=>new Date(d+"T00:00:00Z").toLocaleDateString("id-ID",{day:"numeric",...(withMonth?{month:"short" as const}:{}),timeZone:"UTC"});
 return `${w.label} · ${fmt(w.from,w.from.slice(0,7)!==w.to.slice(0,7))}–${fmt(w.to)}`;
}
