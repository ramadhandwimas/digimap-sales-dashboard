import {copasDate} from "./copas-invoices";
import {confirmedDetails,sourceStore,type ExchangeState} from "./exchange-detail";
export type ExchangeHistoryItem={article:string;description:string;salesId:string|null;salesName:string|null;confirmedBy:string|null;originalQty:number|null;exchangeQty:number|null;amount:number|null;status:"Exchange"|"No Exchange (barang tetap dihitung)"|"Cancel"|"Tidak diketahui"};
export type ExchangeHistoryRow={key:string;invoice:string;date:string|null;store:string|null;period:string;status:"Exchange penuh"|"Exchange sebagian"|"Exchange (Log)"|"Cancel"|"No Exchange / Pending (Kolom Y)"|"Arsip Exchange"|"Alasan tidak diketahui";source:string;confirmedAt:string|null;confirmedBy:string|null;items:ExchangeHistoryItem[]};
type Evidence={date:string;store:string;invoice:string;article:string;description:string;salesId:string|null;salesName:string|null;qty:number;amount:number};
const text=(v:unknown)=>String(v??"").trim();
const number=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"&&v.trim()&&Number.isFinite(Number(v))?Number(v):null;
export const validMonth=(v:string)=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(v);
function parse(r:unknown[]):Evidence|null{
 const date=copasDate(r[0]),invoice=text(r[3]),article=text(r[4]),qty=number(r[7]),amount=number(r[8]);
 if(!date||!invoice||!article||qty===null||qty<=0||amount===null)return null;
 return{date,invoice,article,description:text(r[5]),salesId:text(r[1])||null,salesName:text(r[2])||null,qty,amount,store:sourceStore({date,invoice,article,qty,amount,store:text(r[15]),sourceKey:text(r[16])})};
}
export function buildExchangeHistory(period:string,state:ExchangeState,logs:unknown[][],sources:unknown[][][]){
 if(!validMonth(period))throw Error("Bulan tidak valid.");
 const confirmed=Array.from(confirmedDetails(state.details).values()).filter(r=>copasDate(r[5])?.slice(0,7)===period);
 const wanted=new Set([...state.legacy,...state.history.filter(r=>text(r[0])===period).map(r=>text(r[1])),...confirmed.map(r=>text(r[8]))]);
 // Prefer a complete snapshot for each invoice/date/store, never concatenate copies.
 const evidence=new Map<string,Evidence[]>(), allDates=new Set<string>();
 const owners=new Map<string,Set<string>>(), descriptions=new Map<string,Set<string>>();
 const ownerKey=(invoice:string,date:string,store:string,article:string,id:string|null)=>JSON.stringify([invoice,date,store,article.toUpperCase(),id]);
 for(const rows of sources){
  const bucket=new Map<string,Evidence[]>();
  for(const raw of rows){if(!wanted.has(text(raw[3])))continue;const item=parse(raw);if(!item)continue;allDates.add(item.invoice);if(item.date.slice(0,7)!==period)continue;
   if(item.salesId){const ok=ownerKey(item.invoice,item.date,item.store,item.article,item.salesId);if(item.salesName){const names=owners.get(ok)??new Set<string>();names.add(item.salesName);owners.set(ok,names)}if(item.description){const labels=descriptions.get(ok)??new Set<string>();labels.add(item.description);descriptions.set(ok,labels)}}
   const k=[item.invoice,item.date,item.store].join("|");const list=bucket.get(k)??[];list.push(item);bucket.set(k,list);
  }
  for(const [k,items] of bucket)if(!evidence.has(k))evidence.set(k,items);
 }
 const detail=new Map<string,ExchangeHistoryRow>();
 for(const r of confirmed){
  const date=copasDate(r[5]),store=text(r[6]),invoice=text(r[8]),article=text(r[9]);if(!date||date.slice(0,7)!==period||!invoice||!article)continue;
  const k=[invoice,date,store].join("|"),row=detail.get(k)??{key:"detail:"+k,invoice,date,store,period,status:"Exchange sebagian",source:"Detail Exchange",confirmedAt:text(r[1])||null,confirmedBy:text(r[2])||null,items:[]};
  const originalQty=number(r[11]),exchangeQty=number(r[13]),amount=number(r[14]);
  const salesId=text(r[7])||null,match=salesId?ownerKey(invoice,date,store,article,salesId):"",names=owners.get(match),labels=descriptions.get(match);
  row.items.push({article,description:labels?.size===1?[...labels][0]:"",salesId,salesName:names?.size===1?[...names][0]:null,confirmedBy:text(r[2])||null,originalQty,exchangeQty,amount,status:exchangeQty===0?"No Exchange (barang tetap dihitung)":exchangeQty===null?"Tidak diketahui":"Exchange"});
  if(text(r[1])>(row.confirmedAt??""))row.confirmedAt=text(r[1]);detail.set(k,row);
 }
 for(const row of detail.values()){const actors=new Set(row.items.map(i=>i.confirmedBy).filter(Boolean));row.confirmedBy=actors.size===1&&row.items.every(i=>i.confirmedBy)?[...actors][0]:null;if(row.items.every(i=>i.exchangeQty!==null&&i.originalQty===i.exchangeQty))row.status="Exchange penuh"}
 const rows=[...detail.values()].filter(row=>row.items.some(i=>(i.exchangeQty??0)>0));
 const legacy=new Set(state.legacy),archive=new Map(state.history.filter(r=>text(r[0])===period).map(r=>[text(r[1]),{at:text(r[2])||null,by:text(r[3])||null}]));
 const found=new Set<string>();
 for(const [scope,items] of evidence){const{invoice,date,store}=items[0];found.add(invoice);
  if(!legacy.has(invoice)&&!archive.has(invoice))continue;
  // Conflicting ledgers are shown independently with their source rather than hidden.
  rows.push({key:"legacy:"+scope,invoice,date,store,period,status:archive.has(invoice)?"Arsip Exchange":"No Exchange / Pending (Kolom Y)",source:archive.has(invoice)?"Exchange Monthly Archive":"RAW SalesPerson · Kolom Y",confirmedAt:archive.get(invoice)?.at??null,confirmedBy:archive.get(invoice)?.by??null,items:items.map(i=>({article:i.article,description:i.description,salesId:i.salesId,salesName:i.salesName,confirmedBy:archive.get(invoice)?.by??null,originalQty:i.qty,exchangeQty:archive.has(invoice)?i.qty:null,amount:i.amount,status:archive.has(invoice)?"Exchange":"Tidak diketahui"}))});
 }
 for(const [invoice,{at,by}] of archive)if(!found.has(invoice))rows.push({key:"archive:"+invoice,invoice,date:null,store:null,period,status:"Arsip Exchange",source:"Exchange Monthly Archive",confirmedAt:at,confirmedBy:by,items:[]});
 const logged=new Map<string,ExchangeHistoryRow>();
 for(const r of logs){const date=copasDate(r[6]),invoice=text(r[9]),store=text(r[21])||null;if(!date||date.slice(0,7)!==period||!invoice)continue;const reason=text(r[3]).toLowerCase();
  const label=reason==="cancel"?"Cancel":reason==="exchange"?"Exchange (Log)":"Alasan tidak diketahui";
  const key=["log",text(r[0]),invoice,date,store,label].join("|");
  const entry=logged.get(key)??{key,invoice,date,store,period,status:label,source:"Data Copas Exchange Log · perubahan historis",confirmedAt:text(r[1])||null,confirmedBy:text(r[2])||null,items:[]};
  entry.items.push({article:text(r[10]),description:text(r[11]),salesId:text(r[7])||null,salesName:text(r[8])||null,confirmedBy:text(r[2])||null,originalQty:number(r[13]),exchangeQty:reason==="exchange"?number(r[13]):null,amount:number(r[14]),status:reason==="cancel"?"Cancel":reason==="exchange"?"Exchange":"Tidak diketahui"});logged.set(key,entry);
 }
 rows.push(...logged.values());
 rows.sort((a,b)=>(b.date??"").localeCompare(a.date??"")||a.invoice.localeCompare(b.invoice)||a.key.localeCompare(b.key));
 const pending=[...legacy].filter(invoice=>!allDates.has(invoice)&&!archive.has(invoice)).sort();
 return{period,rows,pending};
}
