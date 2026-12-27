import type {IntradayReportInput,IntradayTrafficSnapshot} from "./m238-intraday-traffic";
import type {SfDay} from "./m238-sf-intraday-source";
export type SpwIntradayEvidence={date:string;fingerprint:string;distinctInvoices:number;amount:number;qty:number};
export type IntradayRead={mode:"live"|"preview";date:string;sf:SfDay|null;spw:SpwIntradayEvidence|null;warning:string|null};
export type SpwCutoffConfirmation=SpwIntradayEvidence&{asOf:string};
export type IntradayComparableReport=IntradayReportInput&{total:{invoices:number;amount:number;qty:number;target:number}};
const sameAmount=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1;
export function evidenceMatches(report:IntradayComparableReport,evidence:SpwIntradayEvidence|null|undefined){
 return !!evidence&&report.date===evidence.date&&sameAmount(report.total.amount,evidence.amount)&&report.total.qty===evidence.qty&&report.total.invoices===evidence.distinctInvoices&&Number.isSafeInteger(evidence.distinctInvoices)&&evidence.distinctInvoices>=0;
}
export function confirmSpwCutoff(report:IntradayComparableReport,read:IntradayRead|null,asOf:string):SpwCutoffConfirmation|null{
 if(!read||read.mode!=="live"||report.demo||read.date!==report.date||!read.spw||!evidenceMatches(report,read.spw)||!read.sf?.buckets.some(b=>b.to===asOf))return null;
 return {...read.spw,asOf};
}
export function snapshotForReport(report:IntradayComparableReport,read:IntradayRead|null,confirmed:SpwCutoffConfirmation|null):IntradayTrafficSnapshot|null{
 if(!read||read.mode!=="live"||report.demo||read.date!==report.date||!read.sf?.buckets.length)return null;
 const spwConfirmed=!!confirmed&&!!read.spw&&confirmed.date===report.date&&confirmed.fingerprint===read.spw.fingerprint&&confirmed.distinctInvoices===read.spw.distinctInvoices&&sameAmount(confirmed.amount,read.spw.amount)&&confirmed.qty===read.spw.qty&&evidenceMatches(report,read.spw)&&read.sf.buckets.some(b=>b.to===confirmed.asOf);
 const buckets=spwConfirmed?read.sf.buckets.filter(b=>b.to<=confirmed!.asOf):read.sf.buckets;
 const last=buckets.at(-1)!;
 const trafficLY=buckets.every(b=>b.trafficLY!==null)?buckets.reduce((sum,b)=>sum+(b.trafficLY??0),0):null;
 return {mode:"live",spw:{source:"SPW",store:"M238",date:report.date,asOf:spwConfirmed?confirmed!.asOf:"",verified:spwConfirmed,distinctInvoices:read.spw?.distinctInvoices??0},
 sf:{source:"SF",store:"M238",date:report.date,asOf:last.to,verified:true,traffic:buckets.reduce((sum,b)=>sum+b.traffic,0),openingTime:buckets[0].from,intervals:buckets.map(b=>({from:b.from,to:b.to,traffic:b.traffic})),trafficLY,sourceAsOf:last.sourceAsOf,capturedAt:last.capturedAt}};
}
const minute=(time:string)=>{const[h,m]=time.split(":").map(Number);return h*60+m;};
export function compatibleSlotChange(current:SpwCutoffConfirmation|null,previous:SpwCutoffConfirmation|null,snapshot:IntradayTrafficSnapshot|null){
 if(!current||!previous||!snapshot?.spw.verified||current.date!==previous.date||current.date!==snapshot.spw.date||current.asOf!==snapshot.spw.asOf||minute(current.asOf)-minute(previous.asOf)!==120||current.fingerprint===previous.fingerprint)return null;
 const bucket=snapshot.sf.intervals?.find(b=>b.from===previous.asOf&&b.to===current.asOf);
 if(!bucket||current.distinctInvoices<previous.distinctInvoices||current.amount<previous.amount||current.qty<previous.qty)return null;
 const amount=current.amount-previous.amount,invoices=current.distinctInvoices-previous.distinctInvoices;
 return {from:previous.asOf,to:current.asOf,amount,invoices,traffic:bucket.traffic,salesPerVisitor:bucket.traffic>0?amount/bucket.traffic:null};
}
