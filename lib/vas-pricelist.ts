import * as XLSX from "xlsx";
import {articleKey,cleanText,classifyVasProduct,type MasterRow} from "./accessory-pricelist";

const key=(v:unknown)=>cleanText(v).toUpperCase();
const providerByBrand:Record<string,string>={QOALA:"QOALA","QOALA ONLINE":"QOALA",TELKOMSEL:"TELKOMSEL",XL:"XL",XXL:"XL",INDOSAT:"INDOSAT"};
const prefixByProvider:Record<string,string>={QOALA:"KLA",TELKOMSEL:"TSL",XL:"XXL",INDOSAT:"IDT"};
const masterHeader=["BRAND","SAP ARTICLE","SAP DESCRIPTION","PRODUCT CATEGORY","TYPE","PRODUCT GROUP","CORE"];
const maxRows=20000;
function rupiah(v:unknown){
 if(typeof v==="number"&&Number.isFinite(v)&&v>=0&&Math.abs(v-Math.round(v))<0.001&&Number.isSafeInteger(Math.round(v)))return Math.round(v);
 const s=cleanText(v).replace(/^RP\s*/i,"");
 if(!/^\d+$|^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/.test(s))return null;
 const amount=Number(s.replace(/[.,]/g,""));return Number.isSafeInteger(amount)?amount:null;
}
export type VasCandidate={provider:string;brand:string;article:string;description:string;category:string;current:number|null;repricing:number|null;notes:string;sheet:string;row:number;status:"new"|"existing"|"review";reason?:string};
export function parseVasPricelist(bytes:ArrayBuffer){
 const workbook=XLSX.read(bytes,{type:"array",sheetRows:maxRows+35,cellFormula:false});
 if(workbook.SheetNames.length>30)throw Error("File memiliki terlalu banyak tab.");
 const rows:VasCandidate[]=[],skipped:string[]=[];
 let mainFound=false;
 for(const sheet of workbook.SheetNames){
  const name=key(sheet);
  const main=name==="REPRICING",promo=/^B18G24\s*-\s*QOALA\b/.test(name);
  if(!main&&!promo){skipped.push(sheet.trim());continue}
  const ws=workbook.Sheets[sheet],ref=ws["!fullref"]??ws["!ref"];
  if(!ref)continue;
  const bounds=XLSX.utils.decode_range(ref);
  if(bounds.e.r>maxRows+30||bounds.e.c>100)throw Error("Ukuran tab pricelist VAS melebihi batas.");
  const grid=XLSX.utils.sheet_to_json<unknown[]>(ws,{header:1,range:0,blankrows:true,defval:""});
  const required=["BRAND","SAP ARTICLE","SAP DESCRIPTION","CURRENT SRP CASH",...(main?["REPRICING CASH"]:[])];
  const h=grid.slice(0,30).findIndex(r=>required.every(c=>r.map(key).includes(c)));
  if(h<0){skipped.push(sheet.trim());continue}
  mainFound||=main;
  const headers=grid[h].map(key),column=(r:unknown[],n:string)=>r[headers.indexOf(n)];
  for(let i=h+1;i<grid.length;i++){
   const r=grid[i],brand=key(column(r,"BRAND")),article=articleKey(column(r,"SAP ARTICLE"));
   if(!article||article==="SAPARTICLE")continue;
   const description=cleanText(column(r,"SAP DESCRIPTION")),rule=classifyVasProduct(article,brand,description);
   const provider=Object.hasOwn(providerByBrand,brand)?providerByBrand[brand]:"";
   const strict=Boolean(rule&&provider===rule.provider&&prefixByProvider[provider]&&article.startsWith(prefixByProvider[provider]));
   const current=rupiah(column(r,"CURRENT SRP CASH")),rawRepricing=column(r,"REPRICING CASH"),repricing=rupiah(rawRepricing);
   const notes=cleanText(column(r,"REMARKS"));
   const reason=!description||!strict?"Provider, kode SAP atau deskripsi tidak cocok.":current===null?"Current SRP Cash tidak bisa dibaca.":repricing===null&&cleanText(rawRepricing)&&cleanText(rawRepricing)!=="-"?"Repricing Cash tidak bisa dibaca.":repricing!==null&&repricing>0&&current>0&&repricing<=current/10?"Repricing jauh di bawah Current SRP; cek nominal di Excel.":undefined;
   rows.push({provider:provider||"Belum dikenal",brand:rule?.brand||brand,article,description,category:rule?.category||"",current,repricing,notes,sheet:sheet.trim(),row:i+1,status:reason?"review":"new",reason});
   if(rows.length>maxRows)throw Error("Pricelist maksimal 20.000 baris.");
  }
 }
 if(!mainFound||!rows.length)throw Error("Tab Repricing dengan Brand, SAP Article, SAP Description, Current SRP Cash dan Repricing Cash tidak ditemukan.");
 return {rows,skipped};
}

export function planVasPricelist(input:ReturnType<typeof parseVasPricelist>,master:unknown[][]){
 if(!masterHeader.every((h,i)=>key(master[0]?.[i])===h))throw Error("Format Master A–G berubah. Penyimpanan dihentikan.");
 const known=new Map<string,Set<string>>();
 for(const r of master.slice(1)){
  const article=articleKey(r[1]);if(!article)continue;
  const kinds=known.get(article)??new Set<string>();kinds.add(key(r[5]));known.set(article,kinds);
 }
 const grouped=new Map<string,VasCandidate[]>();
 for(const r of input.rows){const list=grouped.get(r.article)??[];list.push(r);grouped.set(r.article,list)}
 const entries=[...grouped.values()].map((list):VasCandidate=>{
  const first=list[0],types=known.get(first.article);
  if(types&&[...types].some(t=>t!=="VAS"))return {...first,status:"review",reason:"Kode sudah ada di Master non-VAS. Tidak diubah."};
  const same=(r:VasCandidate)=>JSON.stringify([r.provider,r.brand,key(r.description),r.current,r.repricing,r.notes]);
  if(new Set(list.map(same)).size>1)return {...first,status:"review",reason:"Kode berulang dengan isi berbeda dalam file."};
  if(first.reason)return first;
  return {...first,status:types?"existing":"new"};
 });
 const rows:MasterRow[]=entries.filter(r=>r.status==="new").map(r=>[r.brand,r.article,r.description,r.category,"","VAS","APPLE"]);
 return {rows,entries,skipped:input.skipped,duplicates:input.rows.length-entries.length};
}
