"use client";
import {useEffect,useState} from "react";
import {BellRing} from "lucide-react";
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

  const count=result?.rows.reduce((n,r)=>n+r.on.length+r.cover.length+r.unknown.length,0)??0;
  return <details className="m238m-home-reminder">
    <summary aria-label="Reminder LOB Champion"><BellRing size={19} aria-hidden="true"/>{count||error?<span className="reminder-badge">{error?"!":count}</span>:null}</summary>
    <div className="reminder-body"><strong>Reminder LOB Champion</strong><p>{error?"Status belum bisa dicek":result?count+" laporan belum masuk":"Status sedang dimuat atau belum ada periode laporan."}</p>
    {result?.rows.length?<><p>{monthFmt.format(new Date(result.date+"T00:00:00Z"))} · s.d. tanggal {Number(result.date.slice(-2))}</p>
    <ul>{result.rows.map(r=><li key={r.label}><strong>{r.name}</strong><small>{r.label}</small>
      {r.on.length?<div><b>Belum report:</b> {r.on.join(", ")}</div>:null}
      {r.cover.length?<div><b>Belum report Store (Champion OFF):</b> {r.cover.join(", ")}</div>:null}
      {r.unknown.length?<div><b>Belum report (jadwal belum terverifikasi):</b> {r.unknown.join(", ")}</div>:null}
    </li>)}</ul></>:<p>{error?"Data Trainer belum bisa diverifikasi. Ini bukan berarti laporannya belum masuk.":result?"Tidak ada laporan yang tertunda.":"Status belum tersedia."}</p>}
    <button type="button" onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");onOpen()}}>Buka status per hari</button>
    </div>
    <style jsx>{`
      .m238m-home-reminder{position:relative;flex:none;color:inherit}
      summary{position:relative;display:grid;place-items:center;width:40px;height:40px;border-radius:14px;background:var(--m-surface,#fff);border:1px solid #dce3ed;cursor:pointer;list-style:none;color:#755016}
      summary::-webkit-details-marker{display:none}
      .reminder-badge{position:absolute;top:-5px;right:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:99px;background:#ba4b17;color:white;font-size:10px;font-weight:900;display:grid;place-items:center}
      .reminder-body{position:fixed;z-index:120;top:calc(env(safe-area-inset-top) + 65px);right:12px;left:12px;max-width:420px;margin-left:auto;max-height:55vh;overflow:auto;border:1px solid #f1cb75;border-radius:18px;background:#fffaec;color:#623709;padding:14px;font-size:13px;box-shadow:0 12px 35px #18234544}
      .reminder-body>strong{display:block;font-size:15px;margin-bottom:5px}
      small{font-size:12px;line-height:1.35}
      p{margin:0 0 8px}
      ul{list-style:none;margin:0 0 10px;padding:0;display:grid;gap:6px}
      li{border-top:1px solid currentColor;padding-top:6px}
      li small{margin-left:6px}
      button{background:none;border:0;color:inherit;font:inherit;font-weight:750;text-decoration:underline;cursor:pointer}
      :global(.dark) .m238m-home-reminder{background:#34270f;border-color:#775617;color:#ffe4a8}
    `}</style>
  </details>;
}
