"use client";
import {useEffect,useId,useRef,useState} from "react";
import {BellRing,Share2,X} from "lucide-react";
import {lobReminderMessage,reminderWhatsAppUrl} from "@/lib/reminder-whatsapp";
import {getMonitor} from "@/lib/lob-monitor-client";
import {missingLobReports,reminderWindow,type RosterDays} from "@/lib/lob-report-reminders";

type Summary=ReturnType<typeof missingLobReports>;
const monthFmt=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"});
let saved:{key:string;at:number;value:Summary}|null=null;
const cacheMs=3*60_000;

export default function HomeClosingReminder({onOpen,demo=false}:{onOpen?:()=>void;demo?:boolean}){
  const [result,setResult]=useState<Summary>(null),[error,setError]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null),triggerRef=useRef<HTMLButtonElement>(null);
  const id=useId(),[isOpen,setIsOpen]=useState(false);
  const open=()=>{const node=dialog.current;if(!node||node.open)return;node.showModal();setIsOpen(true);closeButton.current?.focus({preventScroll:true})};
  const close=()=>dialog.current?.close();
  useEffect(()=>{
    if(demo)return;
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
  },[demo]);

  const example:{from:string;date:string;rows:{name:string;label:string;on:number[];cover:number[];unknown:number[]}[]}={from:"2026-12-01",date:"2026-12-25",rows:[
    {name:"Staff contoh A",label:"Mac",on:[23],cover:[24],unknown:[]},
    {name:"Staff contoh B",label:"iPad",on:[25],cover:[],unknown:[]},
    {name:"Staff contoh C",label:"Apple Watch",on:[24,25],cover:[],unknown:[]},
  ]};
  const visible=demo?example:result;
  const count=visible?.rows.reduce((n,r)=>n+r.on.length+r.cover.length+r.unknown.length,0)??0;
  const reminderMessage=lobReminderMessage(result,!demo&&!error);
  return <div className="m238m-home-reminder">
    <button type="button" className="reminder-trigger" ref={triggerRef} aria-label="Reminder LOB Champion" aria-haspopup="dialog" aria-expanded={isOpen} aria-controls={id} onClick={open}><BellRing size={19} aria-hidden="true"/>{count||error?<span className="reminder-badge">{error?"!":count}</span>:null}</button>
    <dialog id={id} ref={dialog} className="m238m-lob-notice" aria-labelledby={id+"-title"} onClose={()=>{setIsOpen(false);triggerRef.current?.focus({preventScroll:true})}} onClick={e=>{if(e.target===e.currentTarget)close()}} onTouchStart={e=>e.stopPropagation()} onTouchMove={e=>e.stopPropagation()} onTouchEnd={e=>e.stopPropagation()}>
      <div className="reminder-body">
      <div className="reminder-heading"><div><small>NOTIFIKASI</small><h2 id={id+"-title"}>Reminder LOB Champion</h2></div><button type="button" className="reminder-close" aria-label="Tutup notifikasi" ref={closeButton} onClick={close}><X size={21} aria-hidden="true"/></button></div>
      <div className="reminder-scroll" tabIndex={0} aria-label="Daftar laporan"><p className="reminder-status">{demo?count+" laporan contoh belum masuk":error?"Status belum bisa dicek":visible?count+" laporan belum masuk":"Status sedang dimuat atau belum ada periode laporan."}</p>
      {demo?<p className="demo-text">Data contoh · tidak terhubung ke toko.</p>:null}
      {visible?.rows.length?<><p className="reminder-date">{monthFmt.format(new Date(visible.date+"T00:00:00Z"))} · s.d. tanggal {Number(visible.date.slice(-2))}</p>
      <ul>{visible.rows.map(r=><li key={r.label}><div className="row-heading"><strong>{r.name}</strong><small>{r.label}</small></div>
        {r.on.length?<div><b>Belum report:</b> {r.on.join(", ")}</div>:null}
        {r.cover.length?<div><b>Belum report Store (Champion OFF):</b> {r.cover.join(", ")}</div>:null}
        {r.unknown.length?<div><b>Belum report (jadwal belum terverifikasi):</b> {r.unknown.join(", ")}</div>:null}
      </li>)}</ul></>:<p>{error?"Data Trainer belum bisa diverifikasi. Ini bukan berarti laporannya belum masuk.":visible?"Tidak ada laporan yang tertunda.":"Status belum tersedia."}</p>}
      </div>
      {reminderMessage?<a className="reminder-action reminder-share" href={reminderWhatsAppUrl(reminderMessage)} target="_blank" rel="noopener noreferrer"><Share2 size={17} aria-hidden="true"/> Share ke WhatsApp</a>:null}
      {!demo&&onOpen?<button type="button" className="reminder-action" onClick={()=>{close();onOpen()}}>Buka status per hari</button>:null}
      </div>
    </dialog>
    <style jsx>{`
      .m238m-home-reminder{position:relative;flex:none;color:inherit}
      .m238m-home-reminder .reminder-trigger{position:relative;display:grid;place-items:center;width:40px;height:40px;border-radius:14px;background:var(--m-surface,#fff);border:1px solid #dce3ed;cursor:pointer;color:#755016}
      .reminder-badge{position:absolute;top:-5px;right:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:99px;background:#ba4b17;color:white;font-size:10px;font-weight:900;display:grid;place-items:center}
      .m238m-lob-notice{position:fixed;inset:0;margin:auto;width:min(420px,calc(100% - 32px));max-width:none;max-height:min(72vh,560px);max-height:min(72dvh,560px);padding:0;overflow:hidden;overscroll-behavior:contain;-webkit-text-size-adjust:100%;text-size-adjust:100%;border:1px solid #e3e8ef;border-radius:24px;background:#fff;color:#253146;font-size:14px;box-shadow:0 20px 60px #18234566}
      .m238m-lob-notice::backdrop{background:rgba(15,23,42,.54)}
      .reminder-body{padding:14px;display:flex;flex-direction:column;max-height:min(72vh,560px);max-height:min(72dvh,560px);box-sizing:border-box;min-height:0}
      .reminder-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;touch-action:pan-y;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;outline-offset:-2px}
      .reminder-heading{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex:none}
      .reminder-heading small{font-size:10px;letter-spacing:.1em;font-weight:800;color:#8d6516}
      .reminder-heading h2{font-size:16px;font-weight:800;line-height:1.25;margin:3px 0 0}
      .reminder-heading .reminder-close{width:44px;height:44px;flex:none;display:grid;place-items:center;border:1px solid #e0e6ef;border-radius:13px;background:#f5f7fb;color:#43536a;cursor:pointer;padding:0}
      .reminder-status{margin:0 0 10px;font-size:13px;font-weight:750;color:#855308}
      .demo-text,.reminder-date{color:#64748b;font-size:11px;margin:0 0 8px}
      ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
      li{background:#fffaf0;border:1px solid #f0e3c6;border-radius:13px;padding:9px 10px;line-height:1.45;font-size:12px}
      .row-heading{display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin-bottom:3px}
      .row-heading strong{font-size:13px;font-weight:750;overflow-wrap:anywhere;min-width:0}
      .row-heading small{font-size:10px;white-space:nowrap;flex:none;color:#64748b;font-weight:700}
      p{margin:0 0 8px}
      .reminder-body .reminder-action{width:100%;background:#2563eb;color:white;font-weight:750;border:0;border-radius:12px;padding:10px;min-height:44px;font-size:13px;flex:none;margin-top:10px;cursor:pointer}
      .reminder-body .reminder-share{box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;background:#16794b;}
      :global(body:has(.m238m-lob-notice[open])){overflow:hidden}
    `}</style>
  </div>;
}
