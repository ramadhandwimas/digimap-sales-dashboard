import {parseSpwToNormalized,isSpwVoucher,type SpwVoucherLine} from "./m238-fast-sales";
import {appleFiscalWeek} from "./m238-week-periods";
import {copasDate,invoiceFingerprint} from "./copas-invoices";

const clean=(v:unknown)=>String(v??"").trim().toUpperCase();
const scope=(r:unknown[])=>`${copasDate(r[0])}|${clean(r[15])}`;
const sum=(rows:unknown[][],i:number)=>rows.reduce((s,r)=>s+Number(r[i]),0);
const fail=()=>{throw new Error("SPW terbaru dan RAW/Data Copas belum cocok. Tidak ada transaksi yang ditambahkan. Cek data sumber sebelum Cut Off.")};
// The normalized cache aggregates repeated invoice/article lines. Re-expand the
// original, store-scoped SPW snapshot so the existing occurrence-based Cut Off
// never treats a legitimate repeated item as an already-booked transaction.
export function expandActiveSpwForCutoff(normalized:unknown[][],spw238:unknown[][],spw996:unknown[][],onVoucher?:(row:SpwVoucherLine)=>void,onEstimatedQty?:(row:unknown[])=>void){
 const groups=new Map<string,unknown[]>();
 for(const r of normalized){
  if(!r.some(v=>String(v??"").trim()))continue;
  const d=copasDate(r[0]),store=clean(r[15]),key=String(r[16]??"");
  if(!d||!['M238','M996'].includes(store)||!clean(r[1])||!clean(r[3])||!clean(r[4])||!Number.isFinite(Number(r[7]))||!Number.isFinite(Number(r[8]))||key!==`${store}|${d}|${String(r[3]).trim()}|${clean(r[4])}|${String(r[1]).trim()}`||groups.has(key))fail();
  groups.set(key,r);
 }
 const collect=(legacy=false)=>{
  const expanded=new Map<string,unknown[][]>();
  for(const [store,raw] of [["M238",spw238],["M996",spw996]] as const){
   const parsed=parseSpwToNormalized(raw,new Map(),store,(key,date,qty,amount,qtyUncertain)=>{
    const r=groups.get(key);if(!r)return fail();
    const cells=r.slice(0,16);cells[0]=date;cells[7]=qty;cells[8]=amount;cells[14]=appleFiscalWeek(date).label;cells[15]=store;cells[16]="Digimap";if(!legacy&&qtyUncertain)onEstimatedQty?.(cells);
    const list=expanded.get(key)??[];list.push(cells);expanded.set(key,list);
   },legacy);
   if(!legacy)parsed.vouchers.forEach(row=>onVoucher?.(row));
  }
  return expanded;
 };
 const matches=(expanded:Map<string,unknown[][]>,exact:boolean)=>{
  if(exact&&expanded.size!==groups.size)return false;
  for(const [key,rows] of expanded){const r=groups.get(key)!;if(sum(rows,7)!==Number(r[7])||Math.abs(sum(rows,8)-Number(r[8]))>=.01)return false}
  return true;
 };
 const expanded=collect();
 // Old normalized snapshots can contain invoice IDs masquerading as voucher
 // articles. Accept them only after validating the entire old parser output.
 // The returned rows always come from the corrected parser.
 if(!matches(expanded,false)||(!matches(expanded,true)&&!matches(collect(true),true)))fail();
 return [...expanded.values()].flat();
}

