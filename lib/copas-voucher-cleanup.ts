import {createHash} from "node:crypto";
import {copasDate} from "./copas-invoices";
import {isSpwVoucher} from "./m238-fast-sales";

const text=(value:unknown)=>String(value??"").trim();
const upper=(value:unknown)=>text(value).toUpperCase();
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const validVoucherMonth=(value:string)=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
// Only SAP articles in the actual MAP voucher family are eligible for removal.
// Descriptions mentioning a voucher/promotion are merely flagged for review.
export const exactVoucherArticle=(value:unknown)=>/^ZZZMAP[LT]VCR[A-Z0-9-]*$/.test(upper(value));
export const VOUCHER_STORE="M238";
export const VOUCHER_ARCHIVE="Data Copas Voucher Archive";
export const VOUCHER_ARCHIVE_HEADERS=["Operation ID","Archived At","Archived By","Original Row","Date","Sales ID","Sales Name","Invoice","SAP Article","Description","Type","Qty","Amount","Product Category","Brand","Core Product","Product Scheme","Vendor","Week","Store","Concept"];
export function validCopasHeader(header:unknown[]){
 return [[0,"DATE"],[1,"SALES ID"],[3,"INVOICE"],[4,"SAP ARTICLE"],[7,"QTY"],[8,"AMOUNT"],[15,"STORE"]].every(([i,v])=>upper(header[Number(i)])===v);
}
export function planCopasVoucherCleanup(rows:unknown[][],period:string){
 if(!validVoucherMonth(period))throw Error("Pilih bulan yang valid.");
 const items:{row:number;date:string;invoice:string;article:string;description:string;staff:string;qty:number;amount:number;values:unknown[]}[]=[];
 let uncertainCount=0;
 for(const [index,raw] of rows.entries()){
  const values=Array.from({length:17},(_,column)=>raw[column]??"");
  // Missing store or dates are never silently treated as M238 transactions.
  if(upper(values[15])!==VOUCHER_STORE)continue;
  const date=copasDate(values[0]);
  if(!date.startsWith(period+"-"))continue;
  const exact=exactVoucherArticle(values[4]);
  if(!exact){if(isSpwVoucher(values[4],values[5]))uncertainCount++;continue}
  const qty=Number(values[7]),amount=Number(values[8]);
  if(!text(values[3])||!text(values[7])||!text(values[8])||!Number.isFinite(qty)||!Number.isFinite(amount)){uncertainCount++;continue}
  items.push({row:index+2,date,invoice:text(values[3]),article:upper(values[4]),description:text(values[5]),staff:text(values[2]),qty,amount,values});
 }
 return {period,items,uncertainCount,count:items.length,qty:items.reduce((s,r)=>s+r.qty,0),amount:items.reduce((s,r)=>s+r.amount,0),planId:hash([period,VOUCHER_STORE,items.map(r=>[r.row,r.values])])};
}
export type VoucherCleanupPlan=ReturnType<typeof planCopasVoucherCleanup>;
export type VoucherReview=Omit<VoucherCleanupPlan,"items">&{items:Omit<VoucherCleanupPlan["items"][number],"values">[];canApply:boolean};
export function publicVoucherPlan(plan:VoucherCleanupPlan,canApply:boolean):VoucherReview{
 return {...plan,canApply,items:plan.items.map(({values,...item})=>{void values;return item})};
}
