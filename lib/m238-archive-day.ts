import {getSheetRanges} from "./google-sheets";

export const ARCHIVE_2025 = "Data Copas Archive 2025";
export const isArchiveDay = (date:string) => /^2025-\d{2}-\d{2}$/.test(date);

// Read a date-only index, then only the matching detail spans (no full-year detail download).
export async function getM238ArchiveDay(id:string,date:string,email:string,key:string,iso:(v:unknown)=>string){
 const [dates=[]]=await getSheetRanges(id,[`'${ARCHIVE_2025}'!A2:A32755`],email,key);
 const spans:{start:number;end:number}[]=[];
 dates.forEach((r,i)=>{
  if(iso(r[0])!==date)return;
  const row=i+2,last=spans.at(-1);
  if(last&&last.end===row-1)last.end=row;
  else spans.push({start:row,end:row});
 });
 if(!spans.length)return [];
 const rows:unknown[][]=[];
 for(let i=0;i<spans.length;i+=40){
  const ranges=spans.slice(i,i+40).map(({start,end})=>`'${ARCHIVE_2025}'!A${start}:S${end}`);
  const parts=await getSheetRanges(id,ranges,email,key);
  rows.push(...parts.flat());
 }
 return rows.filter(r=>iso(r[0])===date&&String(r[15]??"").trim().toUpperCase()==="M238");
}
