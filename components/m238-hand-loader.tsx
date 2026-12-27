"use client";
import {useEffect,useState,type CSSProperties} from "react";
import {pullOffset,PULL_THRESHOLD} from "@/lib/m238-pull-gesture";

// Original lightweight vector hand, with four fingers counting in a relaxed loop.
// No animation library, video, network asset or loading delay.
export function M238Hand({active=true}:{active?:boolean}){
 return <svg className="m238-hand" data-active={active} viewBox="0 0 112 92" aria-hidden="true" focusable="false">
  <ellipse className="m238-hand-shadow" cx="55" cy="84" rx="35" ry="4" fill="#2563eb" opacity=".12"/>
  <g className="m238-hand-wrist">
   <path d="M35 65 40 80Q41 84 46 84H75Q80 84 80 79L81 57Z" fill="#2366dd" stroke="#1b4da8" strokeWidth="2.2" strokeLinejoin="round"/>
   <path d="M28 57Q25 45 34 41L70 37Q82 38 85 51L95 61Q100 67 94 72Q90 75 84 71L75 65Q68 77 54 77H44Q32 76 28 64Z" fill="#4b91fa" stroke="#1b4da8" strokeWidth="2.2" strokeLinejoin="round"/>
   <g className="m238-hand-finger m238-hand-finger-4"><rect x="23" y="29" width="16" height="35" rx="8" fill="#65a4ff" stroke="#1b4da8" strokeWidth="2.2"/><path d="M28 37v8" stroke="#b0d5ff" strokeWidth="2" strokeLinecap="round"/></g>
   <g className="m238-hand-finger m238-hand-finger-3"><rect x="36" y="15" width="17" height="48" rx="8.5" fill="#5e9eff" stroke="#1b4da8" strokeWidth="2.2"/><path d="M41 24v14" stroke="#bddeff" strokeWidth="2" strokeLinecap="round"/></g>
   <g className="m238-hand-finger m238-hand-finger-2"><rect x="50" y="9" width="17" height="53" rx="8.5" fill="#458df7" stroke="#1b4da8" strokeWidth="2.2"/><path d="M55 18v15" stroke="#a5d4ff" strokeWidth="2" strokeLinecap="round"/></g>
   <g className="m238-hand-finger m238-hand-finger-1"><rect x="64" y="19" width="17" height="43" rx="8.5" fill="#3d85f2" stroke="#1b4da8" strokeWidth="2.2"/><path d="M69 27v10" stroke="#b0d5ff" strokeWidth="2" strokeLinecap="round"/></g>
   <path d="M76 51Q68 48 62 58" fill="none" stroke="#1b4da8" strokeWidth="2.1" strokeLinecap="round"/>
   <path d="M42 72Q55 76 65 70" fill="none" stroke="#91c2ff" strokeWidth="2.1" strokeLinecap="round"/>
  </g>
 </svg>;
}
export function M238HandLoader({label="Memuat data…",compact=false}:{label?:string;compact?:boolean}){
 return <div className={`m238-hand-loader${compact?" m238-hand-compact":""}`} role="status" aria-live="polite"><M238Hand/><span>{label}</span></div>;
}
export function DelayedHandLoader({label="Memuat data…",delay=320}:{label?:string;delay?:number}){
 const [visible,setVisible]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setVisible(true),delay);return()=>window.clearTimeout(timer)},[delay]);
 return visible?<div className="m238-hand-skeleton-overlay"><M238HandLoader label={label}/></div>:null;
}
export function PullRefreshIndicator({distance,busy}:{distance:number;busy:boolean}){
 const ready=distance>=PULL_THRESHOLD,visible=busy||distance>0;
 const offset=busy?55:pullOffset(distance);
 return <div className="m238-pull-indicator" data-visible={visible} data-dragging={!busy&&distance>0} data-busy={busy} aria-hidden={!visible} style={{"--pull-y":`${offset}px` } as CSSProperties}>
  <div className="m238-pull-pill" role={busy?"status":undefined} aria-live={busy?"polite":undefined}>
   <M238Hand active={busy}/><span>{busy?"Memperbarui data…":ready?"Lepas untuk refresh":"Tarik untuk refresh"}</span>
  </div>
 </div>;
}
