import {isValidSale,saleKind,type SalesRow} from "./m238-sales-sanitize";

export type DailyAccVendor={vendor:string;qty:number;value:number;unassigned:boolean};
export type DailyAccVendors={date:string;vendors:DailyAccVendor[];total:{qty:number;value:number}};
const aliases:Readonly<Record<string,string>>={
 "DINO":"Dino","102035":"Dino","HASTAG":"Hastag","102375":"Hastag",
 "IGA":"IGA","INFINITI GLOBAL ASIA":"IGA","INFINITI GLOBAL ASIA PT":"IGA","PT INFINITI GLOBAL ASIA":"IGA","8031":"IGA",
 "IBACKS":"IBacks","101851":"IBacks",
};

export function dailyAccVendors(date:string,rows:SalesRow[]):DailyAccVendors{
 const vendors=new Map<string,DailyAccVendor>(),total={qty:0,value:0};
 for(const row of rows){
  if(row.date!==date||!isValidSale(row,false)||saleKind(row)!=="accessories"||(!row.qty&&!row.amount))continue;
  const raw=String(row.vendor??"").replace(/\s+/g," ").trim().toUpperCase();
  const unassigned=/^(?:|0|-+|#?N\/?A|NOT AVAILABLE|NULL|UNMAPPED)$/i.test(raw);
  const label=unassigned?"Vendor belum terisi":Object.hasOwn(aliases,raw)?aliases[raw]:raw;
  const key=unassigned?"":label;
  const item=vendors.get(key)??{vendor:label,qty:0,value:0,unassigned};
  item.qty+=row.qty;item.value+=row.amount;vendors.set(key,item);
  total.qty+=row.qty;total.value+=row.amount;
 }
 return{date,vendors:[...vendors.values()].sort((a,b)=>Number(a.unassigned)-Number(b.unassigned)||b.value-a.value||a.vendor.localeCompare(b.vendor,"id")),total};
}
