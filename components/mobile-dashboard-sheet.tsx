"use client";
import {useEffect,useState,type ReactNode} from "react";
import {X} from "lucide-react";

export default function Sheet({open,onClose,title,children,footer,variant}:{open:boolean;onClose:()=>void;title:string;children:ReactNode;footer?:ReactNode;variant?:"period"}){
  const[startY,setStartY]=useState<number|null>(null),[dragY,setDragY]=useState(0);
  useEffect(()=>{
    if(!open){setStartY(null);setDragY(0);return;}
    const body=document.body,key="m238SheetLocks",count=Number(body.dataset[key]||0)+1;
    body.dataset[key]=String(count);body.style.overflow="hidden";
    return()=>{const next=Math.max(0,Number(body.dataset[key]||1)-1);if(next)body.dataset[key]=String(next);else{delete body.dataset[key];body.style.overflow=""}};
  },[open]);
  useEffect(()=>{if(!open||variant!=="period")return;const close=(event:KeyboardEvent)=>{if(event.key==="Escape")onClose()};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[open,onClose,variant]);
  if(!open)return null;
  const move=(y:number)=>{if(startY==null)return;setDragY(Math.max(0,y-startY))};
  const end=()=>{if(dragY>90)onClose();setStartY(null);setDragY(0)};
  return <div className={variant==="period"?"m238m-sheet-layer m238m-period-layer":"m238m-sheet-layer"} onClick={onClose}>
    <div className={variant==="period"?"m238m-sheet m238m-period-dialog":"m238m-sheet"} role={variant==="period"?"dialog":undefined} aria-modal={variant==="period"?true:undefined} aria-label={variant==="period"?title:undefined} style={{transform:dragY?`translateY(${dragY}px)`:undefined,transition:dragY?"none":undefined}} onClick={e=>e.stopPropagation()}>
      <button className="m238m-handle-button" aria-label="Geser untuk menutup" onTouchStart={e=>setStartY(e.touches[0].clientY)} onTouchMove={e=>move(e.touches[0].clientY)} onTouchEnd={end} onTouchCancel={()=>{setStartY(null);setDragY(0)}}><span className="m238m-handle"/></button>
      <div className="m238m-sheet-head"><h3>{title}</h3><button type="button" aria-label="Tutup" onClick={onClose}><X size={18}/></button></div>
      <div className="m238m-sheet-scroll">{children}</div>
      {footer?<div className="m238m-sheet-footer">{footer}</div>:null}
    </div>
  </div>
}

