"use client";
import {useState} from "react";
import type {CutoffReviewLine} from "@/lib/m238-cutoff-source";
type Plan={planId:string;rowNumber:number;before:{qty:number;amount:number};after:{qty:number;amount:number}};
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
export default function CutoffCorrection({date,store,line,demo=false,demoExpected}:{date:string;store:string;line:CutoffReviewLine;demo?:boolean;demoExpected?:{qty:number;amount:number}}){
 const[open,setOpen]=useState(false),[qty,setQty]=useState(""),[amount,setAmount]=useState(""),[evidence,setEvidence]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[plan,setPlan]=useState<Plan|null>(null);
 const reset=()=>{setPlan(null);setConfirmed(false);setNotice("")};
 const call=async(action:"preview"|"apply")=>{
  if(busy)return;setBusy(true);setNotice("");
  const selection={date,store,staffId:line.staffId,invoice:line.invoice,article:line.article,qty:Number(qty),amount:Number(amount),evidence:evidence.trim()};
  try{if(!Number.isSafeInteger(selection.qty)||selection.qty<1||!Number.isSafeInteger(selection.amount)||selection.amount<1||selection.evidence.length<4)throw Error("Isi Qty/nominal sesuai invoice POS dan bukti verifikasi.");
   if(demo){if(action==="preview"){if(!demoExpected||selection.qty!==demoExpected.qty||selection.amount!==demoExpected.amount)throw Error("Simulasi: bukti POS belum cocok dengan sumber RAW/SPW.");if(selection.qty===line.qty&&selection.amount===line.amount)throw Error("Data sudah sesuai.");setPlan({planId:"demo",rowNumber:23,before:{qty:line.qty,amount:line.amount},after:{qty:selection.qty,amount:selection.amount}})}else{setPlan(null);setNotice("Simulasi: koreksi dan arsip berhasil. Data toko tidak diubah.")}return}
   const r=await fetch("/api/cutoff-correction",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,selection,planId:plan?.planId,confirmed})});const result=await r.json();
   if(!r.ok)throw Error(result.error||"Koreksi belum berhasil.");
   if(action==="preview")setPlan(result);else{setPlan(null);setConfirmed(false);setNotice(result.message)}
  }catch(e){setPlan(null);setConfirmed(false);setNotice(e instanceof Error?e.message:"Koreksi belum berhasil.")}finally{setBusy(false)}
 };
 if(line.occurrences!==1||store!=="M238")return <p className="text-xs text-amber-700">Baris tidak unik atau bukan M238. Koreksi otomatis dikunci.</p>;
 return <div className="space-y-2 border-t pt-2">
 {!open?<button type="button" onClick={()=>{setOpen(true);if(demoExpected){setQty(String(demoExpected.qty));setAmount(String(demoExpected.amount))}}} className="min-h-11 w-full rounded-lg border border-blue-300 text-sm font-bold text-blue-700 dark:text-blue-200">Perbaiki baris ini (SPV)</button>:<>
 {demoExpected&&<p className="text-xs font-bold text-blue-700">{demo?"Contoh bukti POS":"Saran dari sumber pembanding"}: {demoExpected.qty} qty · {money(demoExpected.amount)}. {demo?"Gunakan referensi DEMO-POS-1.":"Wajib verifikasi invoice asli."}</p>}
 <p className="text-xs">Cek saran Qty dan nominal terhadap invoice POS asli, lalu sesuaikan jika perlu. Sistem hanya menerima nilai yang didukung sumber RAW/SPW. Bukti dan nilai lama akan diarsipkan, bukan menghapus invoice.</p>
 <label className="block text-xs font-bold">Qty di POS<input aria-label="Qty asli POS" disabled={busy} type="number" min={1} step={1} value={qty} onChange={e=>{setQty(e.target.value);reset()}} className="block min-h-11 w-full rounded-lg border p-2"/></label>
 <label className="block text-xs font-bold">Nominal di POS (Rp)<input aria-label="Nominal asli POS" disabled={busy} type="number" min={1} step={1} value={amount} onChange={e=>{setAmount(e.target.value);reset()}} className="block min-h-11 w-full rounded-lg border p-2"/></label>
 <label className="block text-xs font-bold">Bukti (nomor referensi invoice POS)<input aria-label="Bukti invoice POS" disabled={busy} maxLength={160} value={evidence} onChange={e=>{setEvidence(e.target.value);reset()}} className="block min-h-11 w-full rounded-lg border p-2"/></label>
 <button type="button" disabled={busy} onClick={()=>void call("preview")} className="min-h-11 w-full rounded-lg bg-blue-600 font-bold text-white">Cek rencana koreksi</button>
 {plan&&<div className="space-y-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900"><b>Data Copas baris {plan.rowNumber}</b><p>{plan.before.qty} qty · {money(plan.before.amount)} → {plan.after.qty} qty · {money(plan.after.amount)}</p><label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Saya sudah cek invoice POS asli dan setuju simpan serta arsipkan perubahan ini.</label><button type="button" disabled={busy||!confirmed} onClick={()=>void call("apply")} className="min-h-11 w-full rounded-lg bg-blue-700 font-bold text-white disabled:opacity-40">Konfirmasi &amp; Simpan Koreksi</button></div>}
 {notice&&<p role="status" className="rounded-lg border p-2 text-xs">{notice}</p>}
 <button type="button" disabled={busy} onClick={()=>{setOpen(false);reset()}} className="text-xs underline">Tutup koreksi</button>
 </>}
 </div>
}
