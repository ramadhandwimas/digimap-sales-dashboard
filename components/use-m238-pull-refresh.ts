"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {beginPull,movePull,shouldRefresh,type PullGesture} from "@/lib/m238-pull-gesture";

function excluded(target:EventTarget|null,root:HTMLElement){
 if(!(target instanceof HTMLElement))return true;
 if(target.closest("dialog, [role=dialog], nav, input, textarea, select, [contenteditable=true], [data-no-pull-refresh]"))return true;
 // Never steal a swipe from a horizontally or vertically scrollable inner pane.
 for(let el:HTMLElement|null=target;el&&el!==root;el=el.parentElement){
  const style=getComputedStyle(el);
  if((/auto|scroll/.test(style.overflowY)&&el.scrollHeight>el.clientHeight+2)||(/auto|scroll/.test(style.overflowX)&&el.scrollWidth>el.clientWidth+2))return true;
 }
 return false;
}
export function useM238PullRefresh(refresh:()=>Promise<unknown>,externalBusy=false,enabled=true){
 const rootRef=useRef<HTMLDivElement>(null),gesture=useRef<PullGesture|null>(null),flight=useRef(false),mounted=useRef(false);
 const current=useRef({refresh,externalBusy,enabled});current.current={refresh,externalBusy,enabled};
 const [distance,setDistance]=useState(0),[running,setRunning]=useState(false);
 const reset=useCallback(()=>{gesture.current=null;setDistance(0)},[]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const trigger=useCallback(async()=>{
  if(flight.current||current.current.externalBusy||!current.current.enabled)return;
  flight.current=true;reset();setRunning(true);
  try{await current.current.refresh()}finally{flight.current=false;if(mounted.current)setRunning(false)}
 },[reset]);
 useEffect(()=>{
  const root=rootRef.current;if(!root||!enabled){reset();return}
  const top=()=>Math.max(window.scrollY||0,document.scrollingElement?.scrollTop||0)<=1;
  const cancel=()=>reset();
  const start=(event:TouchEvent)=>{reset();if(event.touches.length!==1||flight.current||current.current.externalBusy||!top()||excluded(event.target,root))return;const t=event.touches[0];gesture.current=beginPull(t.clientX,t.clientY)};
  const move=(event:TouchEvent)=>{
   if(!gesture.current)return;
   if(event.touches.length!==1||!top()||flight.current||current.current.externalBusy){cancel();return;}
   const t=event.touches[0],next=movePull(gesture.current,t.clientX,t.clientY);
   if(!next){cancel();return}
   gesture.current=next;if(!next.dragging)return;
   if(event.cancelable)event.preventDefault();else{cancel();return;}
   setDistance(next.distance);
  };
  const end=()=>{const ready=shouldRefresh(gesture.current);reset();if(ready)void trigger().catch(()=>undefined)};
  document.documentElement.classList.add("m238-pull-enabled");
  root.addEventListener("touchstart",start,{passive:true});root.addEventListener("touchmove",move,{passive:false});root.addEventListener("touchend",end,{passive:true});root.addEventListener("touchcancel",cancel,{passive:true});window.addEventListener("blur",cancel);
  return()=>{document.documentElement.classList.remove("m238-pull-enabled");root.removeEventListener("touchstart",start);root.removeEventListener("touchmove",move);root.removeEventListener("touchend",end);root.removeEventListener("touchcancel",cancel);window.removeEventListener("blur",cancel);gesture.current=null;}
 },[enabled,reset,trigger]);
 return {rootRef,distance,busy:running||externalBusy,trigger};
}