export const isCutoffVoucher=(row:unknown[])=>isSpwVoucher(row[4],[row[5],row[6],row[9],row[10],row[12]].join(" "));
const totals=(rows:unknown[][])=>({count:rows.length,qty:sum(rows,7),amount:sum(rows,8)});
function unmatched(reference:unknown[][],candidate:unknown[][]){
 const counts=new Map<string,number>();
 for(const row of reference){const key=invoiceFingerprint(row);counts.set(key,(counts.get(key)||0)+1)}
 return candidate.filter(row=>{const key=invoiceFingerprint(row),count=counts.get(key)||0;if(!count)return true;counts.set(key,count-1);return false});
}
// SPW contains price, invoice and amount, not a native quantity field. If its
// ratio fallback was uncertain, use already-booked Qty ONLY when both historical
// sources agree on the exact single occurrence (including staff, date, store,
// invoice, article, and nominal). This is a comparison-only adjustment: never
// edits Data Copas, never changes a new line, and refuses ambiguous duplicates.
export type CutoffQtyReconciled={date:string;store:string;invoice:string;article:string;description:string;spwQty:number;recordedQty:number;amount:number};
export function reconcileBookedSpwQty(active:unknown[][],legacy:unknown[][],booked:unknown[][],uncertain:ReadonlySet<unknown[]>,excluded:(date:string,invoice:string)=>boolean){
 const identity=(r:unknown[])=>{const copy=r.slice();copy[7]=0;return invoiceFingerprint(copy)};
 const groups=(rows:unknown[][])=>{const map=new Map<string,unknown[][]>();for(const r of rows){const k=identity(r),list=map.get(k)??[];list.push(r);map.set(k,list)}return map};
 const a=groups(active),l=groups(legacy),b=groups(booked),reconciled:CutoffQtyReconciled[]=[];
 const rows=active.map(r=>{
  const qty=Number(r[7]),amount=Number(r[8]),date=copasDate(r[0]),invoice=String(r[3]??"").trim(),article=String(r[4]??"").trim(),store=clean(r[15]);
  if(!uncertain.has(r)||!date||!invoice||!article||!clean(r[1])||!store||!Number.isSafeInteger(qty)||qty<=0||!Number.isFinite(amount)||amount<=0||excluded(date,invoice))return r;
  const key=identity(r),old=l.get(key),saved=b.get(key);
  if(a.get(key)?.length!==1||old?.length!==1||saved?.length!==1)return r;
  const recordedQty=Number(saved[0][7]);
  if(!Number.isSafeInteger(recordedQty)||recordedQty<=0||recordedQty>100||recordedQty===qty||recordedQty!==Number(old[0][7]))return r;
  const adjusted=r.slice();adjusted[7]=recordedQty;
  reconciled.push({date,store,invoice,article,description:String(r[5]??""),spwQty:qty,recordedQty,amount});
  return adjusted;
 });
 return {rows,reconciled};
}
export type CutoffReviewLine={invoice:string;article:string;description:string;staffId:string;qty:number;amount:number;occurrences:number};
function reviewLines(rows:unknown[][]){
 const map=new Map<string,CutoffReviewLine>();
 for(const row of rows){const key=invoiceFingerprint(row),prior=map.get(key);if(prior){prior.occurrences++;continue}map.set(key,{invoice:String(row[3]??"").trim(),article:String(row[4]??"").trim(),description:String(row[5]??"").trim(),staffId:String(row[1]??"").trim(),qty:Number(row[7]),amount:Number(row[8]),occurrences:1})}
 const all=[...map.values()];return {rows:all.slice(0,150),omitted:Math.max(0,all.length-150)};
}
export type CutoffReviewGroup=ReturnType<typeof reviewLines>;
export type CutoffDifference={lineReview?:{spwVsCopas:CutoffReviewGroup;copas:CutoffReviewGroup;spwVsRaw:CutoffReviewGroup;raw:CutoffReviewGroup};date:string;store:string;spw:ReturnType<typeof totals>;copas:ReturnType<typeof totals>;raw:ReturnType<typeof totals>;deltaAmount:number;copasOnly:ReturnType<typeof totals>;spwOnly:ReturnType<typeof totals>;rawOnly:ReturnType<typeof totals>};
export class CutoffConflictError extends Error{
 constructor(public differences:CutoffDifference[]){super("SPW terbaru dan RAW/Data Copas belum cocok. Tidak ada transaksi yang ditambahkan. Cek rincian selisih per tanggal.")}
}
function findDifferences(active:unknown[][],legacy:unknown[][],booked:unknown[][],coveredScopes:Set<string>){
 const grouped=(rows:unknown[][])=>{const map=new Map<string,unknown[][]>();for(const row of rows){const k=scope(row),list=map.get(k)??[];list.push(row);map.set(k,list)}return map};
 const a=grouped(active),l=grouped(legacy),b=grouped(booked),result:CutoffDifference[]=[];
 for(const key of coveredScopes){
  const spw=a.get(key)??[],raw=l.get(key)??[],copas=b.get(key)??[],copasOnly=unmatched(spw,copas),rawOnly=unmatched(spw,raw);
  if(!copasOnly.length&&!rawOnly.length)continue;
  const [date,store]=key.split("|"),spwOnly=unmatched(copas,spw);
  result.push({date,store,spw:totals(spw),raw:totals(raw),copas:totals(copas),deltaAmount:sum(spw,8)-sum(copas,8),copasOnly:totals(copasOnly),spwOnly:totals(spwOnly),rawOnly:totals(rawOnly),lineReview:{spwVsCopas:reviewLines(spwOnly),copas:reviewLines(copasOnly),spwVsRaw:reviewLines(unmatched(raw,spw)),raw:reviewLines(rawOnly)}});
 }
 return result.sort((a,b)=>a.date.localeCompare(b.date)||a.store.localeCompare(b.store));
}

// Same-date/store active SPW is authoritative ONLY when it is a verified
// superset of the previous gross and booked occurrences. A corrected or smaller
// snapshot is not an append-only migration and must never silently duplicate or
// delete rows. Old periods without an active SPW continue using legacy RAW.
export function chooseCutoffRows(legacy:unknown[][],active:unknown[][],booked:unknown[][],excluded:(date:string,invoice:string)=>boolean,coveredScopes:Iterable<string>=[]){
 const activeScopes=new Set([...active.map(scope),...coveredScopes]);
 const allowed=(r:unknown[])=>!excluded(copasDate(r[0]),String(r[3]??"").trim());
 const activeAllowed=active.filter(allowed),legacyAllowed=legacy.filter(allowed),bookedAllowed=booked.filter(allowed);
 const differences=findDifferences(activeAllowed,legacyAllowed,bookedAllowed,activeScopes);if(differences.length)throw new CutoffConflictError(differences);
 const counts=new Map<string,number>();for(const r of activeAllowed){const f=invoiceFingerprint(r);counts.set(f,(counts.get(f)||0)+1)}
 const matchedLegacy=new Map<string,unknown[][]>();
 const checkSubset=(rows:unknown[][],collect=false)=>{const left=new Map(counts);for(const r of rows){if(!activeScopes.has(scope(r)))continue;const f=invoiceFingerprint(r),n=left.get(f)||0;if(n<=0)fail();left.set(f,n-1);if(collect){const list=matchedLegacy.get(f)??[];list.push(r);matchedLegacy.set(f,list)}}};
 checkSubset(legacyAllowed,true);checkSubset(bookedAllowed);
 return [...legacyAllowed.filter(r=>!activeScopes.has(scope(r))),...activeAllowed.map(r=>matchedLegacy.get(invoiceFingerprint(r))?.shift()??r)];
}
