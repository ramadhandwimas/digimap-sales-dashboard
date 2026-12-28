"use client";
import type {CSSProperties} from "react";
import {Check} from "lucide-react";
import THEME_PACKAGES,{type ThemePreset} from "@/lib/m238-theme-presets";
export default function MobileThemePicker({theme,onTheme}:{theme:ThemePreset;onTheme:(value:ThemePreset)=>void}){
 const themes=(Object.keys(THEME_PACKAGES) as ThemePreset[]).map(id=>({id,...THEME_PACKAGES[id]}));
 return <div className="m238-theme-options" aria-label="Pilih tema dashboard">{themes.map(t=><button type="button" key={t.id} className={theme===t.id?"selected":""} aria-pressed={theme===t.id} onClick={()=>onTheme(t.id)}>
   <span className="m238-theme-mini-preview" data-nav-preview={t.navigation} data-font-preview={t.font} aria-hidden="true" style={{background:t.background,color:t.dark?"#fff":"#101114","--preview-surface":t.surface,"--preview-accent":t.accent} as CSSProperties}>
    <span className="m238-theme-mini-title">Aa <span/></span><span className="m238-theme-mini-cards"><span/><span/></span><span className="m238-theme-mini-nav">{[0,1,2,3,4].map(i=><span key={i} data-selected={i===1?"true":undefined}/>)}</span>
   </span>
   <span><strong>{t.name}</strong><small>{t.description}</small></span>{theme===t.id?<Check size={18}/>:null}
  </button>)}</div>;
}
