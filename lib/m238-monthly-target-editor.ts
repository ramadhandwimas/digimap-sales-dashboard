// Config Q:U is the existing monthly target table. Q contains month labels/formulas.
export const TARGET_CONFIG_RANGE="Config!A1:Z120";
export const TARGET_CONFIG_ROWS=120;
export type StoreTarget={amount:number;device:number;accessories:number;vas:number};
const label=(period:string)=>new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(period+"-01T00:00:00Z"));
export const validTargetMonth=(period:string)=>/^20(?:2[5-9]|[3-9]\d)-(?:0[1-9]|1[0-2])$/.test(period);
const clean=(value:unknown)=>String(value??"").trim();
const rupiah=(value:unknown)=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0?value:null;
export function targetEntry(rows:unknown[][],period:string){
 if(!validTargetMonth(period))throw Error("Bulan tidak valid.");
 const month=label(period),matches=rows.flatMap((r,i)=>clean(r[16]).toLowerCase()===month.toLowerCase()?[i+1]:[]);
 if(matches.length>1)throw Error("Ada duplikat bulan di Config. Target tidak diubah.");
 const existing=matches[0];
 // Existing rows 1–37 contain 2025–2027. Allocate a fixed, non-overlapping
 // slot for each later month so concurrent edits of different months cannot collide.
 const year=Number(period.slice(0,4)),m=Number(period.slice(5,7));
 const row=existing??(year>=2028?38+(year-2028)*12+m-1:0);
 if(!row||row>TARGET_CONFIG_ROWS)throw Error("Baris bulan belum tersedia dalam tabel Config.");
 if(!existing&&rows[row-1]?.slice(16,21).some(v=>clean(v)!==""))throw Error("Baris tujuan Config sudah terisi. Target tidak diubah.");
 const values=(rows[row-1]||[]).slice(17,21);
 const [amount,device,accessories,vas]=Array.from({length:4},(_,i)=>rupiah(values[i]));
 return {period,month,row,existing:!!existing,configured:amount!==null&&amount>0,targets:{amount,device,accessories,vas},revision:JSON.stringify([existing?month:null,...Array.from({length:4},(_,i)=>values[i]??null)])};
}
export function validateStoreTarget(amount:unknown,accessories:unknown,vas:unknown):StoreTarget{
 const a=rupiah(amount),c=rupiah(accessories),v=rupiah(vas);
 if(a===null||a<=0||c===null||v===null)throw Error("Masukkan target Value, ACC dan VAS dalam rupiah utuh. Value harus lebih dari nol.");
 if(c>a||v>a-c)throw Error("Target ACC + VAS tidak boleh melebihi target Value.");
 return {amount:a,device:a-c-v,accessories:c,vas:v};
}
export function targetWrite(entry:ReturnType<typeof targetEntry>,target:StoreTarget){
 const amounts=[target.amount,target.device,target.accessories,target.vas];
 return {range: entry.existing?`Config!R${entry.row}:U${entry.row}`:`Config!Q${entry.row}:U${entry.row}`,values:[entry.existing?amounts:[entry.month,...amounts]]};
}
