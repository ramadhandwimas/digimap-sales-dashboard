import type {MonitorSnapshot} from "./lob-champion-monitor";
let snapshot:MonitorSnapshot|null=null,pending:Promise<MonitorSnapshot>|null=null;
export function peekMonitor(now=Date.now()){
 return snapshot&&now-Date.parse(snapshot.checkedAt)<95_000?snapshot:null;
}
export function getMonitor(force=false){
 if(pending)return pending;
 const saved=!force&&peekMonitor();
 if(saved)return Promise.resolve(saved);
 pending=fetch("/api/lob-champion-monitor",{cache:"no-store",signal:AbortSignal.timeout(42_000)})
  .then(async r=>{
   if(!r.ok){if(r.status===401)snapshot=null;throw Error("Monitoring belum bisa diverifikasi.")}
   const next:MonitorSnapshot=await r.json();
   if(!next?.days||!/^20\d{2}-\d{2}-\d{2}$/.test(next.firstDate)||!Number.isFinite(Date.parse(next.checkedAt)))throw Error("Monitoring belum bisa diverifikasi.");
   return snapshot=next;
  }).finally(()=>{pending=null});
 return pending;
}
