import {parseSfDailyTotal,validIntradayDate,type SfDailyTotal} from "./m238-sf-intraday-source";
type TrafficRow={date:string;traffic:number;cvr:number;invoice?:number;transaction?:number;trafficAvailable?:boolean};
type SummaryTrafficData={dailyRows?:TrafficRow[];summary:{traffic:number;cvr:number;invoice?:number;transaction?:number}};
const count=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const invoices=(row:TrafficRow)=>count(row.invoice)?row.invoice:count(row.transaction)?row.transaction:null;
export function dailyTotalsForRange(values:unknown[][],from:string,to:string,now=Date.now()){
 const result=new Map<string,SfDailyTotal>();
 if(!validIntradayDate(from)||!validIntradayDate(to)||from>to||values.length>=10000)return result;
 const grouped=new Map<string,unknown[][]>();
 for(const row of values.slice(1)){
  const date=String(row[0]??"").trim();
  if(date<from||date>to||!validIntradayDate(date)||String(row[1]??"").trim()!=="M238")continue;
  const group=grouped.get(date)??[values[0]??[]];group.push(row);grouped.set(date,group);
 }
 for(const [date,rows] of grouped){const daily=parseSfDailyTotal(rows,date,now);if(daily)result.set(date,daily)}
 return result;
}
// Overlay only traffic/conversion on the response, never mutate the cached sales.
export function mergeSummarySfTraffic<T extends SummaryTrafficData>(data:T,totals:Map<string,SfDailyTotal>){
 if(!Array.isArray(data.dailyRows)||!data.summary)return data;
 const dailyRows=data.dailyRows.map(row=>{
  const sf=totals.get(row.date),legacy=count(row.traffic)&&(row.trafficAvailable??row.traffic>0),trafficAvailable=!!sf||legacy;
  const traffic=sf?sf.traffic:legacy?row.traffic:0,invoice=invoices(row),cvrAvailable=trafficAvailable&&traffic>0&&invoice!==null;
  return {...row,traffic,cvr:cvrAvailable?invoice!/traffic*100:0,trafficAvailable,cvrAvailable,trafficSource:sf?"sf-daily":legacy?"master":"missing",cvrProvisional:!!sf&&cvrAvailable,sfPeriod:sf?.sourcePeriod??null,sfCapturedAt:sf?.capturedAt??null};
 });
 const trafficCoveredDays=dailyRows.filter(r=>r.trafficAvailable).length,trafficTotalDays=dailyRows.length;
 const covered=dailyRows.filter(r=>r.cvrAvailable),cvrCoveredDays=covered.length;
 const traffic=dailyRows.reduce((sum,r)=>sum+r.traffic,0),cvrTraffic=covered.reduce((sum,r)=>sum+r.traffic,0),cvrInvoices=covered.reduce((sum,r)=>sum+(invoices(r)??0),0);
 const cvrAvailable=cvrTraffic>0,cvrProvisional=cvrAvailable&&(cvrCoveredDays<trafficTotalDays||covered.some(r=>r.cvrProvisional));
 return {...data,dailyRows,summary:{...data.summary,traffic,cvr:cvrAvailable?cvrInvoices/cvrTraffic*100:0,trafficAvailable:trafficCoveredDays>0,cvrAvailable,cvrProvisional,trafficCoveredDays,trafficTotalDays,cvrCoveredDays}};
}
