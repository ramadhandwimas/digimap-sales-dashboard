"use client";

import {useEffect,useState} from "react";
import {BellRing,ChevronRight} from "lucide-react";

const periodDate = new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"});
const periodHour = new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"Asia/Jakarta"});
const shortDate = new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",timeZone:"Asia/Jakarta"});
const lobs=["Mac","iPad","Apple Watch","AirPods"] as const;
const cacheMs=5*60_000;
const recheckMs=30_000;
type Reminder={date:string;missing:(typeof lobs)[number][]};
let last:{date:string;at:number;value:Reminder|null}|null=null;

export function closingDate(now:Date) {
  return Number(periodHour.format(now))>=22 ? periodDate.format(now) : null;
}

export function closingReminder(payload:unknown, now:Date):Reminder|null {
  const date=closingDate(now);
  if(!date||!payload||typeof payload!=="object")return null;
  const {checkedAt,firstDate,days}=payload as {checkedAt?:string;firstDate?:string;days?:Record<string,unknown>};
  if(typeof checkedAt!=="string"||typeof firstDate!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(firstDate)||firstDate>date||!days||typeof days!=="object"||Array.isArray(days))return null;
  const checked=new Date(checkedAt);
  if(!Number.isFinite(+checked)||closingDate(checked)!==date||+now-+checked>cacheMs+75_000||+checked>+now+15_000)return null;
  const received=days[date]??[];
  if(!Array.isArray(received)||received.some(x=>!(lobs as readonly string[]).includes(x)))return null;
  const missing=lobs.filter(lob=>!received.includes(lob));
  return {date,missing};
}

export default function HomeClosingReminder({onOpen}:{onOpen:()=>void}){
  const [result,setResult]=useState<Reminder|null>(null);
  useEffect(()=>{
    let request:AbortController|null=null;
    let triesAt=0;
    const check=(force=false)=>{
      const now=new Date(),date=closingDate(now);
      if(!date){setResult(null);return}
      if(document.visibilityState!=="visible"||request)return;
      if(!force&&last?.date===date&&+now-last.at<cacheMs){setResult(last.value);return}
      if(!force&&+now-triesAt<60_000)return;
      triesAt=+now;
      const controller=new AbortController();
      request=controller;
      void fetch("/api/lob-champion-monitor",{cache:"no-store",signal:controller.signal})
       .then(async response=>{
          if(!response.ok)throw Error("Monitoring unavailable");
          const value=closingReminder(await response.json(),new Date());
          if(!controller.signal.aborted){
            last=value?{date,at:Date.now(),value}:null;
            setResult(value);
          }
       })
       .catch(()=>{if(!controller.signal.aborted){last=null;setResult(null)}})
       .finally(()=>{if(request===controller)request=null});
    };
    const normal=()=>check();
    const force=()=>check(true);
    const start=window.setTimeout(normal,650);
    const timer=window.setInterval(normal,recheckMs);
    document.addEventListener("visibilitychange",normal);
    window.addEventListener("m238:home-reminder-refresh",force);
    return ()=>{
      window.clearTimeout(start);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",normal);
      window.removeEventListener("m238:home-reminder-refresh",force);
      request?.abort();
    };
  },[]);
  if(!result?.missing.length||result.date!==closingDate(new Date()))return null;
  return <button type="button" onClick={onOpen} className="m238m-home-reminder" aria-label={`Reminder Penting: ${result.missing.length} laporan LOB belum tercatat. Buka Monitoring.`}>
    <span className="m238m-home-reminder-icon"><BellRing size={20} aria-hidden="true"/></span>
    <span className="m238m-home-reminder-text"><strong>Reminder Penting</strong><span>{result.missing.length} laporan LOB belum tercatat</span><small>{shortDate.format(new Date(result.date+"T00:00:00Z"))} · {result.missing.join(" · ")}</small></span>
    <span className="m238m-home-reminder-count" aria-hidden="true">{result.missing.length}</span><ChevronRight size={17} aria-hidden="true"/>
    <style jsx>{`
      .m238m-home-reminder{min-width:0;width:100%;display:flex;align-items:center;gap:11px;padding:12px 13px;border:1px solid #f1cb75;border-radius:18px;background:#fffaec;color:#623709;text-align:left;font:inherit;cursor:pointer}
      .m238m-home-reminder-icon{display:grid;place-items:center;flex:none;width:35px;height:35px;border-radius:11px;background:#ffedc0;color:#874704}
      .m238m-home-reminder-text{display:grid;flex:1;min-width:0;gap:3px;line-height:1.25}
      strong{font-size:15px;font-weight:800}
      .m238m-home-reminder-text>span{font-size:13px;font-weight:700}
      small{font-size:11px;line-height:1.35;color:#754b24}
      .m238m-home-reminder-count{flex:none;min-width:24px;padding:3px 6px;border-radius:12px;background:#8a4b06;color:#fff;text-align:center;font-size:12px;font-weight:800}
      button:focus-visible{outline:2px solid #8a4b06;outline-offset:2px}
      :global(.dark) .m238m-home-reminder{background:#34270f;border-color:#775617;color:#ffe4a8}
      :global(.dark) small{color:#e6c791}
    `}</style>
  </button>;
}
