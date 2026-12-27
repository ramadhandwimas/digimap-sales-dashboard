import {createHash} from "node:crypto";
import {copasDate,invoiceFingerprint} from "./copas-invoices";
const text=(v:unknown)=>String(v??"").trim();
const key=(v:unknown)=>text(v).toUpperCase();
const identity=(r:unknown[])=>[copasDate(r[0]),key(r[15]),key(r[1]),key(r[3]),key(r[4])].join("|");
export type CorrectionSelection={date:string;store:string;staffId:string;invoice:string;article:string;qty:number;amount:number;evidence:string};
export function planExactCorrection(input:CorrectionSelection,booked:unknown[][],raw:unknown[][],spw:unknown[][],excluded:(date:string,invoice:string)=>boolean,uncertain:ReadonlySet<unknown[]>=new Set()){
 if(input.store!=="M238"||!/^\d{4}-\d{2}-\d{2}$/.test(input.date)||![input.staffId,input.invoice,input.article].every(x=>typeof x==="string"&&!!x.trim())||!Number.isSafeInteger(input.qty)||input.qty<1||input.qty>1000||!Number.isSafeInteger(input.amount)||input.amount<=0||typeof input.evidence!=="string"||input.evidence.trim().length<4||input.evidence.length>160)throw Error("Data bukti invoice tidak valid.");
 if(excluded(input.date,input.invoice))throw Error("Invoice exchange/cancel tidak bisa dikoreksi melalui Cut Off.");
 const selected=[input.date,input.store,key(input.staffId),key(input.invoice),key(input.article)].join("|");
 const match=(rows:unknown[][])=>rows.map((row,index)=>({row,index})).filter(x=>identity(x.row)===selected);
 const a=match(booked),b=match(raw),c=match(spw);
 if(a.length!==1||b.length!==1||c.length!==1)throw Error("Baris tidak unik atau sumber tidak lengkap. Tidak ada koreksi otomatis.");
 const old=a[0].row,reference=b[0].row,active=c[0].row;
 if(Number(reference[7])!==input.qty||Number(reference[8])!==input.amount||Number(active[8])!==input.amount)throw Error("Bukti POS belum cocok dengan RAW dan nominal SPW.");
 const oldQty=Number(old[7]),oldAmount=Number(old[8]);if(!Number.isSafeInteger(oldQty)||oldQty<1||!Number.isSafeInteger(oldAmount)||oldAmount<=0)throw Error("Qty/nominal lama tidak valid.");
 if(Number(active[7])!==input.qty&&(oldAmount!==input.amount||!uncertain.has(active)))throw Error("Qty SPW tidak sesuai bukti POS atau perubahan nominal belum didukung semua sumber. Perbaiki SPW terlebih dahulu.");
 if(oldQty===input.qty&&oldAmount===input.amount)throw Error("Data Copas sudah sesuai bukti POS.");
 const planId=createHash("sha256").update(JSON.stringify([input,a[0].index,old,reference,active])).digest("hex");
 return {planId,rowNumber:a[0].index+2,before:{qty:oldQty,amount:oldAmount},after:{qty:input.qty,amount:input.amount},original:old.slice(0,17),fingerprint:invoiceFingerprint(old),referenceFingerprint:invoiceFingerprint(reference),activeFingerprint:invoiceFingerprint(active)};
}
