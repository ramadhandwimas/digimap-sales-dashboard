import { Buffer } from "node:buffer";

const CHAMPIONS=["Mac","iPad","Apple Watch","AirPods"] as const;
export type MonitorLob=typeof CHAMPIONS[number];
export type MonitorSnapshot={checkedAt:string;firstDate:string;days:Record<string,MonitorLob[]>};
const START=Buffer.from('{"Timestamp":');
const NEXT=Buffer.from('},{"Timestamp":');
const STORE=Buffer.from('"Store":"M238 ');
const MAX_BYTES=20*1024*1024;
const DATE=/^20\d{2}-\d{2}-\d{2}$/;
export const validMonitorDate=(v:unknown):v is string=>typeof v==="string"&&DATE.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v);
// Mirror Trainer's Indonesian date order for historical form rows.
export function normalizeTrainerDate(value:unknown):string|null {
 if(typeof value!=="string")return null;
 const input=value.trim();
 if(validMonitorDate(input))return input;
 const slash=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:\s+([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?)?$/.exec(input);
 if(!slash)return null;
 const a=Number(slash[1]),b=Number(slash[2]),y=Number(slash[3]);
 const year=slash[3].length===2?y+2000:y;
 const month=b>12&&a<=12?a:b,day=b>12&&a<=12?b:a;
 const result=String(year)+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
 return validMonitorDate(result)?result:null;
}
function category(v:unknown):MonitorLob|undefined {
 switch(String(v??"").toLowerCase().trim()){case "mac":case "macbook":return "Mac";case "ipad":return "iPad";case "watch":case "apple watch":return "Apple Watch";case "airpods":case "air pods":return "AirPods"}
}
export function summarizeMonitor(bytes:Buffer,now=new Date()):MonitorSnapshot {
 // The official JSON feed uses flat, compact records. Search in bytes before decoding
 // so names, emails and sales from other stores are never parsed or returned.
 if(bytes.length<START.length+2||bytes[0]!==91||bytes.at(-1)!==93||
     !bytes.subarray(1,1+START.length).equals(START)||bytes.at(-2)!==125)throw Error("Unexpected feed envelope");
 const firstEnd=bytes.indexOf(NEXT,1);
 if(firstEnd<1||firstEnd>8192)throw Error("Unexpected feed record");
 // Only the coverage date is read from the first record; no personal fields retained.
 const marker=Buffer.from('"Tanggal Transaksi":"');
 const dm=bytes.indexOf(marker,1);
 if(dm<0||dm>firstEnd)throw Error("Feed coverage unknown");
 const valueStart=dm+marker.length,valueEnd=bytes.indexOf(34,valueStart);
 const firstDate=valueEnd>valueStart&&valueEnd<=firstEnd&&valueEnd-valueStart<=32?normalizeTrainerDate(bytes.subarray(valueStart,valueEnd).toString("ascii")):null;
 if(!firstDate)throw Error("Feed coverage unknown");
 const days:Record<string,MonitorLob[]>={};
 let matches=0;
 for(let pos=bytes.indexOf(STORE);pos!==-1;pos=bytes.indexOf(STORE,pos+STORE.length)){
  const from=bytes.lastIndexOf(START,pos),next=bytes.indexOf(NEXT,pos),end=next<0?bytes.length-2:next;
  if(from<1||end-from>8192)throw Error("Unexpected M238 record");
  const row=JSON.parse(bytes.subarray(from,end+1).toString("utf8")) as Record<string,unknown>;
  if(row.Store!=="M238 Digimap Pondok Indah Mall 2")continue;
  const date=normalizeTrainerDate(row["Tanggal Transaksi"]),lob=category(row["Champion LOB"]);
  if(String(row["Champion LOB"]??"").trim().toLowerCase()==="iphone")continue; // Not a category in the official compliance checklist.
  // Do not mistake missing or changed schemas for missing reports.
  if(!date||!lob)throw Error("Unrecognized M238 report");
  const entries=days[date]??(days[date]=[]);
  if(!entries.includes(lob))entries.push(lob);
  matches++;
 }
 if(!matches)throw Error("M238 reports unavailable");
 return {checkedAt:now.toISOString(),firstDate,days};
}
export async function readMonitorFeed(response:Response):Promise<MonitorSnapshot>{
 if(!response.ok||!response.body)throw Error("Feed unavailable");
 const reader=response.body.getReader(),chunks:Buffer[]=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>MAX_BYTES){await reader.cancel();throw Error("Feed too large")}
   chunks.push(Buffer.from(value.buffer,value.byteOffset,value.byteLength));
  }
 }finally{reader.releaseLock()}
 return summarizeMonitor(Buffer.concat(chunks,size));
}
