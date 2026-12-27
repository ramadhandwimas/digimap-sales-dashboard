import {getSheetRangesFresh,appendSheetValues} from "@/lib/google-sheets";
import {OVERRIDE_RANGE,eventCells,parseOverrideRows,type OverrideEvent} from "@/lib/price-ticket-fixed-audit";
export type OverrideStore={ready:boolean;events:OverrideEvent[];warning:string|null};
const blockedIds=new Set(["160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0","1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk","11ySdRG86ZvJTWfyULrW3mg09jQ9l0BJLLfuPBcI8-ak"]);
function credentials(){const id=process.env.M238_PRICE_TICKET_OVERRIDE_SPREADSHEET_ID,email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;return id&&email&&key&&/^[A-Za-z0-9_-]{20,}$/.test(id)&&!blockedIds.has(id)?{id,email,key}:null;}
export async function readFixedOverrideStore():Promise<OverrideStore>{
 const c=credentials();if(!c)return{ready:false,events:[],warning:"Penyimpanan koreksi privat belum tersambung. Harga Pricelist resmi tetap tersedia; simpan koreksi dinonaktifkan."};
 try{const [rows]=await getSheetRangesFresh(c.id,[OVERRIDE_RANGE],c.email,c.key);return{ready:true,events:parseOverrideRows(rows??[]),warning:null}}
 catch{return{ready:false,events:[],warning:"Riwayat koreksi belum terverifikasi. Hanya harga Pricelist resmi ditampilkan; koreksi tidak dapat disimpan."}}
}
export async function appendFixedOverride(event:OverrideEvent){
 const c=credentials();if(!c)throw Error("Penyimpanan koreksi privat belum tersambung.");
 await appendSheetValues(c.id,"'Price Ticket Overrides'!A:N",[eventCells(event)],c.email,c.key,"RAW");
 return readFixedOverrideStore();
}
