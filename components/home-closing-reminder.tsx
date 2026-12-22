"use client";
import {useEffect,useState} from "react";
import {BellRing,ChevronRight} from "lucide-react";
import {getMonitor} from "@/lib/lob-monitor-client";
import {missingLobReports,reminderWindow,type RosterDays} from "@/lib/lob-report-reminders";

type Summary=ReturnType<typeof missingLobReports>;
const monthFmt=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"});
let saved:{key:string;at:number;value:Summary}|null=null;
const cacheMs=3*60_000;

export default function HomeClosingReminder({onOpen}:{onOpen:()=>void}){
  const [result,setResult]=useState<Summary>(null),[error,setError]=useState(false);
  useEffect(()=>{
    let active=true,busy=false,triesAt=0,rosterController:AbortController|undefined;
    const check=async(force=false)=>{
      const now=new Date(),{from,date}=reminderWindow(now),key=from+":"+date;
      if(document.visibilityState!=="visible"||busy)return;
      if(date<from){setResult(null);setError(false);return}
      if(!force&&saved?.key===key&&+now-saved.at<cacheMs){setResult(saved.value);return}
      if(!force&&+now-triesAt<45_000)return;
      triesAt=+now;busy=true;
      const controller=new AbortController();
      rosterController=controller;
      const timeout=window.setTimeout(()=>controller.abort(),6000);
      try{
        const [snapshot,roster]=await Promise.all([
          getMonitor(force),
          fetch("/api/lob-champion-roster?"+new URLSearchParams({from,date}),{cache:"no-store",signal:controller.signal})
            .then(async r=>{if(!r.ok)return {};const body=await r.json();return body.from===from&&body.date===date&&body.days?body.days as RosterDays:{}})
            .catch(()=>({})),
        ]);
        if(!active)return;
        const value=missingLobReports(snapshot,new Date(),roster);
        saved=value?{key,at:Date.now(),value}:null;
        setResult(value);setError(!value);
      }catch{if(active){saved=null;setResult(null);setError(true)}}
      finally{window.clearTimeout(timeout);busy=false}
    };
    const normal=()=>void check(),force=()=>void check(true);
    const start=window.setTimeout(normal,850),timer=window.setInterval(normal,45_000);
    document.addEventListener("visibilitychange",normal);
    window.addEventListener("m238:home-reminder-refresh",force);
    return ()=>{
      active=false;rosterController?.abort();
      window.clearTimeout(start);window.clearInterval(timer);
      document.removeEventListener("visibilitychange",normal);
      window.removeEventListener("m238:home-reminder-refresh",force);
    };
  },[]);
  if(!result?.rows.length&&!error)return null;
  const count=result?.rows.reduce((n,r)=>n+r.on.length+r.cover.length+r.unknown.length,0)??0;
  return <details className="m238m-home-reminder">
    <summary><BellRing size={20} aria-hidden="true"/><span><strong>Reminder LOB Champion</strong><small>{error?"Status belum bisa dicek":count+" laporan belum tercatat · Ketuk untuk lihat tanggal"}</small></span><ChevronRight size={17} aria-hidden="true"/></summary>
    <div className="reminder-body">
    {result?.rows.length?<><p>{monthFmt.format(new Date(result.date+"T00:00:00Z"))} · s.d. tanggal {Number(result.date.slice(-2))}</p>
    <ul>{result.rows.map(r=><li key={r.label}><strong>{r.name}</strong><small>{r.label}</small>
      {r.on.length?<div><b>Belum tercatat:</b> {r.on.join(", ")}</div>:null}
      {r.cover.length?<div><b>Belum tercatat, giliran pengganti:</b> {r.cover.join(", ")}</div>:null}
      {r.unknown.length?<div><b>Belum tercatat, jadwal belum terverifikasi:</b> {r.unknown.join(", ")}</div>:null}
    </li>)}</ul></>:<p>Data Trainer belum bisa diverifikasi. Ini bukan berarti laporannya belum masuk.</p>}
    <button type="button" onClick={onOpen}>Buka status per hari</button>
    </div>
    <style jsx>{`
      .m238m-home-reminder{min-width:0;width:100%;border:1px solid #f1cb75;border-radius:18px;background:#fffaec;color:#623709}
      summary{display:flex;align-items:center;gap:11px;padding:12px 13px;cursor:pointer;list-style:none}
      summary::-webkit-details-marker{display:none}
      summary span{display:grid;flex:1;gap:3px;min-width:0}
      summary strong{font-size:15px;font-weight:800}
      small{font-size:12px;line-height:1.35}
      .reminder-body{padding:0 13px 12px;font-size:13px}
      p{margin:0 0 8px}
      ul{list-style:none;margin:0 0 10px;padding:0;display:grid;gap:6px}
      li{border-top:1px solid currentColor;padding-top:6px}
      li small{margin-left:6px}
      button{background:none;border:0;color:inherit;font:inherit;font-weight:750;text-decoration:underline;cursor:pointer}
      :global(.dark) .m238m-home-reminder{background:#34270f;border-color:#775617;color:#ffe4a8}
    `}</style>
  </details>;
}
