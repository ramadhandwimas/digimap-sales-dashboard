"use client";
import {useEffect,useState,type CSSProperties} from "react";
import {pullOffset,PULL_THRESHOLD} from "@/lib/m238-pull-gesture";

// Original vector inspired by the reference's impatient finger-drumming motion.
// Palm and thumb stay planted, while full-length fingers tap the baseline in a wave.
export function M238Hand({active=true}:{active?:boolean}){
 return <svg className="m238-hand" data-active={active} viewBox="0 0 120 90" aria-hidden="true" focusable="false">
  <ellipse className="m238-hand-shadow" cx="60" cy="81" rx="52" ry="3.5" fill="#172554" opacity=".16"/>
  <g className="m238-hand-wrist">
   <path d="M23 48C27 35 42 30 57 30C68 30 76 37 78 48C80 56 88 60 98 64L108 69C117 74 112 82 105 80L87 74C81 79 74 80 64 79L37 79C23 81 16 73 16 63C16 56 19 51 23 48Z" fill="#236bd6" stroke="#254ba5" strokeWidth="2.1" strokeLinejoin="round"/>
   <path d="M90 68Q95 64 101 67L111 72Q116 78 109 81Q102 82 94 77Q87 74 90 68Z" fill="#4792ea" stroke="#254ba5" strokeWidth="1.8"/>
   <path d="M29 72Q39 78 53 76" fill="none" stroke="#4b95ef" strokeWidth="1.8" strokeLinecap="round"/>
   <g className="m238-hand-finger m238-hand-finger-1"><g transform="rotate(-21 24 52)"><rect x="15" y="37" width="18" height="31" rx="9" fill="#4286e1" stroke="#254ba5" strokeWidth="2.1"/><rect x="18" y="39" width="4" height="25" rx="2" fill="#75aff3" opacity=".6"/></g></g>
   <g className="m238-hand-finger m238-hand-finger-2"><g transform="rotate(-17 39 40)"><rect x="30" y="21" width="18" height="39" rx="9" fill="#438be8" stroke="#254ba5" strokeWidth="2.1"/><rect x="33" y="24" width="4" height="32" rx="2" fill="#7bb8ff" opacity=".58"/></g></g>
   <g className="m238-hand-finger m238-hand-finger-3"><g transform="rotate(-12 55 30)"><rect x="46" y="8" width="18" height="43" rx="9" fill="#4389e6" stroke="#254ba5" strokeWidth="2.1"/><rect x="49" y="11" width="4" height="35" rx="2" fill="#7bb8ff" opacity=".52"/></g></g>
   <g className="m238-hand-finger m238-hand-finger-4"><g transform="rotate(1 73 30)"><rect x="64" y="10" width="18" height="39" rx="9" fill="#3b85e4" stroke="#254ba5" strokeWidth="2.1"/><rect x="67" y="13" width="4" height="32" rx="2" fill="#74aff8" opacity=".56"/></g></g>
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
