"use client";

import {useEffect,useState} from "react";
import {swrJson} from "@/lib/m238-client-cache";
import IncentivePictureShare from "./incentive-picture-share";

const categories=[
 ["mac","Mac"],["iphone","iPhone"],["ipad","iPad"],["watch","Apple Watch"],["accessories","ACC"],["qoala","Qoala"],
] as const;
type Category=typeof categories[number][0];
type IncentiveData={
 from:string;to:string;total:number;
 rows:Array<{id:string;name:string;incentive:Record<Category|"total",number>;qty:Record<Category,number>}>;
};
const money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const number=new Intl.NumberFormat("id-ID");
const dateLabel=new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"});
const formatDate=(value:string)=>dateLabel.format(new Date(`${value}T00:00:00+07:00`));

export default function MobileTeamIncentive({from,to}:{from:string;to:string}){
 const key=`${from}/${to}`,url=`/api/incentive-range?from=${from}&to=${to}`;
 const[data,setData]=useState<IncentiveData|null>(null),[error,setError]=useState(""),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;
  const warn=()=>{if(active)setError(key)};
  setError("");
  void swrJson<IncentiveData>(url,60000,(result)=>{
   if(!active)return;
   if(result.from!==from||result.to!==to||!Array.isArray(result.rows)||!Number.isFinite(result.total)){warn();return}
   setData(result);
  },{force:retry>0,scope:"team-incentive",retries:0,timeoutMs:20000,persist:false,onRefreshError:warn}).catch(warn);
  return()=>{active=false};
 },[from,to,key,url,retry]);
 const result=data?.from===from&&data.to===to?data:null;
 return <section className="m238m-stack" aria-label="Estimasi Incentive staff">
  <div className="m238m-card m238m-incentive-intro">
   <h2>Estimasi Incentive</h2>
   <span>{formatDate(from)}{from!==to?` – ${formatDate(to)}`:""}</span>
   {result?<div><span>Total tim</span><strong>{money.format(result.total)}</strong></div>:null}
   <p>Dihitung dari transaksi yang sudah masuk Data Copas. Ini estimasi, bukan status pencairan.</p>
  </div>
  {error===key?<div className="m238m-card m238m-copy-card"><p role="alert">{result?"Gagal memperbarui estimasi. Menampilkan data terakhir untuk periode ini.":"Estimasi belum bisa dimuat."}</p><button type="button" className="m238m-target-actual-toggle" onClick={()=>setRetry(n=>n+1)}>Coba lagi</button></div>:null}
  {!result&&error!==key?<p role="status" className="m238m-empty">Memuat estimasi Incentive…</p>:null}
  {result&&result.rows.length===0?<p className="m238m-empty">Belum ada data staff untuk periode ini.</p>:null}
  {result&&result.rows.length>0&&error!==key?<IncentivePictureShare key={key} data={result}/>:null}
  {result?.rows.map(row=><details key={row.id} className="m238m-card m238m-incentive-staff">
   <summary><strong>{row.name}</strong><b>{money.format(row.incentive.total)}</b></summary>
   <dl>{categories.map(([id,label])=><div key={id}><dt>{label} <small>{number.format(row.qty[id])} qty</small></dt><dd>{money.format(row.incentive[id])}</dd></div>)}</dl>
  </details>)}
 </section>
}
