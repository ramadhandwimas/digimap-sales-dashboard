"use client";
import {useEffect,useState} from "react";
import IntradayTrafficCard from "@/components/intraday-traffic-card";
import {makeDailySalesPicture} from "@/components/daily-sales-alerts";
import {demoDailyReport,demoDailyFocus} from "@/lib/m238-sales-update-demo";
export default function SalesUpdatePreview(){
 const [url,setURL]=useState(""),[error,setError]=useState("");
 useEffect(()=>{let active=true,created="";makeDailySalesPicture(demoDailyReport,demoDailyFocus,"14.00").then(blob=>{if(active){created=URL.createObjectURL(blob);setURL(created)}}).catch(()=>{if(active)setError("Gambar belum bisa dibuat.")});return()=>{active=false;if(created)URL.revokeObjectURL(created)}},[]);
 return <div className="m238m-app m238m-workspace-preview" data-theme="classic" data-motion="instant"><main className="p-4"><a href="/workspace-preview" className="text-sm font-bold text-blue-600">← Kembali ke preview</a><h1 className="mb-1 mt-4 text-2xl font-black">Daily Sales Staff</h1><p className="mb-4 text-sm font-semibold text-blue-700">PREVIEW · angka ilustrasi, bukan data penjualan toko</p><p className="my-3 text-xs font-semibold">Format asli Daily Sales Staff + ACC Fokus &amp; VAS · Target AR ACC 10%, VAS 5%, UPT 2,0</p><IntradayTrafficCard report={demoDailyReport}/><p className="my-3 text-xs text-slate-500">Contoh tampilan kartu di menu Daily Sales. Snapshot SF belum terhubung ke production.</p>{url?<><img className="w-full rounded-xl border" src={url} alt="Daily Sales Staff dengan AR ACC, VAS, UPT, Traffic dan CVR"/><a className="mt-4 block rounded-xl bg-blue-600 p-3 text-center font-bold text-white" href={url} download="M238-Daily-Sales-Staff-Contoh.png">Unduh gambar</a></>:<p role="status">{error||"Menyiapkan gambar..."}</p>}</main></div>
}
