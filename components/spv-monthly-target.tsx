"use client";
import {useEffect,useState} from "react";
import {CalendarDays,CheckCircle,Save,Target} from "lucide-react";
import {overviewPeriodYears} from "@/lib/m238-overview-period";
import type {targetEntry} from "@/lib/m238-monthly-target-editor";
type Entry=ReturnType<typeof targetEntry>;
const fmt=new Intl.NumberFormat("id-ID");
const today=()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date());
const months=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat("id-ID",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(2026,i,1))));
const display=(v:number|null)=>v===null?"":fmt.format(v);
const parse=(s:string)=>s===""?null:Number(s.replace(/\D/g,""));
const start=()=>{const now=today();return now.slice(5,7)==="12"?`${Number(now.slice(0,4))+1}-01`:now.slice(0,7)};
export default function SpvMonthlyTarget(){
 const [period,setPeriod]=useState(start),[entry,setEntry]=useState<Entry|null>(null),[amount,setAmount]=useState(""),[acc,setAcc]=useState(""),[vas,setVas]=useState(""),[busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState(false),[reload,setReload]=useState(0);
 const fill=(data:Entry)=>{setEntry(data);setAmount(display(data.targets.amount));setAcc(display(data.targets.accessories));setVas(display(data.targets.vas))};
 useEffect(()=>{const controller=new AbortController();setBusy(true);setEntry(null);setError("");setSaved(false);setAmount("");setAcc("");setVas("");
  fetch(`/api/spv/monthly-target?period=${period}`,{cache:"no-store",signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||"Target tidak dapat dimuat.");if(!controller.signal.aborted)fill(d)}).catch(e=>{if(!controller.signal.aborted)setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setBusy(false)});
  return()=>controller.abort()
 },[period,reload]);
 const total=parse(amount),accessories=parse(acc),service=parse(vas),device=total!==null&&accessories!==null&&service!==null?total-accessories-service:null;
 const valid=total!==null&&Number.isSafeInteger(total)&&total>0&&accessories!==null&&Number.isSafeInteger(accessories)&&service!==null&&Number.isSafeInteger(service)&&device!==null&&device>=0;
 const change=(setter:(v:string)=>void,v:string)=>{const raw=v.replace(/\D/g,"").slice(0,13);setter(raw?fmt.format(Number(raw)):"");setSaved(false)};
 const selectPeriod=(p:string)=>{if(p===period)return;if(entry&&!saved&&(parse(amount)!==entry.targets.amount||parse(acc)!==entry.targets.accessories||parse(vas)!==entry.targets.vas)&&!window.confirm("Perubahan belum disimpan. Ganti bulan?"))return;setEntry(null);setPeriod(p)};
 async function save(){
  if(!entry||!valid||saving||entry.period!==period)return;
  if(!window.confirm(`Simpan target ${entry.month} sebesar Rp${fmt.format(total!)} ke dashboard M238?`))return;
  setSaving(true);setError("");setSaved(false);
  try{const r=await fetch("/api/spv/monthly-target",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({period,revision:entry.revision,amount:total,accessories,vas:service})});const d=await r.json();if(!r.ok)throw Error(d.error||"Target gagal disimpan.");fill(d);setSaved(true);try{localStorage.setItem("m238:target-revision",String(Date.now()));sessionStorage.setItem("m238:target-changed",period)}catch{}}
  catch(e){setError(e instanceof Error?e.message:"Gagal menyimpan target.")}finally{setSaving(false)}
 }
 return <section className="spv-panel spv-monthly-target">
 <div className="spv-target-title"><Target size={22}/><div><h2>Target Toko</h2><p>Atur target bulanan M238. Bobot harian, mingguan dan staff mengikuti Config yang sudah ada.</p></div></div>
 <div className="spv-target-period"><label>Tahun<select disabled={saving} value={period.slice(0,4)} onChange={e=>selectPeriod(e.target.value+period.slice(4))}>{overviewPeriodYears(today()).map(y=><option key={y}>{y}</option>)}</select></label><label>Bulan<select disabled={saving} value={period.slice(5,7)} onChange={e=>selectPeriod(period.slice(0,5)+e.target.value)}>{months.map((m,i)=><option value={String(i+1).padStart(2,"0")} key={m}>{m}</option>)}</select></label></div>
 {busy?<p role="status">Memuat target dari Config…</p>:entry?<><div className="spv-target-summary"><CalendarDays size={18}/><div><small>{entry.month}</small><strong>{entry.configured?"Target tersimpan":"Belum ada target"}</strong></div></div>
 <form onSubmit={e=>{e.preventDefault();void save()}}><div className="spv-target-fields">
 {([{name:"Target Total Sales",value:amount,set:setAmount},{name:"Target Accessories",value:acc,set:setAcc},{name:"Target VAS",value:vas,set:setVas}]).map(({name,value,set})=><label key={name}>{name}<span><b>Rp</b><input value={value} onChange={e=>change(set,e.target.value)} placeholder="0" inputMode="numeric" autoComplete="off" disabled={saving} required/></span></label>)}
 <label>Target Device <small>Otomatis</small><output>Rp{device===null?"—":fmt.format(device)}</output></label></div>
 {device!==null&&device<0?<p role="alert" className="spv-error">Target ACC + VAS melebihi Total Sales.</p>:null}
 <button className="spv-download" disabled={!valid||saving||saved}><Save size={18}/>{saving?"Menyimpan & memverifikasi…":saved?"Target tersimpan":"Simpan Target"}</button></form>
 {saved?<div className="spv-target-success" role="status"><CheckCircle size={19}/><div><strong>Target tersimpan di Config</strong><p>Target akan dipakai oleh laporan dan pencapaian staff.</p><a href={`/?targetPeriod=${period}`}>Lihat dashboard →</a></div></div>:null}</>:null}
 {error?<div className="spv-error" role="alert">{error}<button onClick={()=>setReload(v=>v+1)} disabled={saving}>Muat ulang</button></div>:null}
 </section>
}
