import {monthlyDailyTargets} from "./daily-target-plan";
export type ComparisonMode="ytd"|"month"|"full-year";
export type ComparisonFilter={current:number;previous:number;mode:ComparisonMode;month:number};
export type ComparisonWindow={from:string;to:string|null;available:boolean};
export type ComparisonMetric={label:string;format:"money"|"count"|"decimal"|"percent";current:number|null;previous:number|null;growth:number|null;coverage?:string};
export type ComparisonMetadata={mode:ComparisonMode;current:ComparisonWindow;previous:ComparisonWindow;requestedMonth:number;ready:boolean;complete:boolean;throughMonth:number;metrics:ComparisonMetric[]};
export type ComparisonSale={date:string;amount:number;qty:number;invoice:string;kind:string;lob:string};
const LOBS=["iPhone","iPad","Mac","Apple Watch","AirPods","Other Device"];
const pad=(v:number)=>String(v).padStart(2,"0");
const dec=(year:number,month:number,day:number)=>[year,pad(month),pad(day)].join("-");
const endDay=(y:number,m:number)=>new Date(Date.UTC(y,m,0)).getUTCDate();
const monthEnd=(y:number,m:number)=>dec(y,m,endDay(y,m));
const minDate=(...d:string[])=>d.sort()[0];
export const previousCalendarDate=(date:string)=>new Date(Date.parse(date+"T00:00:00Z")-86400000).toISOString().slice(0,10);
const validYear=(y:number)=>Number.isInteger(y)&&y>=2025&&y<=2099;
export function defaultComparison(period:string):ComparisonFilter{const year=Number(period.slice(0,4));const current=validYear(year)?Math.max(2026,year):2026;return{current,previous:current-1,mode:"ytd",month:Number(period.slice(5,7))||1}}
export function parseComparison(period:string,params:URLSearchParams):ComparisonFilter|null{
 const d=defaultComparison(period),c=params.get("compareYear"),p=params.get("againstYear"),m=params.get("compareMonth"),v=params.get("compareMode");
 const current=c===null?d.current:Number(c),previous=p===null?(current-1):Number(p),month=m===null?d.month:Number(m),mode=v===null?"ytd":v;
 if(!validYear(current)||!validYear(previous)||previous>=current||!Number.isInteger(month)||month<1||month>12||!(mode==="ytd"||mode==="month"||mode==="full-year"))return null;
 return{current,previous,month,mode};
}
export function compareQuery(filter:ComparisonFilter){return new URLSearchParams({compareYear:String(filter.current),againstYear:String(filter.previous),compareMode:filter.mode,compareMonth:String(filter.month)}).toString()}
export function comparisonDateLabel(date:string|null){return date?new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z")):"Belum ada cut-off"}
export function comparisonRangeLabel(w:ComparisonWindow){return w.to?comparisonDateLabel(w.from)+" – "+comparisonDateLabel(w.to):"Belum ada cut-off"}
export function comparisonModeLabel(mode:ComparisonMode){return mode==="month"?"Bulanan":mode==="full-year"?"Full Year":"YTD"}
const growth=(v:number|null,b:number|null)=>v!==null&&b!==null&&b!==0?(v-b)/b*100:null;
const diff=(v:number|null,b:number|null)=>v!==null&&b!==null?v-b:null;
const latest=(sales:ComparisonSale[],year:number,max:string)=>sales.reduce((last,r)=>r.date.startsWith(year+"-")&&r.date<=max&&r.date>last?r.date:last,"");
const counterpart=(date:string,year:number)=>{const m=Number(date.slice(5,7));return dec(year,m,date===monthEnd(Number(date.slice(0,4)),m)?endDay(year,m):Math.min(Number(date.slice(8,10)),endDay(year,m)))};
function dateRange(from:string,to:string|null){if(!to||to<from)return[];return Array.from({length:Math.floor((Date.parse(to)-Date.parse(from))/86400000)+1},(_,i)=>new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10))}
function summarize(sales:ComparisonSale[],window:ComparisonWindow){const rows=window.to?sales.filter(r=>r.date>=window.from&&r.date<=window.to!):[],out={amount:0,qty:0,device:0,deviceQty:0,accessories:0,vas:0,invoices:0,lobs:Object.fromEntries(LOBS.map(l=>[l,{amount:0,qty:0}]))};const invoices=new Set<string>();for(const r of rows){out.amount+=r.amount;out.qty+=r.qty;if(r.invoice)invoices.add(r.date+"|"+r.invoice);if(r.kind==="device"){out.device+=r.amount;out.deviceQty+=r.qty;const l=out.lobs[r.lob]??(out.lobs[r.lob]={amount:0,qty:0});l.amount+=r.amount;l.qty+=r.qty}else if(r.kind==="accessories")out.accessories+=r.amount;else if(r.kind==="vas")out.vas+=r.amount;}out.invoices=invoices.size;return out}
function paired<T extends {amount:number;qty:number}>(a:T,b:T,ready:boolean){return{amount2025:a.amount,amount2026:ready?b.amount:null,qty2025:a.qty,qty2026:ready?b.qty:null,diff:ready?b.amount-a.amount:null,growth:ready?growth(b.amount,a.amount):null,qtyDiff:ready?b.qty-a.qty:null,qtyGrowth:ready?growth(b.qty,a.qty):null}}
export function buildOverviewComparison(sales:ComparisonSale[],filter:ComparisonFilter,today:string,config:unknown[][],traffic:Map<string,number>){
 const {current,previous,month,mode}=filter,closed=previousCalendarDate(today),monthFrom=mode==="month"?month:1,monthTo=mode==="full-year"?12:month;
 const fromCurrent=dec(current,monthFrom,1),fromPrevious=dec(previous,monthFrom,1),requestedEnd=monthEnd(current,monthTo),lastCurrent=latest(sales,current,minDate(closed,requestedEnd)),lastPrevious=latest(sales,previous,closed);
 // Data Copas contains completed cut-offs only. Never include today's SPW or infer a cut-off from calendar time alone.
 const cEnd=lastCurrent?minDate(lastCurrent,closed,requestedEnd):"",currentTo=cEnd>=fromCurrent?cEnd:null;
 const pEnd=currentTo?counterpart(currentTo,previous):null;
 const hasSales=(from:string,to:string|null)=>!!to&&sales.some(row=>row.date>=from&&row.date<=to);
 const currentWindow:ComparisonWindow={from:fromCurrent,to:currentTo,available:hasSales(fromCurrent,currentTo)},previousWindow:ComparisonWindow={from:fromPrevious,to:pEnd,available:!!pEnd&&lastPrevious>=pEnd&&hasSales(fromPrevious,pEnd)};
 const ready=currentWindow.available&&previousWindow.available,throughMonth=currentTo?Number(currentTo.slice(5,7)):0;
 const compare=Array.from({length:12},(_,i)=>{const m=i+1,cFrom=dec(current,m,1),pFrom=dec(previous,m,1),cTo=currentTo&&m>=monthFrom&&m<=monthTo&&cFrom<=currentTo?minDate(currentTo,monthEnd(current,m)):null,pTo=cTo?counterpart(cTo,previous):null;
  const started=!!cTo&&!!pTo&&lastPrevious>=pTo&&hasSales(cFrom,cTo)&&hasSales(pFrom,pTo);const a=summarize(sales,{from:pFrom,to:started?pTo:null,available:started}),b=summarize(sales,{from:cFrom,to:cTo,available:!!cTo});
  const lobs=Object.keys({...a.lobs,...b.lobs}).map(lob=>({lob,...paired(a.lobs[lob]??{amount:0,qty:0},b.lobs[lob]??{amount:0,qty:0},started)}));return{month:m,period2025:pFrom.slice(0,7),period2026:cFrom.slice(0,7),...paired(a,b,started),device2025:a.device,device2026:started?b.device:null,deviceQty2025:a.deviceQty,deviceQty2026:started?b.deviceQty:null,deviceDiff:started?b.device-a.device:null,deviceGrowth:started?growth(b.device,a.device):null,deviceQtyDiff:started?b.deviceQty-a.deviceQty:null,deviceQtyGrowth:started?growth(b.deviceQty,a.deviceQty):null,lobs,started,throughCurrent:cTo,throughPrevious:pTo};});
 const a=summarize(sales,{...previousWindow,to:previousWindow.available?pEnd:null}),b=summarize(sales,currentWindow),p=(v:number)=>previousWindow.available?v:null,c=(v:number)=>currentWindow.available?v:null;
 const lobs=LOBS.slice(0,5).map(lob=>{const x=a.lobs[lob],y=b.lobs[lob];return{lob,amount2025:x.amount,amount2026:y.amount,qty2025:x.qty,qty2026:y.qty,diff:y.amount-x.amount,growth:ready?growth(y.amount,x.amount):null,qtyDiff:y.qty-x.qty,qtyGrowth:ready?growth(y.qty,x.qty):null}});
 const totals={amount2025:a.amount,amount2026:b.amount,qty2025:a.qty,qty2026:b.qty,diff:ready?b.amount-a.amount:0,growth:ready?growth(b.amount,a.amount):null,qtyDiff:ready?b.qty-a.qty:0,qtyGrowth:ready?growth(b.qty,a.qty):null,device2025:a.device,device2026:b.device,deviceQty2025:a.deviceQty,deviceQty2026:b.deviceQty,deviceDiff:b.device-a.device,deviceGrowth:ready?growth(b.device,a.device):null,deviceQtyDiff:b.deviceQty-a.deviceQty,deviceQtyGrowth:ready?growth(b.deviceQty,a.deviceQty):null,lobs,throughMonth};
 const plans=new Map<string,ReturnType<typeof monthlyDailyTargets>>();
 const targetFor=(w:ComparisonWindow)=>{if(!w.available)return null;let total=0;for(const date of dateRange(w.from,w.to)){const period=date.slice(0,7);try{if(!plans.has(period))plans.set(period,monthlyDailyTargets(config,period));const plan=plans.get(period)!;if(!plan.configured)return null;total+=plan.days.find(d=>d.date===date)?.amount??0}catch{return null}}return total>0?total:null};
 const trafficFor=(w:ComparisonWindow)=>{const dates=dateRange(w.from,w.to),valid=dates.filter(d=>traffic.has(d));return{value:w.available&&dates.length&&valid.length===dates.length?valid.reduce((n,d)=>n+traffic.get(d)!,0):null,covered:valid.length,days:dates.length}};
 const ta=trafficFor(previousWindow),tb=trafficFor(currentWindow),targetA=targetFor(previousWindow),targetB=targetFor(currentWindow),ratio=(n:number,d:number|null)=>d!==null&&d>0?n/d*100:null;
 const metric=(label:string,format:ComparisonMetric["format"],cur:number|null,prev:number|null,coverage?:string):ComparisonMetric=>({label,format,current:cur,previous:prev,growth:format==="percent"?diff(cur,prev):growth(cur,prev),...(coverage?{coverage}:{})});
 const coverage="Traffic tersedia "+tb.covered+"/"+tb.days+" hari ("+current+") · "+ta.covered+"/"+ta.days+" hari ("+previous+")";
 const metrics=[metric("Total Sales","money",c(b.amount),p(a.amount)),metric("Qty","count",c(b.qty),p(a.qty)),metric("Device","money",c(b.device),p(a.device)),metric("Qty Device","count",c(b.deviceQty),p(a.deviceQty)),metric("Accessories","money",c(b.accessories),p(a.accessories)),metric("VAS","money",c(b.vas),p(a.vas)),metric("Invoice","count",c(b.invoices),p(a.invoices)),metric("UPT","decimal",b.invoices?c(b.qty/b.invoices):null,a.invoices?p(a.qty/a.invoices):null),metric("Traffic","count",tb.value,ta.value,coverage),metric("CVR","percent",ratio(b.invoices,tb.value),ratio(a.invoices,ta.value),coverage),metric("Target Value","money",targetB,targetA),metric("Achievement","percent",ratio(b.amount,targetB),ratio(a.amount,targetA)),metric("AR ACC","percent",currentWindow.available?ratio(b.accessories,b.amount):null,previousWindow.available?ratio(a.accessories,a.amount):null),metric("AR VAS","percent",currentWindow.available?ratio(b.vas,b.amount):null,previousWindow.available?ratio(a.vas,a.amount):null)];
 const comparison:ComparisonMetadata={mode,current:currentWindow,previous:previousWindow,requestedMonth:month,ready,complete:ready&&currentTo===requestedEnd,throughMonth,metrics};
 return{compareYears:{previous,current},compare,ytd:totals,comparison,lfl:compare[month-1]??null};
}
