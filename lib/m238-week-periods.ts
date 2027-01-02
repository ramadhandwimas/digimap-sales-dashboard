export type WeekPeriod={id:string;label:string;year:string;from:string;to:string};

// Calendar only: use transaction dates as identity, not the presence of a Sheet label.
export function normalizeWeekLabel(raw:unknown):string{
 const match=String(raw??"").trim().match(/^-?\s*week\s+(0?[1-9]|1[0-4])\s+q([1-4])$/i);
 return match?`Week ${Number(match[1])} Q${match[2]}`:"";
}
export function jakartaDate(now=new Date()):string{
 return new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(now);
}
export function buildWeekPeriods(dates:unknown[],labels:unknown[],stores:unknown[]):WeekPeriod[]{
 const windows=new Map<string,{period:WeekPeriod;recorded:boolean}>();
 const seenDates=new Map<unknown,string>();
 const fiscalDates=new Map<string,WeekPeriod>();
 for(let i=0;i<dates.length;i++){
  if(String(stores[i]??"").trim().toUpperCase()!=="M238")continue;
  const raw=dates[i];
  let date=seenDates.get(raw);
  if(date===undefined){
   const value=String(raw??"").trim();
   const match=value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
   const expected=match?`${match[3]}-${match[2].padStart(2,"0")}-${match[1].padStart(2,"0")}`:value.slice(0,10);
   const d=typeof raw==="number"&&raw>=36526&&raw<=73050
    ?new Date(Date.UTC(1899,11,30)+Math.floor(raw)*86400000)
    :new Date(expected+"T00:00:00Z");
   date=Number.isFinite(+d)?d.toISOString().slice(0,10):"";
   if(typeof raw!=="number"&&date!==expected)date="";
   if(seenDates.size<5000)seenDates.set(raw,date);
  }
  if(!date)continue;
  let fiscal=fiscalDates.get(date);if(!fiscal){fiscal=appleFiscalWeek(date);fiscalDates.set(date,fiscal)}
  const year=fiscal.from.slice(0,4),prior=windows.get(fiscal.from);
  const rawMatch=String(labels[i]??"").trim().match(/^-?\s*week\s+(0?[1-9]|1[0-4])\s+q([1-4])$/i);
  const recorded=Boolean(rawMatch);
  const label=rawMatch?`Week ${rawMatch[1]} Q${rawMatch[2]}`:normalizeWeekLabel(fiscal.label);
  if(!prior||(recorded&&!prior.recorded))windows.set(fiscal.from,{period:{id:`${year}:${label}`,label,year,from:fiscal.from,to:fiscal.to},recorded});
 }
 return [...windows.values()].map(x=>x.period).sort((a,b)=>a.from.localeCompare(b.from));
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

// Always expose the current fiscal week even when Data Copas has no label or sales yet.
export function calendarWeekWithLabel(iso:string,recorded:readonly WeekPeriod[]=[]):WeekPeriod{
 const fiscal=appleFiscalWeek(iso),existing=recorded.find(w=>w.from===fiscal.from&&w.to===fiscal.to&&normalizeWeekLabel(w.label)===normalizeWeekLabel(fiscal.label));
 const label=existing?.label??normalizeWeekLabel(fiscal.label);
 return {id:`${fiscal.year}:${label}`,label,year:fiscal.year,from:fiscal.from,to:fiscal.to};
}
export function weekPeriodsWithCurrent(recorded:readonly WeekPeriod[],now=jakartaDate()):WeekPeriod[]{
 const previousDate=fiscalIso(Date.parse(appleFiscalWeek(now).from)-7*fiscalDay);
 const map=new Map(recorded.map(w=>[w.from,w]));
 for(const day of [previousDate,now]){
  const w=calendarWeekWithLabel(day,recorded);map.set(w.from,w);
 }
 return [...map.values()].sort((a,b)=>a.from.localeCompare(b.from));
}
export function resolveReportWeeks(recorded:readonly WeekPeriod[],params:URLSearchParams,now=jakartaDate()){
 const available=weekPeriodsWithCurrent(recorded,now),anchor=params.get("weekStart")||now;
 const validAnchor=/^20\d{2}-\d{2}-\d{2}$/.test(anchor)&&Number.isFinite(Date.parse(anchor+"T00:00:00Z"))&&fiscalIso(Date.parse(anchor+"T00:00:00Z"))===anchor?anchor:now;
 const fiscalB=calendarWeekWithLabel(validAnchor,available);
 const fiscalA=calendarWeekWithLabel(fiscalIso(Date.parse(fiscalB.from)-7*fiscalDay),available);
 const find=(label:string,year:string)=>[...available].reverse().find(w=>normalizeWeekLabel(w.label)===normalizeWeekLabel(label)&&(!year||w.year===year));
 const explicit=(key:string)=>{const d=params.get(key)||"";return /^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&fiscalIso(Date.parse(d))===d?calendarWeekWithLabel(d,available):null};
 const b=explicit("toStart")??(params.get("to")?find(params.get("to")!,params.get("toYear")||"")??fiscalB:fiscalB);
 const a=explicit("fromStart")??(params.get("from")?find(params.get("from")!,params.get("fromYear")||"")??fiscalA:
    b.from===fiscalB.from?fiscalA:calendarWeekWithLabel(fiscalIso(Date.parse(b.from)-7*fiscalDay),available));
 return {a,b,available};
}
