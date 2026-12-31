"use client";
import {useEffect,useLayoutEffect,useState} from "react";
import {createPortal} from "react-dom";
import OverviewNative from "@/components/overview-native";
import DailySummaryPage from "@/components/daily-summary-page";
import BnplTrackingPage from "@/components/bnpl-tracking-page";
import SohTabsPage from "@/components/soh-tabs-page";
import OperationsPage from "@/components/operations-page";
import WeeklyCopyEnhancer from "@/components/weekly-copy-enhancer";
import WeeklyReasonPage from "@/components/weekly-reason-live-page";
import TargetFocusPage from "@/components/target-focus-page";
import LobTargetFocusPage from "@/components/lob-target-focus-page";
import ProductFocus3PPPage from "@/components/product-focus-3pp-page";
import MadingPage from "@/components/mading-page";
import IncentiveRangePage from "@/components/incentive-range-page";
import CxPage from "@/app/cx/page";
import DataToolsPage from "@/app/data-tools/page";
import dynamic from "next/dynamic";
import type {CashierView} from "@/components/desktop-cashier-tool";
const DesktopCashierTool=dynamic(()=>import("@/components/desktop-cashier-tool"));

type ViewKey=CashierView|"overview"|"daily-summary"|"bnpl"|"soh"|"weekly"|"weekly-reason"|"cx"|"lob-focus"|"product-focus"|"vas-focus"|"data-upload"|"mading"|"incentive-range";
const routes:Record<string,ViewKey>={"Upload SPW":"cashier-spw","Cut Off Data":"cashier-cutoff","Exchange / Cancel":"cashier-exchange","No Exchange Invoice":"cashier-exchange","Compile Data M996":"cashier-compile","Cek Invoice Exchange/Cancel":"cashier-invoices","Perbaiki Data Copas":"cashier-copas-repair","Clear SPW (Admin)":"cashier-spw-clear","Upload SOH":"cashier-soh-upload","Clear SOH (Admin)":"cashier-soh-clear","Stock Request MD":"cashier-stock-request","Perbarui Master Device":"cashier-device","Perbarui Master Aksesoris":"cashier-accessory","Perbarui Master VAS":"cashier-vas","Overview":"overview","Daily Summary":"daily-summary","BNPL & Trade-In":"bnpl","SOH":"soh","Weekly Report":"weekly","Weekly Reason":"weekly-reason","NPS/CX & Member":"cx","LOB Target Fokus":"lob-focus","Product Fokus 3PP":"product-focus","VAS Fokus":"vas-focus","Mading":"mading","Est. Incentive":"incentive-range"};
const nativeDashboardItems=new Set(["Daily Sales","Staff Performance","Feedback","Settings"]);
const SPV_URL="https://forms.cloud.microsoft/pages/responsepage.aspx?id=iAw5Rakbn0eYpYaKADRxVqklIyFb72JDrV7GtVMqEcNUMUdNM1Q1VU4zTU9PTlpVTERHVUpZUk9BQS4u&route=shorturl";
const STAFF_URL="https://forms.cloud.microsoft/pages/responsepage.aspx?id=iAw5Rakbn0eYpYaKADRxVqklIyFb72JDrV7GtVMqEcNUQVpVV1hBVTdHTDVDWVlMRkE0V0lRVDQySS4u&route=shorturl";
function NativeView({view}:{view:ViewKey}){if(view.startsWith("cashier-"))return <DesktopCashierTool key={view} view={view as CashierView}/>;if(view==="overview")return <OverviewNative/>;if(view==="daily-summary")return <DailySummaryPage/>;if(view==="bnpl")return <BnplTrackingPage/>;if(view==="soh")return <SohTabsPage/>;if(view==="cx")return <CxPage/>;if(view==="weekly-reason")return <WeeklyReasonPage/>;if(view==="mading")return <MadingPage/>;if(view==="incentive-range")return <IncentiveRangePage/>;if(view==="lob-focus")return <LobTargetFocusPage/>;if(view==="product-focus")return <ProductFocus3PPPage/>;if(view==="vas-focus")return <TargetFocusPage mode={view}/>;if(view==="data-upload")return <DataToolsPage/>;return <><OperationsPage mode="weekly"/><WeeklyCopyEnhancer/></>}
function buttonLabel(button:HTMLButtonElement){return(button.dataset.menuLabel||button.querySelector("span:last-child")?.textContent||button.textContent||"").trim()}
function menuButton(label:string,icon:string){const b=document.createElement("button");b.dataset.menuLabel=label;b.className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-bold lg:pl-7";b.innerHTML=`<span aria-hidden="true">${icon}</span><span>${label}</span>`;return b}
function groupIcon(label:string){if(label==="Target Fokus")return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';if(label==="Administrasi")return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>';return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>'}
function syncNavigation(label:string|null){const main=document.querySelector("main.min-w-0"),breadcrumb=main?.querySelector("header b") as HTMLElement|null;if(breadcrumb&&label)breadcrumb.textContent=label;for(const button of Array.from(document.querySelectorAll<HTMLButtonElement>("aside nav button"))){const current=buttonLabel(button),isItem=Object.prototype.hasOwnProperty.call(routes,current)||nativeDashboardItems.has(current);if(!isItem)continue;if(!label){button.style.removeProperty("background-color");button.style.removeProperty("box-shadow");button.style.removeProperty("color");button.removeAttribute("aria-current");continue}const selected=current===label;button.style.backgroundColor=selected?"rgba(0,113,227,.10)":"transparent";button.style.boxShadow=selected?"inset 0 0 0 1px rgba(0,113,227,.08)":"none";button.style.color=selected?"#0071e3":"";if(selected)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current")}}
function injectGroup(nav:Element,label:string,items:Array<[string,string]>,marker:string,before?:Element|null){if(nav.querySelector(`[data-${marker}]`))return;const group=document.createElement("div");group.dataset[marker.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]="1";group.className="rounded-xl bg-white/5 p-1";const head=document.createElement("button");head.type="button";head.className="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-sm font-black hover:bg-white/10";head.innerHTML=`<span class="inline-grid size-4 place-items-center" aria-hidden="true">${groupIcon(label)}</span><span class="flex-1 text-left">${label}</span><span aria-hidden="true">⌄</span>`;const list=document.createElement("div");list.className="mt-2 ml-4 space-y-1 border-l border-white/10 pl-3 lg:ml-0 lg:mt-1 lg:border-l-0 lg:pl-0";

if(window.matchMedia("(max-width: 1023px)").matches){
  list.classList.add("hidden");
}

for(const [name,icon] of items)list.appendChild(menuButton(name,icon));

head.onclick=()=>{
  const mobile=window.matchMedia("(max-width: 1023px)").matches;

  if(mobile){
    const wasHidden=list.classList.contains("hidden");

    // Tutup semua group injected lain
    for(const el of Array.from(nav.querySelectorAll<HTMLElement>(
      "[data-target-focus-group] .mt-1, [data-administration-group] .mt-1"
    ))){
      if(el!==list)el.classList.add("hidden");
    }

    // Tutup native group tanpa simulasi click agar tidak terjadi loop
    window.dispatchEvent(new CustomEvent("m238:close-native-nav-groups"));

    if(wasHidden)list.classList.remove("hidden");
    else list.classList.add("hidden");

    return;
  }

  list.classList.toggle("hidden");
};

group.append(head,list);if(before)nav.insertBefore(group,before);else nav.appendChild(group)}
function addChecklist(admin:Element){if(admin.querySelector("[data-checklist-store]"))return;const wrap=document.createElement("div");wrap.dataset.checklistStore="1";wrap.className="rounded-lg";const head=menuButton("Checklist Store","✓");head.className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-bold lg:pl-7";const list=document.createElement("div");list.className="ml-7 hidden space-y-1 border-l border-white/10 pl-3";const spv=menuButton("Ceklis SPV","↗"),staff=menuButton("Ceklis Staff","↗");spv.onclick=()=>window.open(SPV_URL,"_blank","noopener,noreferrer");staff.onclick=()=>window.open(STAFF_URL,"_blank","noopener,noreferrer");head.onclick=()=>list.classList.toggle("hidden");list.append(spv,staff);wrap.append(head,list);const upload=Array.from(admin.querySelectorAll<HTMLButtonElement>("button")).find(b=>buttonLabel(b)==="Data Upload");if(upload)admin.insertBefore(wrap,upload);else admin.appendChild(wrap)}
function hideNativeDuplicates(nav:Element){const labels=new Set(["BNPL & Trade-In","Checklist Store - SPV","Checklist Store - Staff","Data Upload"]);for(const b of Array.from(nav.querySelectorAll<HTMLButtonElement>("button"))){if(labels.has(buttonLabel(b))&&!b.closest("[data-administration-group]"))b.style.display="none"}const old=nav.querySelector("[data-m238-dashboard-group]");if(old)old.remove()}
function moveSettingsLast(nav:Element){const settings=Array.from(nav.querySelectorAll<HTMLButtonElement>("button")).find(b=>buttonLabel(b)==="Settings");if(!settings)return;const oldGroup=settings.closest("div.rounded-xl") as HTMLElement|null;if(settings.parentElement!==nav){settings.dataset.menuLabel="Settings";settings.className="flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-black text-white/85 hover:bg-white/10";nav.appendChild(settings)}if(oldGroup&&oldGroup!==settings.closest("[data-administration-group]")&&oldGroup.textContent?.includes("System")){const visible=Array.from(oldGroup.querySelectorAll<HTMLElement>("button")).filter(x=>x!==settings&&x.style.display!=="none");if(visible.length<=1)oldGroup.remove()}}
export default function InlineDashboardViews(){const[active,setActive]=useState<{key:ViewKey;label:string}|null>({key:"overview",label:"Overview"}),[host,setHost]=useState<HTMLElement|null>(null);useEffect(()=>{},[]);useEffect(()=>{const resetClassicMobileScroll=()=>{if(!window.matchMedia("(max-width: 768px)").matches)return;if(localStorage.getItem("m238-mobile-view")!=="classic")return;const reset=()=>{const main=document.querySelector(".m238-main") as HTMLElement|null;if(main){main.scrollTop=0;main.scrollLeft=0}const scrolling=document.scrollingElement as HTMLElement|null;if(scrolling){scrolling.scrollTop=0;scrolling.scrollLeft=0}document.documentElement.scrollTop=0;document.body.scrollTop=0;window.scrollTo(0,0)};reset();window.requestAnimationFrame(()=>{reset();window.requestAnimationFrame(reset)});window.setTimeout(reset,80);window.setTimeout(reset,220);window.setTimeout(reset,500)};const click=(event:MouseEvent)=>{const button=(event.target as Element|null)?.closest("button") as HTMLButtonElement|null;if(!button||!button.closest("aside nav"))return;const label=buttonLabel(button),key=routes[label];const root=document.querySelector("main.min-w-0 > div.px-4.pt-6") as HTMLElement|null;const inline=root?.querySelector("[data-inline-view-host]") as HTMLElement|null;if(key){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();resetClassicMobileScroll();if(root&&inline){for(const child of Array.from(root.children)){if(child!==inline)(child as HTMLElement).style.display="none"}inline.style.display="block";inline.style.visibility="hidden"}syncNavigation(label);setActive({key,label});return}if(nativeDashboardItems.has(label)&&active){if(inline)inline.style.visibility="hidden";syncNavigation(null);setActive(null)}};document.addEventListener("click",click,true);return()=>document.removeEventListener("click",click,true)},[active]);useLayoutEffect(()=>{const root=document.querySelector("main.min-w-0 > div.px-4.pt-6") as HTMLElement|null;if(!root)return;let h=root.querySelector("[data-inline-view-host]") as HTMLElement|null;if(!h){h=document.createElement("div");h.dataset.inlineViewHost="1";h.className="min-w-0 w-full dark:bg-black dark:text-white";root.appendChild(h)}setHost(h);const apply=()=>{for(const child of Array.from(root.children)){if(child===h)continue;(child as HTMLElement).style.display=active?"none":""}h!.style.display=active?"block":"none";h!.style.visibility=""};apply();const obs=new MutationObserver(apply);obs.observe(root,{childList:true});return()=>{obs.disconnect();for(const child of Array.from(root.children)){if(child!==h)(child as HTMLElement).style.display=""}}},[active]);useLayoutEffect(()=>{if(active)syncNavigation(active.label);else syncNavigation(null);if(active&&window.matchMedia("(max-width: 768px)").matches&&localStorage.getItem("m238-mobile-view")==="classic"){const reset=()=>{const main=document.querySelector(".m238-main") as HTMLElement|null;if(main)main.scrollTop=0;const scrolling=document.scrollingElement as HTMLElement|null;if(scrolling)scrolling.scrollTop=0;window.scrollTo(0,0)};reset();window.requestAnimationFrame(reset)}},[active]);if(!host||!active)return null;return createPortal(<div data-inline-native className="w-full min-w-0 space-y-4 bg-transparent text-slate-950 dark:bg-black dark:text-white"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-blue-600 dark:text-blue-400">M238</p><h1 className="mt-1 text-3xl font-black text-slate-900 dark:text-slate-100">{active.label}</h1></div><div className="m238-native-view w-full min-w-0"><NativeView view={active.key}/></div></div>,host)}
