import {readExchangeState} from "./exchange-detail-store";
import {adjustExchangeSales,GROSS_SHEET} from "./exchange-detail";
import {canShareNetlifyReads,getSheetReadGeneration,getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {isValidSale,parseSalesRow,type SalesRow} from "@/lib/m238-sales-sanitize";

const SOURCE_ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const TTL=90_000;
type CachedSource={at:number;email:string;generation:string;dataCopas:SalesRow[];rawSales:SalesRow[];activeDates:string[];normalizedSpwDate:string|null};
let cache:CachedSource|null=null;
let requestSequence=0,publishedSequence=0;
const pending=new Map<string,Promise<CachedSource>>();
const MASTER_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
function generation(){return `${getSheetReadGeneration?.(SOURCE_ID)||0}:${getSheetReadGeneration?.(MASTER_ID)||0}`;}
let invalidation=0;

export async function getCachedSalesSource(email:string,key:string,force=false){
 const now=Date.now(),version=generation(),epoch=invalidation,share=canShareNetlifyReads?.()===true;
 if(!force&&cache&&cache.email===email&&cache.generation===version&&now-cache.at<TTL)return cache;
 const flightKey=`${email}:${version}:${epoch}`;
 if(share){const active=pending.get(flightKey);if(active)return active;}
 // Cloudflare requests cannot share pending I/O; Netlify Node may share parsed
 // snapshots, independently of which staff member opened the report first.
 const sequence=++requestSequence;
 const read=async()=>{
   const state=await readExchangeState({email,key},{report:true,refresh:force});
   const readRanges=(id:string,ranges:string[])=>force?getSheetRangesFresh(id,ranges,email,key):getSheetRanges(id,ranges,email,key,false,true);
   const [[dataCopasRaw,rawSalesRaw],[normalized]]=await Promise.all([readRanges(SOURCE_ID,["'Data Copas'!A2:S50000",`'${GROSS_SHEET}'!A2:Q65536`]),readRanges(MASTER_ID,["'SALES DASHBOARD DATA'!A2:Q65537"])]);
   const activeRaw=normalized?.length?normalized:rawSalesRaw;
   const next:CachedSource={
     at:Date.now(),email,generation:version,
     dataCopas:adjustExchangeSales((dataCopasRaw||[]).map(parseSalesRow).filter(r=>isValidSale(r)),state),
     rawSales:adjustExchangeSales((activeRaw||[]).map(parseSalesRow).filter(r=>isValidSale(r,false)),state),
     activeDates:[...new Set((activeRaw||[]).map(parseSalesRow).map(r=>r.date).filter(Boolean))],
     normalizedSpwDate:(normalized||[]).map(parseSalesRow).filter(r=>r.store==="M238"&&r.date).map(r=>r.date).sort().at(-1)||null
   };
   if(sequence>publishedSequence&&epoch===invalidation&&version===generation()){cache=next;publishedSequence=sequence;}
   return next;
 };
 if(!share)return read();
 const task=read();pending.set(flightKey,task);
 try{return await task}finally{if(pending.get(flightKey)===task)pending.delete(flightKey)}
}

export function clearCachedSalesSource(){cache=null;invalidation++;publishedSequence=++requestSequence}
