"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {confirmSpwCutoff,reconcileSfRefresh,spwCutoffOptions,evidenceMatches,snapshotForReport,compatibleSlotChange,type IntradayComparableReport,type IntradayRead,type SpwCutoffConfirmation,type SfRefreshOutcome} from "@/lib/m238-intraday-join";
export async function fetchIntradayRead(date:string):Promise<IntradayRead|null>{
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{const res=await fetch("/api/intraday-traffic?date="+encodeURIComponent(date),{cache:"no-store",signal:controller.signal});if(!res.ok)return null;const data=await res.json() as IntradayRead;return data.mode==="live"&&data.date===date?data:null}
 catch{return null}finally{clearTimeout(timer)}
}
export function useIntradayTraffic(report:IntradayComparableReport|null,active:boolean,revision?:string){
 const [read,setRead]=useState<IntradayRead|null>(null),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState<SpwCutoffConfirmation|null>(null),[previous,setPrevious]=useState<SpwCutoffConfirmation|null>(null);
 const epoch=useRef(0),lastRead=useRef<IntradayRead|null>(null),date=report?.date??"";
 const refresh=useCallback(async():Promise<SfRefreshOutcome>=>{
  const run=++epoch.current;
  if(!active||!date){setBusy(false);return "unavailable"}
  setBusy(true);
  const next=await fetchIntradayRead(date);
  if(run!==epoch.current)return "superseded";
  const result=reconcileSfRefresh(lastRead.current,next,date);
  lastRead.current=result.read;setRead(result.read);setBusy(false);
  return result.outcome;
 },[active,date]);
 useEffect(()=>{void refresh();return()=>{epoch.current++}},[refresh,revision,report?.total.amount,report?.total.qty,report?.total.invoices]);
 useEffect(()=>{if(!active)return;const handler=()=>void refresh();window.addEventListener("m238:data-activity",handler);return()=>window.removeEventListener("m238:data-activity",handler)},[active,refresh]);
 const current=read?.date===date?read:null,matching=!!report&&evidenceMatches(report,current?.spw),snapshot=report?snapshotForReport(report,current,confirmed):null;
 const confirm=(asOf:string)=>{
  if(!report||busy)return false;const next=confirmSpwCutoff(report,current,asOf);if(!next)return false;
  if(confirmed&&confirmed.date===next.date&&confirmed.asOf<next.asOf)setPrevious(confirmed);
  else if(confirmed&&confirmed.asOf!==next.asOf)setPrevious(null);
  setConfirmed(next);return true;
 };
 return {snapshot,confirmed,previous,slotChange:compatibleSlotChange(confirmed,previous,snapshot),options:date?spwCutoffOptions(date):[],busy,refresh,confirm,matching,spw:current?.spw??null,warning:busy?"Memeriksa sumber SF dan SPW…":current?.warning||(!current?"Snapshot intraday belum tersedia.":!current.spw?"Periode SPW belum terkonfirmasi; invoice tetap mengikuti Daily Sales.":!matching?"Ringkasan Daily Sales tidak sama dengan snapshot SPW aktif; muat ulang dan cek cutoff.":null)};
}
export type IntradayController=ReturnType<typeof useIntradayTraffic>;
