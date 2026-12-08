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
