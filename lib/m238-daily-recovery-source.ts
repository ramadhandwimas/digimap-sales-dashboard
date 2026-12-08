import {getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {adjustExchangeSales,type ExchangeState} from "./exchange-detail";
import {isoDate,parseSalesRow,isValidSale} from "./m238-sales-sanitize";

const SOURCE_ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const DATE_COLUMN="'Data Copas'!A2:A50000";
export function recoveryDateRanges(dates:unknown[],today:string){
 return salesRanges(dates,today.slice(0,7)+"-01",today,"Data Copas","S",50000);
}
function salesRanges(dates:unknown[],first:string,lastDate:string,sheet:string,lastColumn:string,max:number){
 const ranges:Array<[number,number]>=[];
 for(let i=0;i<dates.length;i++){
  const day=isoDate(dates[i]);
  if(day<first||day>lastDate)continue;
  const row=i+2,last=ranges.at(-1);
  // Nearby matches share a range; returned gaps are explicitly filtered below.
  if(last&&row-last[1]<=8)last[1]=row;else ranges.push([row,row]);
 }
 return ranges.length>48?[`'${sheet}'!A2:${lastColumn}${max}`]:ranges.map(([from,to])=>`'${sheet}'!A${from}:${lastColumn}${to}`);
}
export async function loadDailyRecoveryRows(email:string,key:string,date:string,exchange:Promise<ExchangeState>){
 const [[dateColumn=[]]=[]]=await getSheetRanges(SOURCE_ID,[DATE_COLUMN],email,key,true);
 const selected=recoveryDateRanges(dateColumn,date);
 if(!selected.length)return [];
 const first=date.slice(0,7)+"-01";
 const [slices,state]=await Promise.all([getSheetRanges(SOURCE_ID,selected,email,key),exchange]);
 const raw=slices.flat().filter(row=>{const day=isoDate(row[0]);return day>=first&&day<=date});
 if(raw.length!==dateColumn.filter(v=>{const day=isoDate(v);return day>=first&&day<=date}).length)throw new Error("Data berubah saat menghitung target ulang.");
 const rows=raw.map(parseSalesRow).filter(r=>isValidSale(r));
 return adjustExchangeSales(rows,state);
}

const NORMALIZED_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
export async function loadCurrentDayRows(email:string,key:string,date:string,exchange:Promise<ExchangeState>,fresh=false){
 const read=fresh?getSheetRangesFresh:getSheetRanges;
 const [[activeDates=[]]=[]]=await read(NORMALIZED_ID,["'SALES DASHBOARD DATA'!A2:A65537"],email,key,true);
 // An empty or not-yet-migrated source still follows the legacy priority rules.
 if(!activeDates.length)return null;
 const active=activeDates.some(value=>isoDate(value)===date);
 const [[copasDates=[]]=[]]=active?[]:await read(SOURCE_ID,[DATE_COLUMN],email,key,true);
 const dates=active?activeDates:copasDates,source=active?"SALES DASHBOARD DATA":"Data Copas",id=active?NORMALIZED_ID:SOURCE_ID;
 const ranges=salesRanges(dates,date,date,source,active?"Q":"S",active?65537:50000);
 if(!ranges.length)return [];
 const [blocks,state]=await Promise.all([read(id,ranges,email,key),exchange]);
 const raw=blocks.flat().filter(row=>isoDate(row[0])===date);
 if(raw.length!==dates.filter(value=>isoDate(value)===date).length)return null; // Coherent index required; use legacy fallback if the file was replaced while reading.
 return adjustExchangeSales(raw.map(parseSalesRow).filter(row=>isValidSale(row,!active)),state);
}

// Indexed period read for targets; by design, history follows Data Copas after cutoff.
export async function loadTargetBookedRows(email:string,key:string,from:string,to:string,exchange:Promise<ExchangeState>){
 const [[dates=[]]=[]]=await getSheetRangesFresh(SOURCE_ID,[DATE_COLUMN],email,key,true);
 const ranges=salesRanges(dates,from,to,"Data Copas","S",50000);
 if(!ranges.length)return [];
 const [blocks,state]=await Promise.all([getSheetRangesFresh(SOURCE_ID,ranges,email,key),exchange]);
 const inRange=(d:string)=>d>=from&&d<=to;
 const selected=blocks.flat().filter(row=>inRange(isoDate(row[0])));
 if(selected.length!==dates.filter(r=>inRange(isoDate(r))).length)throw Error("Data Copas berubah saat dibaca.");
 return adjustExchangeSales(selected.map(parseSalesRow).filter(r=>r.store==="M238"&&isValidSale(r)),state);
}
