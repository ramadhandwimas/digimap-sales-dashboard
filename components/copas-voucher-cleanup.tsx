"use client";
import {useRef,useState} from "react";
import {CircleCheck,ReceiptText,Trash2} from "lucide-react";
import type {VoucherReview} from "@/lib/copas-voucher-cleanup";
const rupiah=(amount:number)=>"Rp"+new Intl.NumberFormat("id-ID",{maximumFractionDigits:0}).format(amount);
const thisMonth=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit"}).format(new Date());
const demoPlan=(period:string):VoucherReview=>({period,planId:"demo",count:3,qty:3,amount:3500000,uncertainCount:0,canApply:true,items:[
 {row:2,date:period+"-04",invoice:"DEMO10001",article:"ZZZMAPLVCR",description:"Voucher MAP",staff:"Staff A",qty:1,amount:500000},
 {row:7,date:period+"-17",invoice:"DEMO10002",article:"ZZZMAPTVCR",description:"Voucher MAP",staff:"Staff B",qty:1,amount:1000000},
 {row:15,date:period+"-24",invoice:"DEMO10003",article:"ZZZMAPLVCR",description:"Voucher MAP",staff:"Staff C",qty:1,amount:2000000},
]});
export default function CopasVoucherCleanup({demo=false,onBusyChange,onChanged}:{demo?:boolean;onBusyChange?:(busy:boolean)=>void;onChanged?:()=>void|Promise<void>}){
 const [period,setPeriod]=useState(()=>demo?"2026-12":thisMonth()),[plan,setPlan]=useState<VoucherReview|null>(null),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false),[notice,setNotice]=useState<{ok:boolean;text:string}|null>(null),[demoDeleted,setDemoDeleted]=useState(false);
 const active=useRef(false);
 async function run(action:"check"|"delete"){
  if(active.current||action==="delete"&&(!confirm||!plan?.count))return;
  active.current=true;setBusy(true);onBusyChange?.(true);setNotice(null);
  if(action==="check")setPlan(null);
  try{
   if(demo){
    if(action==="check"){const sample=demoPlan(period);setPlan(demoDeleted?{...sample,count:0,qty:0,amount:0,items:[]}:sample)}
    else{setDemoDeleted(true);setPlan(null);setNotice({ok:true,text:"Simulasi: 3 voucher diarsipkan. Data toko tidak diubah."})}
    return;
   }
   const response=await fetch("/api/copas-vouchers",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,period,planId:plan?.planId,confirm:action==="delete"}),cache:"no-store"});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||"Pemeriksaan voucher gagal.");
   if(action==="check")setPlan(result);
   else{
    setPlan(null);setNotice({ok:!result.warning,text:result.message+(result.warning?" "+result.warning:"")});
    window.dispatchEvent(new CustomEvent("m238:data-activity",{detail:{label:"Bersihkan Voucher Data Copas",timestamp:new Date().toISOString(),detail:`${result.count} baris · ${rupiah(result.amount)}`}}));
    Promise.resolve(onChanged?.()).catch(()=>{});
   }
  }catch(e){setNotice({ok:false,text:e instanceof Error?e.message:"Koneksi terputus. Cek ulang sebelum menghapus."});setPlan(null)}
  finally{setConfirm(false);active.current=false;setBusy(false);onBusyChange?.(false)}
 }
 return <section aria-label="Bersihkan voucher" className="space-y-3 rounded-2xl border bg-white p-4 dark:bg-slate-950">
  <div className="flex items-center gap-3"><span className="rounded-xl bg-blue-50 p-2 text-blue-600 dark:bg-blue-950"><ReceiptText size={20}/></span><div><h3 className="font-extrabold">Bersihkan Voucher</h3><p className="text-xs text-slate-500">Data Copas · M238 · SPV</p></div></div>
  <label className="block text-xs font-bold text-slate-500">Bulan<input type="month" value={period} disabled={busy} onChange={e=>{setPeriod(e.target.value);setPlan(null);setConfirm(false);setNotice(null);setDemoDeleted(false)}} className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border bg-transparent px-3 text-sm font-semibold text-slate-900 dark:text-white"/></label>
  <button type="button" disabled={busy||!period} onClick={()=>void run("check")} className="min-h-11 w-full rounded-xl bg-blue-600 px-3 text-sm font-bold text-white disabled:opacity-50">{busy?"Memproses…":plan?"Cek Ulang":"Cek Voucher"}</button>
  {notice&&<div role="status" className={`rounded-xl p-3 text-sm font-semibold ${notice.ok?"bg-emerald-50 text-emerald-800":"bg-amber-50 text-amber-800"}`}>{notice.ok&&<CircleCheck className="mr-1 inline size-4"/>}{notice.text}</div>}
  {plan&&<div className="space-y-3">
   <div className={`rounded-xl p-3 ${plan.count?"bg-amber-50 text-amber-900":"bg-emerald-50 text-emerald-800"}`}><div className="flex items-center justify-between gap-2 text-sm"><b>{plan.count} baris voucher</b><b>{rupiah(plan.amount)}</b></div><p className="mt-1 text-xs">{plan.count?"Tidak termasuk penjualan.":"Tidak ada voucher yang perlu dihapus pada bulan ini."}</p></div>
   {plan.uncertainCount>0&&<p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-800">{plan.uncertainCount} baris perlu pemeriksaan manual; tidak ikut dihapus.</p>}
   {!!plan.count&&<><details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-bold">Lihat daftar voucher ({plan.count})</summary><div className="mt-2 max-h-72 space-y-1 overflow-y-auto">{plan.items.map(item=><div key={item.row} className="border-b p-2 text-xs last:border-b-0"><div className="flex flex-wrap justify-between gap-1 font-bold"><span>{item.date.slice(8)} · {item.invoice}</span><span>{rupiah(item.amount)}</span></div><p className="mt-1 text-slate-500">{item.article} · {item.staff||"Staff tidak diketahui"} · Qty {item.qty}</p></div>)}</div></details>
   <p className="text-xs text-slate-500">Hanya baris voucher MAP yang terdeteksi. Salinan lengkap otomatis masuk arsip; produk lain dalam invoice tetap aman.</p>
   {!plan.canApply?<p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">Penghapusan hanya di Vercel production (maksimal 1.000 baris per pemeriksaan).</p>:confirm?<div className="space-y-2 rounded-xl border border-rose-200 p-3"><p className="text-sm font-bold text-rose-800">Hapus {plan.count} baris voucher senilai {rupiah(plan.amount)}?</p><div className="grid grid-cols-2 gap-2"><button type="button" disabled={busy} onClick={()=>setConfirm(false)} className="min-h-11 rounded-xl border text-xs font-bold">Batal</button><button type="button" disabled={busy} onClick={()=>void run("delete")} className="min-h-11 rounded-xl bg-rose-600 text-xs font-bold text-white disabled:opacity-50">{demo?"Simulasi Hapus":"Konfirmasi Hapus"}</button></div></div>:<button type="button" disabled={busy} onClick={()=>setConfirm(true)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 px-3 text-sm font-bold text-rose-700"><Trash2 size={17}/>Hapus Voucher</button>}
   </>}
  </div>}
 </section>
}
