"use client";

import {useEffect,useRef,type RefObject} from "react";
import {dockCorrection,dockViewportBottom} from "@/lib/m238-dock-viewport";

const OFFSET="--m238-dock-correction";

function editable(target:EventTarget|null){
 if(!(target instanceof HTMLElement))return false;
 if(target.isContentEditable)return true;
 if(target instanceof HTMLTextAreaElement)return !target.readOnly&&!target.disabled;
 if(target instanceof HTMLInputElement)return !target.readOnly&&!target.disabled&&!/^(button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/i.test(target.type);
 return false;
}

// Scoped to the actual dock, not a document-wide mutation observer. Native
// fixed positioning remains the default; only a measured displacement changes it.
export function useMobileNavigationViewport(ref:RefObject<HTMLElement|null>,layoutKey:string){
 const resync=useRef<(()=>void)|null>(null);
 useEffect(()=>{
  const nav=ref.current;
  if(!nav||!CSS.supports("translate","0 1px"))return;
  let frame=0,applied=0,lastFullHeight=0,lastWidth=0;
  let focusTimer=0,settleTimer=0;
  const vv=window.visualViewport;
  const installedPhone=document.documentElement.dataset.m238IosWebapp==="true"&&/iPhone|iPod/.test(navigator.userAgent);
  const write=(offset:number)=>{
   if(offset===applied)return;
   if(offset===0)nav.style.removeProperty(OFFSET);
   else nav.style.setProperty(OFFSET,`${offset}px`);
   applied=offset;
  };
  const sync=()=>{
   frame=0;
   if(!nav.isConnected)return;
   const style=getComputedStyle(nav);
   if(style.position!=="fixed"||nav.getClientRects().length===0){write(0);return;}
   const scale=vv?.scale??1;
   const width=window.innerWidth;
   if(Math.abs(width-lastWidth)>2){lastWidth=width;lastFullHeight=0;}
   const editing=editable(document.activeElement);
   const layoutHeight=Math.max(window.innerHeight,document.documentElement.clientHeight);
   const bottom=dockViewportBottom({layoutHeight,visualHeight:vv?.height,visualTop:vv?.offsetTop,scale,installedPhone,editing,lastFullHeight});
   if(installedPhone&&!editing&&Math.abs(scale-1)<0.02)lastFullHeight=Math.max(lastFullHeight,bottom);
   const rect=nav.getBoundingClientRect();
   // Nothing to align while a demo/alternate nav is hidden.
   if(rect.width<=0||rect.height<=0){write(0);return;}
   write(dockCorrection({viewportBottom:bottom,rectBottom:rect.bottom,currentOffset:applied,bottomGap:parseFloat(style.bottom),scale}));
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(sync);};
  const afterFocus=(event:FocusEvent)=>{
   schedule();
   if(!editable(event.target))return;
   window.clearTimeout(focusTimer);window.clearTimeout(settleTimer);
   // iOS reports keyboard and viewport updates in several stages after blur.
   // Two bounded follow-ups cover delayed updates without a polling loop.
   focusTimer=window.setTimeout(schedule,100);
   settleTimer=window.setTimeout(schedule,450);
  };
  const onOrientation=()=>{lastWidth=0;lastFullHeight=0;schedule();};
  const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(schedule);
  observer?.observe(nav);
  resync.current=schedule;
  window.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",schedule,{passive:true});
  window.addEventListener("orientationchange",onOrientation,{passive:true});
  window.addEventListener("pageshow",schedule);
  vv?.addEventListener("scroll",schedule,{passive:true});
  vv?.addEventListener("resize",schedule,{passive:true});
  document.addEventListener("focusin",afterFocus);
  document.addEventListener("focusout",afterFocus);
  document.addEventListener("visibilitychange",schedule);
  schedule();
  return()=>{
   resync.current=null;
   if(frame)cancelAnimationFrame(frame);
   window.clearTimeout(focusTimer);window.clearTimeout(settleTimer);
   observer?.disconnect();
   window.removeEventListener("scroll",schedule);
   window.removeEventListener("resize",schedule);
   window.removeEventListener("orientationchange",onOrientation);
   window.removeEventListener("pageshow",schedule);
   vv?.removeEventListener("scroll",schedule);
   vv?.removeEventListener("resize",schedule);
   document.removeEventListener("focusin",afterFocus);
   document.removeEventListener("focusout",afterFocus);
   document.removeEventListener("visibilitychange",schedule);
   nav.style.removeProperty(OFFSET);
  };
 },[ref]);
 // Recheck when a tab or theme changes; keep the keyboard recovery reference.
 useEffect(()=>{resync.current?.()},[layoutKey]);
}
