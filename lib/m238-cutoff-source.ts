import {parseSpwToNormalized} from "./m238-fast-sales";
import {appleFiscalWeek} from "./m238-week-periods";
import {copasDate,invoiceFingerprint} from "./copas-invoices";

const clean=(v:unknown)=>String(v??"").trim().toUpperCase();
const scope=(r:unknown[])=>`${copasDate(r[0])}|${clean(r[15])}`;
const sum=(rows:unknown[][],i:number)=>rows.reduce((s,r)=>s+Number(r[i]),0);
const fail=()=>{throw new Error("SPW terbaru dan RAW/Data Copas belum cocok. Tidak ada transaksi yang ditambahkan. Cek data sumber sebelum Cut Off.")};
// The normalized cache aggregates repeated invoice/article lines. Re-expand the
// original, store-scoped SPW snapshot so the existing occurrence-based Cut Off
// never treats a legitimate repeated item as an already-booked transaction.
export function expandActiveSpwForCutoff(normalized:unknown[][],spw238:unknown[][],spw996:unknown[][]){
 const groups=new Map<string,unknown[]>();
 for(const r of normalized){
  if(!r.some(v=>String(v??"").trim()))continue;
  const d=copasDate(r[0]),store=clean(r[15]),key=String(r[16]??"");
  if(!d||!['M238','M996'].includes(store)||!clean(r[1])||!clean(r[3])||!clean(r[4])||!Number.isFinite(Number(r[7]))||!Number.isFinite(Number(r[8]))||key!==`${store}|${d}|${String(r[3]).trim()}|${clean(r[4])}|${String(r[1]).trim()}`||groups.has(key))fail();
  groups.set(key,r);
 }
 const expanded=new Map<string,unknown[][]>();
 for(const [store,raw] of [["M238",spw238],["M996",spw996]] as const){
  parseSpwToNormalized(raw,new Map(),store,(key,date,qty,amount)=>{
   const r=groups.get(key);if(!r)return fail();
   const cells=r.slice(0,16);cells[0]=date;cells[7]=qty;cells[8]=amount;cells[14]=appleFiscalWeek(date).label;cells[15]=store;cells[16]="Digimap";
   const list=expanded.get(key)??[];list.push(cells);expanded.set(key,list);
  });
 }
 if(expanded.size!==groups.size)fail();
 for(const [key,rows] of expanded){const r=groups.get(key)!;if(sum(rows,7)!==Number(r[7])||Math.abs(sum(rows,8)-Number(r[8]))>=.01)fail()}
 return [...expanded.values()].flat();
}

// Same-date/store active SPW is authoritative ONLY when it is a verified
// superset of the previous gross and booked occurrences. A corrected or smaller
// snapshot is not an append-only migration and must never silently duplicate or
// delete rows. Old periods without an active SPW continue using legacy RAW.
export function chooseCutoffRows(legacy:unknown[][],active:unknown[][],booked:unknown[][],excluded:(date:string,invoice:string)=>boolean){
 const activeScopes=new Set(active.map(scope));
 const allowed=(r:unknown[])=>!excluded(copasDate(r[0]),String(r[3]??"").trim());
 const activeAllowed=active.filter(allowed),legacyAllowed=legacy.filter(allowed),bookedAllowed=booked.filter(allowed);
 const counts=new Map<string,number>();for(const r of activeAllowed){const f=invoiceFingerprint(r);counts.set(f,(counts.get(f)||0)+1)}
 const matchedLegacy=new Map<string,unknown[][]>();
 const checkSubset=(rows:unknown[][],collect=false)=>{const left=new Map(counts);for(const r of rows){if(!activeScopes.has(scope(r)))continue;const f=invoiceFingerprint(r),n=left.get(f)||0;if(n<=0)fail();left.set(f,n-1);if(collect){const list=matchedLegacy.get(f)??[];list.push(r);matchedLegacy.set(f,list)}}};
 checkSubset(legacyAllowed,true);checkSubset(bookedAllowed);
 return [...legacyAllowed.filter(r=>!activeScopes.has(scope(r))),...activeAllowed.map(r=>matchedLegacy.get(invoiceFingerprint(r))?.shift()??r)];
}
