import {isValidSale,saleKind,vasKey,type SalesRow} from "./m238-sales-sanitize";
import {cleanThirdPartyLabel} from "./m238-third-party";

export const FOCUS_ACC=["Dino","Hastag","IGA","IBacks"] as const;
export const FOCUS_VAS=["Qoala","Telkomsel","XL","Indosat"] as const;
type Vendor=typeof FOCUS_ACC[number];
type Amount={label:string;qty:number;value:number};
export type FocusDetailKind="acc"|"vas";
export type FocusDetailRow={group:string;product:string;staff:string;qty:number;value:number};
export type DailyFocusReport={date:string;rowCount:number;accValue:number;vasValue:number;acc:Amount[];vas:Amount[];detail?:{kind:FocusDetailKind;rows:FocusDetailRow[]}};
const qty=(label:string):Amount=>({label,qty:0,value:0});
const vendorAliases:Record<string,Vendor>={
 DINO:"Dino","102035":"Dino",HASTAG:"Hastag","102375":"Hastag",
 IGA:"IGA","INFINITI GLOBAL ASIA":"IGA","INFINITI GLOBAL ASIA PT":"IGA","PT INFINITI GLOBAL ASIA":"IGA","8031":"IGA",
 IBACKS:"IBacks","101851":"IBacks",
};
const exact=(v:unknown)=>cleanThirdPartyLabel(v).toUpperCase();
const key=(v:unknown)=>exact(v).replace(/[^A-Z0-9]/g,"");
const canonical=(v:unknown)=>{const id=exact(v);return Object.hasOwn(vendorAliases,id)?vendorAliases[id]:undefined};
export function dailyFocusReport(date:string,rows:SalesRow[],master:unknown[][],detailKind?:FocusDetailKind):DailyFocusReport{
 // A missing vendor can use a verified Master brand or article prefix, but
 // an explicitly recorded supplier always takes precedence.
 const brands=new Map<string,Set<Vendor>>(),prefixes=new Map<string,Set<Vendor>>();
 const set=(dict:Map<string,Set<Vendor>>,k:string,v:Vendor)=>{if(!k)return;const matches=dict.get(k)||new Set<Vendor>();matches.add(v);dict.set(k,matches)};
 for(const row of master){const v=canonical(row[1])??canonical(row[0]);if(!v)continue;set(brands,key(row[3]),v);set(prefixes,key(row[2]),v)}
 const breakdown=new Map<string,FocusDetailRow>();
 const add=(metric:Amount,row:SalesRow,kind:FocusDetailKind)=>{
  metric.qty+=row.qty;metric.value+=row.amount;
  if(kind!==detailKind||(!row.qty&&!row.amount))return;
  const product=cleanThirdPartyLabel(row.description)||cleanThirdPartyLabel(row.type)||cleanThirdPartyLabel(row.article)||"Nama produk belum tercatat";
  const staff=cleanThirdPartyLabel(row.name)||"Nama staff belum tercatat";
  const id=JSON.stringify([metric.label,row.id,exact(row.article),exact(product)]);
  const item=breakdown.get(id)??{group:metric.label,product,staff,qty:0,value:0};
  item.qty+=row.qty;item.value+=row.amount;breakdown.set(id,item);
 };
 const acc=new Map(FOCUS_ACC.map(label=>[label,qty(label)])),vas=new Map([["qoala",qty("Qoala")],["telkomsel",qty("Telkomsel")],["xl",qty("XL")],["indosat",qty("Indosat")]]);
 let rowCount=0,accValue=0,vasValue=0;
 for(const row of rows){
  if(row.date!==date||!isValidSale(row)||(!row.store&&/^M\d+\|/.test(row.key??"")&&!row.key?.startsWith("M238|")))continue;
  rowCount++;const category=saleKind(row);
  if(category==="accessories"){
   accValue+=row.amount;const registered=exact(row.vendor),b=key(row.brand);
   if(b==="APPLE"||registered==="APPLE")continue;
   const vendor=canonical(registered);
   if(b==="TORRAS"&&(vendor==="Hastag"||!registered))continue; // Keep Torras standalone as on Fokus Product.
   if(registered){if(vendor)add(acc.get(vendor)!,row,"acc");continue}
   const article=key(row.article),candidate=new Set<Vendor>();let longest=0;
   for(const [prefix,suppliers] of prefixes){
    if(prefix.length<longest||!article.startsWith(prefix))continue;
    if(prefix.length>longest){candidate.clear();longest=prefix.length}
    for(const supplier of suppliers)candidate.add(supplier);
   }
   const fromBrand=brands.get(b),match=candidate.size===1?[...candidate][0]:candidate.size===0&&fromBrand?.size===1?[...fromBrand][0]:undefined;
   if(match&&(!fromBrand||fromBrand.has(match)))add(acc.get(match)!,row,"acc");
  }else if(category==="vas"){
   vasValue+=row.amount;
   const brand=key(row.brand),vendor=key(row.vendor);
   const provider=brand==="TSEL"||vendor==="TSEL"?"telkomsel":vasKey(row);
   const target=vas.get(provider);if(target)add(target,row,"vas");
  }
 }
 const base={date,rowCount,accValue,vasValue,acc:[...acc.values()],vas:[...vas.values()]};
 if(!detailKind)return base;
 const order:readonly string[]=detailKind==="acc"?FOCUS_ACC:FOCUS_VAS;
 const collate=new Intl.Collator("id");
 const items=[...breakdown.values()].sort((a,b)=>order.indexOf(a.group)-order.indexOf(b.group)||collate.compare(a.product,b.product)||collate.compare(a.staff,b.staff));
 return {...base,detail:{kind:detailKind,rows:items}};
}
