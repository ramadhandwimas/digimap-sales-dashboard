export const validTrafficDate=(date:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+"T00:00:00Z"))&&new Date(date+"T00:00:00Z").toISOString().slice(0,10)===date;
export function trafficDate(value:unknown){
 if(typeof value==="number"&&Number.isFinite(value)){const date=new Date(Date.UTC(1899,11,30)+value*86400000);return Number.isFinite(date.getTime())?date.toISOString().slice(0,10):"";}
 const x=String(value??"").trim();if(/^\d{4}-\d{2}-\d{2}/.test(x))return x.slice(0,10);
 const m=x.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);return m?m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"):"";
}
export function trafficCount(v:unknown):number|null{
 if(typeof v==="number")return Number.isSafeInteger(v)&&v>=0?v:null;
 if(typeof v==="string"&&/^\d+$/.test(v.trim())){const n=Number(v);return Number.isSafeInteger(n)?n:null}
 return null;
}
export function masterTrafficMap(rows:unknown[][]){
 const map=new Map<string,number>();
 for(const r of rows){const date=trafficDate(r[0]),count=trafficCount(r[1]);if(validTrafficDate(date)&&count!==null)map.set(date,count);}
 return map;
}
export function trafficForSalesDates(dates:string[],rows:{date:string;traffic:number}[]=[]){
 const unique=[...new Set(dates.filter(validTrafficDate))],traffic=masterTrafficMap(rows.map(row=>[row.date,row.traffic])),covered=unique.filter(date=>traffic.has(date));
 return{total:covered.reduce((n,date)=>n+traffic.get(date)!,0),coveredDays:covered.length,salesDays:unique.length,available:covered.length>0,complete:unique.length>0&&covered.length===unique.length};
}
