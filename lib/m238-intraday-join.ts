import type {IntradayReportInput,IntradayTrafficSnapshot} from "./m238-intraday-traffic";
import type {SfDay,SfDailyTotal} from "./m238-sf-intraday-source";
export type SpwIntradayEvidence={date:string;fingerprint:string;distinctInvoices:number;amount:number;qty:number};
export type IntradayRead={mode:"live"|"preview";date:string;sf:SfDay|null;sfDaily?:SfDailyTotal|null;spw:SpwIntradayEvidence|null;warning:string|null};
export type SpwCutoffConfirmation=SpwIntradayEvidence&{asOf:string};
export type IntradayComparableReport=IntradayReportInput&{total:{invoices:number;amount:number;qty:number;target:number}};
const sameAmount=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1;
export function evidenceMatches(report:IntradayComparableReport,evidence:SpwIntradayEvidence|null|undefined){
 return !!evidence&&report.date===evidence.date&&sameAmount(report.total.amount,evidence.amount)&&report.total.qty===evidence.qty&&report.total.invoices===evidence.distinctInvoices&&Number.isSafeInteger(evidence.distinctInvoices)&&evidence.distinctInvoices>=0;
}
const CUTOFFS=["10:00","12:00","14:00","16:00","18:00","20:00","22:00"];
export function spwCutoffOptions(date:string,now=Date.now()){
 const clock=new Date(now+7*60*60*1000).toISOString();
 return date>clock.slice(0,10)?[]:date<clock.slice(0,10)?CUTOFFS:CUTOFFS.filter(time=>time<=clock.slice(11,16));
}
export function confirmSpwCutoff(report:IntradayComparableReport,read:IntradayRead|null,asOf:string,now=Date.now()):SpwCutoffConfirmation|null{
 if(!read||read.mode!=="live"||report.demo||read.date!==report.date||!read.spw||!evidenceMatches(report,read.spw)||!spwCutoffOptions(report.date,now).includes(asOf))return null;
 return {...read.spw,asOf};
}
export function snapshotForReport(report:IntradayComparableReport,read:IntradayRead|null,confirmed:SpwCutoffConfirmation|null):IntradayTrafficSnapshot|null{
 if(!read||read.mode!=="live"||report.demo||read.date!==report.date)return null;
 const spwConfirmed=!!confirmed&&!!read.spw&&confirmed.date===report.date&&confirmed.fingerprint===read.spw.fingerprint&&confirmed.distinctInvoices===read.spw.distinctInvoices&&sameAmount(confirmed.amount,read.spw.amount)&&confirmed.qty===read.spw.qty&&evidenceMatches(report,read.spw)&&CUTOFFS.includes(confirmed.asOf);
 // Always show the latest SF period. An earlier SPW cutoff must not silently hide newer traffic.
 const buckets=read.sf?.buckets??[];
 const last=buckets.at(-1);
 const trafficLY=buckets.length&&buckets.every(b=>b.trafficLY!==null)?buckets.reduce((sum,b)=>sum+(b.trafficLY??0),0):null;
 return {mode:"live",sfDaily:read.sfDaily??null,spw:{source:"SPW",store:"M238",date:report.date,asOf:spwConfirmed?confirmed!.asOf:"",verified:spwConfirmed,distinctInvoices:read.spw?.distinctInvoices??0},
 sf:{source:"SF",store:"M238",date:report.date,asOf:last?.to??"",verified:!!last,traffic:buckets.reduce((sum,b)=>sum+b.traffic,0),openingTime:buckets[0]?.from??"",intervals:buckets.map(b=>({from:b.from,to:b.to,traffic:b.traffic})),trafficLY,sourceAsOf:last?.sourceAsOf,capturedAt:last?.capturedAt}};
}
const minute=(time:string)=>{const[h,m]=time.split(":").map(Number);return h*60+m;};
export function compatibleSlotChange(current:SpwCutoffConfirmation|null,previous:SpwCutoffConfirmation|null,snapshot:IntradayTrafficSnapshot|null){
 if(!current||!previous||!snapshot?.spw.verified||current.date!==previous.date||current.date!==snapshot.spw.date||current.asOf!==snapshot.spw.asOf||current.asOf!==snapshot.sf.asOf||minute(current.asOf)-minute(previous.asOf)!==120||current.fingerprint===previous.fingerprint)return null;
 const bucket=snapshot.sf.intervals?.find(b=>b.from===previous.asOf&&b.to===current.asOf);
 if(!bucket||current.distinctInvoices<previous.distinctInvoices||current.amount<previous.amount||current.qty<previous.qty)return null;
 const amount=current.amount-previous.amount,invoices=current.distinctInvoices-previous.distinctInvoices;
 return {from:previous.asOf,to:current.asOf,amount,invoices,traffic:bucket.traffic,salesPerVisitor:bucket.traffic>0?amount/bucket.traffic:null};
}

// Re-reading the published SF snapshot never overwrites an already verified
// same-date Daily total with missing or older evidence. It does not contact SF.
export type SfRefreshOutcome="updated"|"unchanged"|"unavailable"|"superseded";
export function reconcileSfRefresh(previous:IntradayRead|null,next:IntradayRead|null,date:string):{read:IntradayRead|null;outcome:SfRefreshOutcome}{
 const prior=previous?.mode==="live"&&previous.date===date?previous:null;
 const incoming=next?.mode==="live"&&next.date===date?next:null;
 const valid=(d:SfDailyTotal|null|undefined):d is SfDailyTotal=>!!d&&d.date===date&&d.store==="M238"&&d.source==="StoreForce Dashboard Daily"&&Number.isSafeInteger(d.traffic)&&d.traffic>=0&&!!d.sourcePeriod&&Number.isFinite(Date.parse(d.capturedAt))&&(d.provenance==="authorized direct source"||d.provenance==="user screenshot");
 const oldDaily=valid(prior?.sfDaily)?prior!.sfDaily!:null,newDaily=valid(incoming?.sfDaily)?incoming!.sfDaily!:null;
 if(!incoming)return {read:prior?{...prior,warning:"Sumber SF belum bisa diperiksa; data terakhir tetap ditampilkan."}:null,outcome:"unavailable"};
 if(!newDaily||oldDaily&&Date.parse(newDaily.capturedAt)<Date.parse(oldDaily.capturedAt)){
  return {read:{...incoming,sfDaily:oldDaily,sf:incoming.sf??prior?.sf??null,warning:oldDaily?"Total SF Daily terbaru belum tersedia; data terakhir tetap ditampilkan.":incoming.warning},outcome:"unavailable"};
 }
 const changed=!oldDaily||newDaily.capturedAt!==oldDaily.capturedAt||newDaily.traffic!==oldDaily.traffic||newDaily.sourcePeriod!==oldDaily.sourcePeriod;
 return {read:incoming,outcome:changed?"updated":"unchanged"};
}
