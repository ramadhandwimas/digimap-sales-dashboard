// Independently verified SF Dashboard Daily totals and completed interval evidence.
// Never infer a measurement cutoff from a raw source label or browser capture timestamp.
import type {SfDailyTotal} from "./m238-sf-intraday-source";
export type IntradayTrafficInterval={from:string;to:string;traffic:number};
export type IntradayTrafficSnapshot={
 mode:"live"|"preview";
 sfDaily?:SfDailyTotal|null;
 spw:{source:"SPW";store:"M238";date:string;asOf:string;verified:boolean;distinctInvoices:number};
 sf:{source:"SF";store:"M238";date:string;asOf:string;verified:boolean;traffic:number;openingTime:string;intervals?:IntradayTrafficInterval[];trafficLY?:number|null;sourceAsOf?:string;capturedAt?:string};
};
export type IntradayReportInput={date:string;demo?:boolean;total:{invoices:number;amount?:number;target?:number;qty?:number};intradayTraffic?:IntradayTrafficSnapshot|null};
const minutes=(time:unknown)=>{
 if(typeof time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const [h,m]=time.split(":").map(Number);return h*60+m;
};
const whole=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
export function intradayTime(time:string|null){return time?time.replace(":","." )+" WIB":"—";}
export function intradayNumber(value:number|null){return value===null?"—":new Intl.NumberFormat("id-ID").format(value);}
export function intradayCvr(value:number|null){return value===null?"—":new Intl.NumberFormat("id-ID",{minimumFractionDigits:1,maximumFractionDigits:1}).format(value)+"%";}
export function evaluateIntradayTraffic(report:IntradayReportInput){
 const snap=report.intradayTraffic;
 const missing={traffic:null as number|null,cvr:null as number|null,provisionalCvr:null as number|null,invoices:whole(report.total.invoices)?report.total.invoices:null,spwAsOf:null as string|null,sfAsOf:null as string|null,trafficSource:null as "daily"|"intervals"|null,dailyPeriod:null as string|null,dailyCapturedAt:null as string|null,dailyProvenance:null as SfDailyTotal["provenance"]|null,intervalTraffic:null as number|null,intervalAsOf:null as string|null,peakPartial:false,intervals:[] as IntradayTrafficInterval[],peak:[] as IntradayTrafficInterval[],reason:"CVR menunggu update traffic SF.",intervalReason:"Rincian traffic belum tersedia."};
 if(!snap||snap.mode!==(report.demo===true?"preview":"live"))return missing;
 const {spw,sf}=snap;
 if(!spw||!sf)return missing;
 const spwValid=spw.source==="SPW"&&spw.store==="M238"&&spw.verified===true&&spw.date===report.date&&minutes(spw.asOf)!==null&&whole(spw.distinctInvoices)&&spw.distinctInvoices===report.total.invoices;
 const sfValid=sf.source==="SF"&&sf.store==="M238"&&sf.verified===true&&sf.date===report.date&&minutes(sf.asOf)!==null&&whole(sf.traffic);
 let intervals:IntradayTrafficInterval[]=[],intervalReason=missing.intervalReason,intervalsConflict=false;
 // Source total may be shown separately, but a CVR requires complete verified
 // 2-hour buckets that reconcile to the selected date/as-of total. A partial
 // or future bucket must not be treated as a full interval.
 if(sfValid&&Array.isArray(sf.intervals)&&sf.intervals.length){
  const open=minutes(sf.openingTime),end=minutes(sf.asOf),ordered=sf.intervals;
  let cursor=open,subtotal=0,valid=open!==null;
  for(const row of ordered){
   const from=minutes(row?.from),to=minutes(row?.to);
   if(from===null||to===null||cursor!==from||to-from!==120||!whole(row?.traffic)){valid=false;break;}
   subtotal+=row.traffic;cursor=to;
  }
  if(valid&&cursor===end&&subtotal===sf.traffic){intervals=ordered;intervalReason="";}
  else{intervalsConflict=true;intervalReason="Rincian 2 jam belum cocok dengan total/as-of SF.";}
 }else if(sfValid){intervalsConflict=true;}
 const daily=snap.sfDaily;
 const dailyValid=snap.mode==="live"&&!!daily&&daily.source==="StoreForce Dashboard Daily"&&daily.store==="M238"&&daily.date===report.date&&whole(daily.traffic)&&!!daily.sourcePeriod&&Number.isFinite(Date.parse(daily.capturedAt))&&(daily.provenance==="authorized direct source"||daily.provenance==="user screenshot")&&(daily.asOf===null||minutes(daily.asOf)!==null);
 const traffic=dailyValid?daily.traffic:sfValid?sf.traffic:null,invoices=missing.invoices;
 const trafficSource:"daily"|"intervals"|null=dailyValid?"daily":sfValid?"intervals":null;
 const intervalTraffic=intervals.length?intervals.reduce((sum,row)=>sum+row.traffic,0):null,intervalAsOf=sfValid?sf.asOf:null;
 const spwAsOf=spwValid?spw.asOf:null,sfAsOf=dailyValid?daily.asOf:intervalAsOf;
 const peakPartial=dailyValid&&(intervalTraffic!==traffic||!sfAsOf||sfAsOf!==intervalAsOf);
 if(peakPartial)intervalReason="Rincian slot belum mencakup total Daily SF; peak masih sementara.";
 let reason="";
 if(traffic===null)reason="CVR menunggu update traffic SF.";
 else if(!spwValid)reason="CVR menunggu konfirmasi periode SPW dengan traffic SF.";
 else if(!sfAsOf||spw.asOf!==sfAsOf)reason="CVR menunggu update traffic SF; periode SPW dan SF berbeda.";
 else if(traffic===0)reason="CVR menunggu update traffic SF (traffic masih nol).";
 else if(!dailyValid&&intervalsConflict)reason="CVR menunggu update traffic SF; rincian belum sinkron.";
 const cvr=reason||traffic===null||invoices===null?null:invoices/traffic*100;
 // Operational display uses the latest independently verified SF traffic and
 // the latest Daily Sales SPW invoice count, without pretending cutoffs match.
 // Only a fully aligned period is the official CVR; the provisional ratio must
 // never drive aligned-period insights or be labelled as verified.
 const provisionalCvr=cvr===null&&traffic!==null&&traffic>0&&invoices!==null&&(dailyValid||(!intervalsConflict&&intervals.length>0))?invoices/traffic*100:null;
 const peak=intervals.length&&Math.max(...intervals.map(r=>r.traffic))>0?intervals.filter(r=>r.traffic===Math.max(...intervals.map(s=>s.traffic))):[];
 return {traffic,cvr,provisionalCvr,invoices,spwAsOf,sfAsOf,trafficSource,dailyPeriod:dailyValid?daily.sourcePeriod:null,dailyCapturedAt:dailyValid?daily.capturedAt:null,dailyProvenance:dailyValid?daily.provenance:null,intervalTraffic,intervalAsOf,peakPartial,intervals,peak,reason,intervalReason};
}

export function intradayInsights(report:IntradayReportInput){
 const value=evaluateIntradayTraffic(report),snap=report.intradayTraffic,aligned=value.cvr!==null&&value.spwAsOf!==null&&value.sfAsOf===value.spwAsOf;
 const amount=report.total.amount,target=report.total.target,remaining=aligned?Math.max(0,(1320-(minutes(value.spwAsOf)??1320))/120):null;
 const gap=aligned&&typeof amount==="number"&&Number.isFinite(amount)&&typeof target==="number"&&Number.isFinite(target)&&target>0?Math.max(0,target-amount):null;
 const salesPerVisitor=aligned&&typeof amount==="number"&&Number.isFinite(amount)&&value.traffic!==null&&value.traffic>0?amount/value.traffic:null;
 const ly=snap?.sf.trafficLY,trafficLY=value.traffic!==null&&(!value.peakPartial)&&typeof ly==="number"&&whole(ly)?ly:null;
 return {salesPerVisitor,gap,remaining,requiredPer2h:gap!==null&&remaining!==null&&remaining>0?Math.ceil(gap/remaining):null,trafficLY,trafficGrowth:trafficLY!==null&&trafficLY>0&&value.traffic!==null?(value.traffic-trafficLY)/trafficLY*100:null};
}
