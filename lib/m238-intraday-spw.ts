import {createHash} from "node:crypto";
import {getSheetRangesFresh} from "@/lib/google-sheets";
import {readExchangeState} from "@/lib/exchange-detail-store";
import {adjustExchangeSales} from "@/lib/exchange-detail";
import {isoDate,parseSalesRow,isValidSale,aggregateSales,type SalesRow} from "@/lib/m238-sales-sanitize";
import type {SpwIntradayEvidence} from "@/lib/m238-intraday-join";
const NORMALIZED_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk",DATE_RANGE="'SALES DASHBOARD DATA'!A2:A65537";
export function summarizeSpw(date:string,rows:SalesRow[]):SpwIntradayEvidence|null{
 const eligible=rows.filter(r=>r.date===date&&r.store==="M238"&&(!r.key||r.key.startsWith("M238|"))&&isValidSale(r));
 if(!eligible.length||eligible.some(r=>!r.invoice||!Number.isFinite(r.amount)||!Number.isFinite(r.qty)))return null;
 const grouped=new Map<string,{amount:number;qty:number}>();
 for(const r of eligible){const v=grouped.get(r.invoice)??{amount:0,qty:0};v.amount+=r.amount;v.qty+=r.qty;grouped.set(r.invoice,v);}
 const aggregate=aggregateSales(eligible),distinctInvoices=[...grouped.values()].filter(v=>v.amount>0&&v.qty>0).length;
 // Bind user confirmation to the full adjusted normalized rows, not the upload clock or just counts.
 const canonical=eligible.map(r=>JSON.stringify([r.date,r.store,r.key??"",r.invoice,r.id,r.article,r.qty,r.amount,r.scheme,r.category,r.brand,r.vendor])).sort();
 const fingerprint=createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
 return {date,fingerprint,distinctInvoices,amount:aggregate.amount,qty:aggregate.qty};
}
function dayRanges(dates:unknown[],date:string){
 const groups:Array<[number,number]>=[];for(let i=0;i<dates.length;i++){if(isoDate(dates[i])!==date)continue;const row=i+2,last=groups.at(-1);if(last&&row-last[1]<=8)last[1]=row;else groups.push([row,row]);}
 return groups.length>48?["'SALES DASHBOARD DATA'!A2:Q65537"]:groups.map(([a,b])=>`'SALES DASHBOARD DATA'!A${a}:Q${b}`);
}
export async function readSpwIntraday(date:string,email:string,key:string){
 const [[dates=[]]=[]]=await getSheetRangesFresh(NORMALIZED_ID,[DATE_RANGE],email,key,true);
 if(dates.length>=65536)return null;
 const ranges=dayRanges(dates,date);if(!ranges.length)return null;
 const [blocks,state]=await Promise.all([getSheetRangesFresh(NORMALIZED_ID,ranges,email,key),readExchangeState({email,key},{report:true})]);
 const raw=blocks.flat().filter(r=>isoDate(r[0])===date);
 if(raw.length!==dates.filter(v=>isoDate(v)===date).length)return null;
 // Never substitute Copas history for the active SPW snapshot.
 const rows=adjustExchangeSales(raw.map(parseSalesRow).filter(r=>isValidSale(r)),state);
 return summarizeSpw(date,rows);
}
