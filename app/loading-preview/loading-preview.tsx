"use client";
import {useState,useRef,useEffect} from "react";
import {M238HandLoader,PullRefreshIndicator} from "@/components/m238-hand-loader";
import {useM238PullRefresh} from "@/components/use-m238-pull-refresh";
export default function LoadingPreview(){
 const [count,setCount]=useState(0),timer=useRef<number|null>(null);
 useEffect(()=>()=>{if(timer.current!==null)window.clearTimeout(timer.current)},[]);
 const pull=useM238PullRefresh(()=>new Promise<void>(resolve=>{timer.current=window.setTimeout(()=>{setCount(n=>n+1);timer.current=null;resolve()},2300)}));
 return <div ref={pull.rootRef} className="m238m-app m238m-workspace-preview" data-theme="classic" data-motion="smooth">
  <header className="m238m-header"><div><span>M238 Dashboard</span><strong>Digimap PIM 2</strong></div><button className="rounded-full border bg-white px-4 py-2 text-sm font-bold" onClick={()=>void pull.trigger()} disabled={pull.busy} aria-label="Refresh preview">Refresh</button><PullRefreshIndicator distance={pull.distance} busy={pull.busy}/></header>
  <main className="m238m-content space-y-4"><a href="/workspace-preview" className="text-sm text-blue-700 font-bold">← Preview</a><div className="rounded-2xl border bg-white p-4"><p className="text-xs font-semibold text-blue-700">PREVIEW • ILUSTRASI</p><h1 className="text-xl font-black mt-2">Loading tangan M238</h1><p className="mt-1 text-sm text-slate-600">Tarik dari atas, lalu lepas saat muncul “Lepas untuk refresh”. Atau tekan Refresh untuk simulasi 2,3 detik. Data tidak bergeser saat loading.</p></div>
  <section className="rounded-2xl border bg-white p-4"><span className="text-xs text-slate-500">Contoh loading lama · jari mengetuk bergantian</span><div className="grid min-h-40 place-items-center"><M238HandLoader label="Memuat data…"/></div></section>
  <section className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-500">Contoh data sebelumnya tetap terlihat</p><strong className="block mt-2 text-2xl font-black">Rp280.800.000</strong><p className="mt-1 text-sm text-slate-500" role="status">{pull.busy?"Simulasi sedang memperbarui data":count?`Simulasi selesai ${count}×`:"Siap untuk refresh"}</p></section>
  <section className="rounded-2xl border bg-white p-4 text-sm text-slate-600">Gerakan horizontal, scroll biasa, dan tarik pendek tidak memicu permintaan refresh. Animasi mengikuti setelan pengurangan gerakan perangkat.</section>
  </main></div>;
}
