"use client";

import {useEffect,useState} from "react";
import type {DailyAccVendors} from "@/lib/m238-daily-acc-vendors";

const qty=new Intl.NumberFormat("id-ID");
const rupiah=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});

export default function MobileDailyAccVendors({date,updatedAt,accTotal}:{date:string;updatedAt?:string;accTotal:number}){
 const [state,setState]=useState<{data:DailyAccVendors|null;error:string}>({data:null,error:""});
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  const abort=new AbortController();
  setState({data:null,error:""});
  fetch(`/api/daily-acc-vendors?date=${encodeURIComponent(date)}`,{signal:abort.signal,cache:"no-store"})
   .then(async res=>{const data=await res.json();if(!res.ok||data.date!==date||!Array.isArray(data.vendors))throw new Error(data.error);return data as DailyAccVendors})
   .then(data=>{if(!abort.signal.aborted)setState({data,error:""})})
   .catch(()=>{if(!abort.signal.aborted)setState({data:null,error:"Penjualan per vendor belum bisa dimuat."})});
  return()=>abort.abort();
 },[date,updatedAt,retry]);
 const data=state.data?.date===date?state.data:null;
 return <section aria-label="Penjualan ACC per vendor" className="m238m-stack">
  <div className="m238m-section-head"><h2>ACC per Vendor</h2><span>Qty · Value</span></div>
  {state.error?<div className="m238m-card m238m-empty"><span role="alert">{state.error}</span> <button type="button" onClick={()=>setRetry(x=>x+1)}>Coba lagi</button></div>
   :!data?<div className="m238m-card m238m-empty" role="status">Memuat penjualan per vendor…</div>
   :!data.vendors.length&&accTotal===0?<div className="m238m-card m238m-empty">Belum ada penjualan ACC pada tanggal ini.</div>
   :<div className="m238m-list">
    {data.total.value!==accTotal?<div className="m238m-card m238m-empty" role="status">Total vendor dan ACC Today belum sama. Muat ulang sebelum dipakai untuk laporan.</div>:null}
    {data.vendors.map(v=><div key={v.vendor} className="m238m-card m238m-product-detail-row"><div><strong>{v.vendor}</strong><span>{qty.format(v.qty)} qty</span></div><b>{rupiah.format(v.value)}</b></div>)}
    {data.vendors.length?<div className="m238m-card m238m-product-detail-row"><div><strong>Total ACC</strong><span>{qty.format(data.total.qty)} qty</span></div><b>{rupiah.format(data.total.value)}</b></div>:null}
   </div>}
 </section>;
}
