"use client";

import {useEffect,useRef,type RefObject} from "react";
import {dockCorrection,dockViewportBottom} from "@/lib/m238-dock-viewport";

const OFFSET="--m238-dock-correction";
const DOCK_CLASS="m238-mobile-dock-active";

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
  const html=document.documentElement,root=nav.closest<HTMLElement>(".m238m-app");
  const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1;
  // Prevent native root rubber-band in every tab, including More/Settings
  // where the custom pull-to-refresh hook is intentionally disabled.
  html.classList.add(DOCK_CLASS);
  let touch:{x:number;y:number;inner:boolean}|null=null;
  const touchStart=(event:TouchEvent)=>{
   if(event.touches.length!==1||!(event.target instanceof HTMLElement)){touch=null;return}
   let inner=false;
   for(let el:HTMLElement|null=event.target;el&&el!==root;el=el.parentElement){
    if(el.matches("input,textarea,select,[contenteditable=true],[role=dialog],dialog")){inner=true;break}
    const style=getComputedStyle(el);if(/auto|scroll/.test(style.overflowY)&&el.scrollHeight>el.clientHeight+2){inner=true;break}
   }
   const t=event.touches[0];touch={x:t.clientX,y:t.clientY,inner};
  };
  const touchMove=(event:TouchEvent)=>{
   if(!touch||touch.inner||event.touches.length!==1||!event.cancelable||!root?.querySelector(".m238-settings,.m238m-more"))return;
   const t=event.touches[0],dy=t.clientY-touch.y,dx=t.clientX-touch.x;
   if(Math.abs(dy)<5||Math.abs(dy)<=Math.abs(dx))return;
   const scrolling=document.scrollingElement,top=window.scrollY||scrolling?.scrollTop||0;
   if((top<=1&&dy>0)||(scrolling&&top+window.innerHeight>=scrolling.scrollHeight-1&&dy<0))event.preventDefault();
  };
  const clearTouch=()=>{touch=null};
  if(isIOS&&root){root.addEventListener("touchstart",touchStart,{passive:true});root.addEventListener("touchmove",touchMove,{passive:false});root.addEventListener("touchend",clearTouch,{passive:true});root.addEventListener("touchcancel",clearTouch,{passive:true})}
  let frame=0,applied=0,lastFullHeight=0,lastWidth=0;
  let focusTimer=0,settleTimer=0;
  const vv=window.visualViewport;
  const installedPhone=html.dataset.m238IosWebapp==="true"&&isIOS;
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
   html.classList.remove(DOCK_CLASS);
   if(isIOS&&root){root.removeEventListener("touchstart",touchStart);root.removeEventListener("touchmove",touchMove);root.removeEventListener("touchend",clearTouch);root.removeEventListener("touchcancel",clearTouch)}
  };
 },[ref]);
 // Recheck when a tab or theme changes; keep the keyboard recovery reference.
 useEffect(()=>{resync.current?.()},[layoutKey]);
}
