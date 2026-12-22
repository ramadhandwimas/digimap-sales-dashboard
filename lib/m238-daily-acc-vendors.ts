import {isValidSale,saleKind,type SalesRow} from "./m238-sales-sanitize";

export type DailyAccVendor={vendor:string;qty:number;value:number;unassigned:boolean;soldStaffIds:string[]};
export type DailyAccVendors={date:string;vendors:DailyAccVendor[];soldStaffIds:string[];total:{qty:number;value:number}};
const aliases:Readonly<Record<string,string>>={
 "DINO":"Dino","102035":"Dino","HASTAG":"Hastag","102375":"Hastag",
 "IGA":"IGA","INFINITI GLOBAL ASIA":"IGA","INFINITI GLOBAL ASIA PT":"IGA","PT INFINITI GLOBAL ASIA":"IGA","8031":"IGA",
 "IBACKS":"IBacks","101851":"IBacks",
};

export function dailyAccVendors(date:string,rows:SalesRow[]):DailyAccVendors{
 const vendors=new Map<string,Omit<DailyAccVendor,"soldStaffIds">&{sellers:Set<string>}>(),sellers=new Set<string>(),total={qty:0,value:0};
 for(const row of rows){
  if(row.date!==date||!isValidSale(row,false)||saleKind(row)!=="accessories"||(!row.qty&&!row.amount))continue;
  const raw=String(row.vendor??"").replace(/\s+/g," ").trim().toUpperCase();
  const unassigned=/^(?:|0|-+|#?N\/?A|NOT AVAILABLE|NULL|UNMAPPED)$/i.test(raw);
  const label=unassigned?"Vendor belum terisi":Object.hasOwn(aliases,raw)?aliases[raw]:raw;
  const key=unassigned?"":label;
  const item=vendors.get(key)??{vendor:label,qty:0,value:0,unassigned,sellers:new Set<string>()};
  // Returns alone are not a sale; the loader already removed canceled/exchanged rows.
  if(row.qty>0||row.amount>0){const id=String(row.id).trim();if(id){sellers.add(id);item.sellers.add(id)}}
  item.qty+=row.qty;item.value+=row.amount;vendors.set(key,item);
  total.qty+=row.qty;total.value+=row.amount;
 }
 return{date,soldStaffIds:[...sellers],vendors:[...vendors.values()].map(({sellers,...item})=>({...item,soldStaffIds:[...sellers]})).sort((a,b)=>Number(a.unassigned)-Number(b.unassigned)||b.value-a.value||a.vendor.localeCompare(b.vendor,"id")),total};
}

export type AccRosterStaff={id:string;name:string;scheduledForSales?:boolean};
export function unsoldDailyAccStaff(staff:readonly AccRosterStaff[],soldStaffIds:readonly string[]){
 const sold=new Set(soldStaffIds.map(id=>String(id).trim())),unique=new Map<string,AccRosterStaff>();
 for(const person of staff){
  const id=String(person.id??"").trim();
  if(person.scheduledForSales===true&&id&&person.name?.trim()&&!sold.has(id)&&!unique.has(id))unique.set(id,person);
 }
 return [...unique.values()].sort((a,b)=>a.name.localeCompare(b.name,"id"));
}
