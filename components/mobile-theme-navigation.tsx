"use client";
import {useRef,type CSSProperties} from "react";
import {useMobileNavigationViewport} from "@/components/mobile-navigation-viewport-fix";
import {Activity,Box,Briefcase,ClipboardCheck,CreditCard,FileDown,FileSpreadsheet,Home,Lightbulb,MoreHorizontal,Settings,Share2,Sun,Target,TrendingUp,Users,Cpu,Shield,Zap} from "lucide-react";
import type {ThemePreset} from "@/lib/m238-theme-presets";
export type MobileNavTab="home"|"sales"|"team"|"report"|"admin"|"more";
export default function MobileThemeNavigation({theme,tab,disabled=false,onNavigate}:{theme:ThemePreset;tab:MobileNavTab;disabled?:boolean;onNavigate:(tab:MobileNavTab)=>void}){
 const dockRef=useRef<HTMLElement>(null);
 useMobileNavigationViewport(dockRef,theme+":"+tab);
 return <nav ref={dockRef} aria-label="Navigasi utama" className="m238m-bottom" style={{"--m238m-active-index":String(["home","sales","team","report","more"].indexOf(tab==="admin"?"more":tab))} as CSSProperties}>
      <span className="m238m-liquid-bubble" aria-hidden="true"/>
      {(theme==="midnight"
        ?[["home","Home",Activity],["sales","Sales",CreditCard],["team","Team",Briefcase],["report","Report",FileSpreadsheet],["more","More",Settings]]
        :theme==="aurora"
        ?[["home","Home",Lightbulb],["sales","Sales",TrendingUp],["team","Team",Users],["report","Report",Share2],["more","More",MoreHorizontal]]
        :theme==="playful"
        ?[["home","Home",Box],["sales","Sales",Target],["team","Team",Users],["report","Report",ClipboardCheck],["more","More",Settings]]
        :theme==="graphite"
        ?[["home","Home",Activity],["sales","Sales",TrendingUp],["team","Team",Briefcase],["report","Report",FileSpreadsheet],["more","More",Settings]]
        :theme==="sunset"
        ?[["home","Home",Sun],["sales","Sales",TrendingUp],["team","Team",Users],["report","Report",FileDown],["more","More",MoreHorizontal]]
        :theme==="forest"
        ?[["home","Home",Home],["sales","Sales",Target],["team","Team",Users],["report","Report",ClipboardCheck],["more","More",Settings]]
        :theme==="mono"
        ?[["home","Home",Activity],["sales","Sales",CreditCard],["team","Team",Users],["report","Report",FileSpreadsheet],["more","More",MoreHorizontal]]
        :theme==="webhero"
        ?[["home","Home",Home],["sales","Sales",Zap],["team","Team",Users],["report","Report",Shield],["more","More",Settings]]
        :theme==="mecha"
        ?[["home","Home",Cpu],["sales","Sales",Target],["team","Team",Users],["report","Report",FileSpreadsheet],["more","More",Settings]]
        :theme==="alliance"
        ?[["home","Home",Shield],["sales","Sales",TrendingUp],["team","Team",Users],["report","Report",ClipboardCheck],["more","More",Settings]]
        :[["home","Home",Home],["sales","Sales",TrendingUp],["team","Team",Users],["report","Report",FileDown],["more","More",MoreHorizontal]]
      ).map(([key,label,Icon])=><button key={String(key)} disabled={disabled} aria-current={(tab===key||(tab==="admin"&&key==="more"))?"page":undefined} onClick={()=>onNavigate(key as MobileNavTab)} className={(tab===key||(tab==="admin"&&key==="more"))?"active":""}><span className="m238m-nav-icon"><Icon size={theme==="playful"?22:21}/></span><span className="m238m-nav-label">{String(label)}</span></button>)}
    </nav>;
}
