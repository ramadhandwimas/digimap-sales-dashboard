"use client";

import {useEffect,useState} from "react";
import {unsoldDailyAccStaff,type AccRosterStaff,type DailyAccVendors} from "@/lib/m238-daily-acc-vendors";

const qty=new Intl.NumberFormat("id-ID");
const rupiah=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});

export default function MobileDailyAccVendors({date,updatedAt,accTotal,staff}:{date:string;updatedAt?:string;accTotal:number;staff:readonly AccRosterStaff[]}){
 const [state,setState]=useState<{data:DailyAccVendors|null;error:string}>({data:null,error:""});
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  const abort=new AbortController();
  setState({data:null,error:""});
  fetch(`/api/daily-acc-vendors?date=${encodeURIComponent(date)}`,{signal:abort.signal,cache:"no-store"})
   .then(async res=>{const data=await res.json();if(!res.ok||data.date!==date||!Array.isArray(data.vendors)||!Array.isArray(data.soldStaffIds)||!data.vendors.every((v:DailyAccVendors["vendors"][number])=>Array.isArray(v.soldStaffIds)))throw new Error(data.error);return data as DailyAccVendors})
   .then(data=>{if(!abort.signal.aborted)setState({data,error:""})})
   .catch(()=>{if(!abort.signal.aborted)setState({data:null,error:"Penjualan per vendor belum bisa dimuat."})});
  return()=>abort.abort();
 },[date,updatedAt,retry]);
 const data=state.data?.date===date?state.data:null;
 const balanced=!!data&&data.total.value===accTotal;
 const roster=staff.filter(s=>s.scheduledForSales===true);
 const missing=data&&balanced?unsoldDailyAccStaff(roster,data.soldStaffIds):[];
 const names=(people:AccRosterStaff[])=>people.length?<ul style={{margin:"0.45rem 0 0",paddingInlineStart:"1.2rem"}}>{people.map(p=><li key={p.id}>{p.name}</li>)}</ul>:null;
 return <section aria-label="Penjualan ACC per vendor" className="m238m-stack">
  {data&&balanced?<div className="m238m-card" aria-label="Staf belum jual ACC">
    <div className="m238m-section-head"><h2>Belum jual ACC</h2>{roster.length?<span>{qty.format(missing.length)} staf</span>:null}</div>
    {!roster.length?<small>Daftar staf terjadwal belum tersedia. Muat ulang untuk cek.</small>:missing.length?names(missing):<small>Semua staf terjadwal sudah jual ACC.</small>}
   </div>:null}
  <div className="m238m-section-head"><h2>ACC per Vendor</h2><span>Qty · Value</span></div>
  {state.error?<div className="m238m-card m238m-empty"><span role="alert">{state.error}</span> <button type="button" onClick={()=>setRetry(x=>x+1)}>Coba lagi</button></div>
   :!data?<div className="m238m-card m238m-empty" role="status">Memuat penjualan per vendor…</div>
   :!data.vendors.length&&accTotal===0?<div className="m238m-card m238m-empty">Belum ada penjualan ACC pada tanggal ini.</div>
   :<div className="m238m-list">
    {!balanced?<div className="m238m-card m238m-empty" role="status">Total vendor dan ACC Today belum sama. Muat ulang sebelum dipakai untuk laporan.</div>:null}
    {data.vendors.map(v=>{
     const head=<><div><strong>{v.vendor}</strong><span>{qty.format(v.qty)} qty</span></div><b>{rupiah.format(v.value)}</b></>;
     if(!balanced||!roster.length||v.unassigned)return <div key={v.vendor} className="m238m-card m238m-product-detail-row">{head}</div>;
     const pending=unsoldDailyAccStaff(roster,v.soldStaffIds);
     return <details key={v.vendor} className="m238m-card"><summary className="m238m-product-detail-row" style={{cursor:"pointer"}}><div><strong>{v.vendor}</strong><span>{qty.format(v.qty)} qty · {qty.format(pending.length)} staf belum jual</span></div><b>{rupiah.format(v.value)}</b></summary>
      <div style={{padding:"0 1rem 0.85rem"}}><small>{pending.length?"Staf terjadwal yang belum jual vendor ini:":"Semua staf terjadwal sudah jual vendor ini."}</small>{names(pending)}</div>
     </details>;
    })}
    {data.vendors.length?<div className="m238m-card m238m-product-detail-row"><div><strong>Total ACC</strong><span>{qty.format(data.total.qty)} qty</span></div><b>{rupiah.format(data.total.value)}</b></div>:null}
   </div>}
 </section>;
}
