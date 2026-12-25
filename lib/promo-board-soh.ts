import {getSheetRanges} from "./google-sheets";
import {missingMacMiniStock} from "./m238-fast-soh";
import type {SohRow} from "./promo-board-catalog";
const SOURCE_ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const s=(v:unknown)=>String(v??"").trim();
function isoDate(v:unknown){
 if(typeof v==="number"&&v>30000&&v<70000)return new Date(Date.UTC(1899,11,30)+v*86400000).toISOString().slice(0,10);
 const x=s(v);let m=x.match(/\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/);
 if(m)return `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;
 m=x.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})\b/);
 return m?`${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`:"";
}
function displayDate(v:string){const[y,m,d]=v.split("-");return y&&m&&d?`${d}-${m}-${y}`:""}
export const promoSohRanges=["'SOH'!D6:D6","'RAW StockPosition'!F1:N10000","'SOH'!C10:E200","'SOH'!J10:L200","'SOH'!Q10:S200","'SOH'!X10:Z200","'SOH'!AE10:AG200"];
export function parsePromoSoh(input:unknown[][][]){
 const [dateRange,rawHead,iphone,ipad,mac,watch,airpods]=input;
 const groups:[string,unknown[][]][]=[["IPHONE",iphone],["IPAD",ipad],["MACBOOK",mac],["APPLE WATCH",watch],["AIRPODS, PENCIL & KEYBOARD",airpods]];
 const rows:SohRow[]=[];
 for(const [category,data] of groups)for(const r of data??[]){
  const article=s(r[0]),description=s(r[1]),raw=s(r[2]);
  // Blank or invalid quantity is unknown, not an authoritative zero.
  const qty=typeof r[2]==="number"?r[2]:/^\d+$|^\d{1,3}(?:,\d{3})+$/.test(raw)?Number(raw.replace(/,/g,"")):NaN;
  if(!article||/^(ARTICLE|GRAND TOTAL)$/i.test(article)||!Number.isSafeInteger(qty)||qty<0||/DEMO|\-D(?:\b|$)/i.test(`${article} ${description}`))continue;
  rows.push({article,description,qty,soldQty:0,category});
 }
 for(const row of missingMacMiniStock(rawHead??[],rows))rows.push({...row,soldQty:0});
 const rawDates=(rawHead??[]).slice(0,40).flat().map(isoDate).filter(Boolean).sort();
 const updated=displayDate(rawDates.at(-1)||isoDate(dateRange?.[0]?.[0]));
 return {updated,rows,source:"promo-board-soh-readonly"};
}
export async function readPromoSoh(email:string,key:string,strict=false){
 return parsePromoSoh(await getSheetRanges(SOURCE_ID,promoSohRanges,email,key,false,strict));
}
