import {parseSpwToNormalized,type Classification} from "./m238-fast-sales";

export const SPW_STORES=["M238","M996"] as const;
export type SpwStore=typeof SPW_STORES[number];
export const spwSheet=(store:SpwStore)=>`SPW ${store}`;
export function isSpwStore(value:string):value is SpwStore{return SPW_STORES.some(store=>store===value)}

// Source Key keeps the original POS. Store remains M238, the reporting store
// used by existing staff, focus, summary and detail readers.
export function combineSpw(snapshots:Record<SpwStore,unknown[][]>,classification:Map<string,Classification>){
 const reports=SPW_STORES.map(store=>({store,...parseSpwToNormalized(snapshots[store],classification,store)}));
 const rows=reports.flatMap(report=>report.rows.map(row=>({...row,store:"M238"})));
 return{rows,raw:SPW_STORES.flatMap(store=>snapshots[store]),unknownClassification:reports.reduce((sum,r)=>sum+r.unknownClassification,0),voucherCount:reports.reduce((sum,r)=>sum+r.voucherCount,0),voucherAmount:reports.reduce((sum,r)=>sum+r.voucherAmount,0),sources:reports.map(report=>({store:report.store,rows:report.rows.length,voucherCount:report.voucherCount,voucherAmount:report.voucherAmount,amount:report.rows.reduce((sum,row)=>sum+row.amount,0),qty:report.rows.reduce((sum,row)=>sum+row.qty,0)}))};
}


// Cumulative exports may have otherwise identical lines. Count each
// occurrence and compare only snapshots with exactly the same coverage.
export function checkSpwSnapshot(active:unknown[][], upload:unknown[][], store:SpwStore){
 if(!active.length)return null;
 const collect=(rows:unknown[][])=>{
  const dates=new Set<string>(), lines=new Map<string,number>();let count=0,qty=0,amount=0;
  parseSpwToNormalized(rows,new Map(),store,(key,date,lineQty,lineAmount)=>{
   const identity=JSON.stringify([key,lineQty,lineAmount]);
   dates.add(date);lines.set(identity,(lines.get(identity)??0)+1);
   count++;qty+=lineQty;amount+=lineAmount;
  });
  return{dates,lines,totals:{count,qty,amount}};
 };
 const before=collect(active),after=collect(upload);
 if(!after.totals.count||after.totals.count>=before.totals.count||before.dates.size!==after.dates.size)return null;
 if([...after.dates].some(date=>!before.dates.has(date)))return null;
 for(const [key,count] of after.lines)if(count>(before.lines.get(key)??0))return null;
 return{active:before.totals,upload:after.totals,dates:[...after.dates].sort()};
}

export async function spwReviewId(store:SpwStore,active:unknown[][],upload:unknown[][]){
 const bytes=new TextEncoder().encode(JSON.stringify([store,active,upload]));
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
}
