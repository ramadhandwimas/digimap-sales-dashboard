"use client";
import {trafficForSalesDates} from "@/lib/m238-traffic-coverage";
import {defaultComparison,compareQuery,comparisonModeLabel,type ComparisonFilter,type ComparisonMetadata} from "@/lib/m238-overview-comparison";
import {ComparisonControls,ComparisonPeriodNote,ComparisonMetrics,compactComparisonMoney} from "@/components/overview-comparison-controls";
import {staffOnDuty,dutyPending,type DutyRoster,type DutyStaff} from "@/lib/report-duty-roster";
import {DelayedHandLoader,PullRefreshIndicator} from "@/components/m238-hand-loader";
import {useM238PullRefresh} from "@/components/use-m238-pull-refresh";
import IntradayTrafficCard from "@/components/intraday-traffic-card";
import {periodMonths,periodLabel,type DashboardPeriodMode} from "@/lib/m238-dashboard-period";
import PeriodShare from "@/components/period-achievement-share";
import {fetchIntradayRead,useIntradayTraffic,type IntradayController} from "@/components/use-intraday-traffic";
import {snapshotForReport} from "@/lib/m238-intraday-join";
import type {IntradayTrafficSnapshot} from "@/lib/m238-intraday-traffic";

import ThirdPartyPhoto from "@/components/m238-third-party-photo";
import {thirdPartyPhotoPeriod} from "@/lib/m238-third-party-picture";
import {appleFiscalWeek,normalizeWeekLabel,type WeekPeriod} from "@/lib/m238-week-periods";
import {isCopasActivity,thirdPartyTargets} from "@/lib/m238-third-party";
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from "react";
import HomeClosingReminder from "@/components/home-closing-reminder";
import TransactionQueueShortcut from "@/components/transaction-queue-shortcut";
import HomeOperationalInsights,{useHomeQueueSummary} from "@/components/home-operational-insights";
import type {HomeDataStatus} from "@/lib/m238-home-operations";
import Sheet from "@/components/mobile-dashboard-sheet";
import DashboardPeriodPicker from "@/components/dashboard-period-picker";
import dynamic from "next/dynamic";
import type {ReportMode} from "@/components/mobile-dashboard-report";
import {
  Activity,Bell,Box,Briefcase,CalendarDays,ChevronRight,ClipboardCheck,CreditCard,FileDown,
  FileSpreadsheet,Ghost,Home,Lightbulb,LogOut,MessageCircle,MoreHorizontal,Moon,
  PackageSearch,RefreshCw,Settings,Share2,Sun,Tag,Target,TrendingUp,Users,WalletCards,X,Cpu,Shield,Zap
} from "lucide-react";
import type {QoalaStaffReport} from "@/lib/qoala-staff-report";
import {qoalaTargetBreakdown} from "@/lib/qoala-target-breakdown";
import type {MonthlyTeamTargets,TeamTargetKind} from "@/lib/m238-team-monthly-targets";
import {shareWasCancelled} from "@/lib/m238-share-cancelled";
import {cachedJson,swrJson,peekJsonCache,prefetchJson,abortCacheScope,clearExpiredLocalCache,getM238PerfStats} from "@/lib/m238-client-cache";
import MobileDailyAccVendors from "@/components/mobile-daily-acc-vendors";
import TargetRecoveryPanel from "@/components/target-recovery-panel";
import type {TargetRecovery} from "@/lib/target-recovery";
import type {OverviewCategoryKind,OverviewCategoryDetail} from "@/lib/m238-category-products";
import {buildHomeCategoryShare,type CategoryShareInput,type CategoryShareMode} from "@/lib/m238-home-category-share";
import MobileThemeNavigation from "@/components/mobile-theme-navigation";
import {ThemeArtwork,ThemeStage} from "@/components/mobile-theme-visuals";
import THEME_PACKAGES,{resolveThemeId,resolveThemePackage,themeStorageValues,type ThemePreset,type MotionPreset,type MotionStyle,type FontPreset} from "@/lib/m238-theme-presets";

const LobChampion=dynamic(()=>import("@/components/lob-champion"),{ssr:false,loading:()=> <div className="m238m-card">Memuat LOB Champion…</div>});
const ReportScreen=dynamic(()=>import("@/components/mobile-dashboard-report"),{ssr:false,loading:()=> <div className="m238m-stack m238m-fade"><div className="m238m-skeleton hero"/><div className="m238m-skeleton list"/></div>});
const MoreScreen=dynamic(()=>import("@/components/mobile-dashboard-more"),{ssr:false,loading:()=> <div className="m238m-stack m238m-fade"><div className="m238m-skeleton list"/><div className="m238m-skeleton list"/></div>});
const MobileOperations=dynamic(()=>import("@/components/mobile-operations"),{ssr:false,loading:()=> <div className="m238m-card">Memuat menu operasional…</div>});
const QoalaStaffShare=dynamic(()=>import("@/components/qoala-staff-share"),{ssr:false,loading:()=> <div className="m238m-card">Memuat report VAS…</div>});
const StaffTargetComparisonShare=dynamic(()=>import("@/components/staff-target-comparison-share"),{ssr:false,loading:()=> <div className="m238m-card">Memuat share target staff…</div>});
const HomeAchievementShare=dynamic(()=>import("@/components/home-achievement-share"),{ssr:false,loading:()=> <div className="m238m-card">Memuat Daily Achievement…</div>});
const StaffAchievementShare=dynamic(()=>import("@/components/staff-achievement-share"),{ssr:false,loading:()=> <div className="m238m-card">Memuat report pencapaian staff…</div>});

const MobileTeamIncentive=dynamic(()=>import("@/components/mobile-team-incentive-tabs"),{ssr:false,loading:()=> <p role="status" className="m238m-empty">Memuat estimasi Incentive…</p>});

type TeamView="achievement"|"target"|"incentive";
type Tab="home"|"sales"|"team"|"report"|"admin"|"more";
type SalesMode="daily"|"summary"|"lob"|"champion";
type FocusMode="lob"|"vas"|"third";
type HomeMode="monthly"|"ytd"|"compare";

type CompareLob={lob:string;amount2025:number;amount2026:number|null;qty2025:number;qty2026:number|null;diff:number|null;growth:number|null;qtyDiff:number|null;qtyGrowth:number|null};
type CompareMonth={month:number;period2025:string;period2026:string;amount2025:number;amount2026:number|null;qty2025:number;qty2026:number|null;diff:number|null;growth:number|null;qtyDiff:number|null;qtyGrowth:number|null;device2025:number;device2026:number|null;deviceQty2025:number;deviceQty2026:number|null;deviceDiff:number|null;deviceGrowth:number|null;deviceQtyDiff:number|null;deviceQtyGrowth:number|null;lobs:CompareLob[];started:boolean};
type DailyShareKind="daily"|"lob"|"vas"|"acc-detail"|"vas-detail";
const DAILY_PHOTO_MS=60_000;
type SheetName="period"|"share"|"staff-report"|"staff-target-share"|"staff-comparison-share"|"staff"|"day"|"home-sales"|"more"|null;
type ProviderMetric={qty:number;value:number};
type Staff={
 id:string;name:string;position?:string;status?:string;scheduledForSales?:boolean;amount:number;device:number;accessories:number;vas:number;qty:number;invoices:number;upt:number;atv:number;
 target?:number;achievement?:number|null;gap?:number;
 targets?:{amount:number;device:number;accessories:number;vas:number};
 lob?:{iphone:number;mac:number;ipad:number;watch:number;airpods:number};
 incentive?:{mac:number;iphone:number;ipad:number;watch:number;qoala:number;accessories:number;total:number};
 incentiveDetail?:{from:string;to:string;qty:{mac:number;iphone:number;ipad:number;watch:number;accessories:number;qoala:number};activeDays:number;rates:{accessories:Record<string,number>;qoala:Record<string,number>};teamTotal:number};
 vasDetail?:{qoala?:ProviderMetric;telkomsel?:ProviderMetric;xl?:ProviderMetric;indosat?:ProviderMetric};
};
type Overview={comparison?:ComparisonMetadata;compareYears?:{previous:number;current:number};
 period:string;label:string;homeDataStatus?:HomeDataStatus;
 targetRecovery?:TargetRecovery;
 categoryDetails?:Partial<Record<OverviewCategoryKind,OverviewCategoryDetail>>;
 target:{amount:number;device:number;accessories:number;vas:number};
 summary:{amount:number;device:number;accessories:number;vas:number;invoices:number;qty:number;upt:number;atv:number;achievement:number;gap:number;pace:number;status:string;estimate:{amount:number;device:number;accessories:number;vas:number};point:{total:number;device:number;accessories:number;vas:number}};
 staff:Staff[];daily:{date:string;amount:number}[];
 lfl?:{amount2025?:number;amount2026?:number|null;diff?:number|null;growth:number|null;qty2025?:number;qty2026?:number|null;qtyGrowth?:number|null};
 team:{total:number;productive:number;needPush:number;totalTransactions?:number;avgUpt?:number;avgAtv?:number};
 compare?:CompareMonth[];
 ytd?:{amount2025:number;amount2026:number;growth:number|null;qty2025:number;qty2026:number;qtyGrowth:number|null;diff?:number;qtyDiff?:number;device2025?:number;device2026?:number;deviceQty2025?:number;deviceQty2026?:number;deviceDiff?:number;deviceGrowth?:number|null;deviceQtyDiff?:number;deviceQtyGrowth?:number|null;lobs?:CompareLob[];throughMonth?:number};
};
type Traffic={total:number;available?:boolean;degraded?:boolean;warning?:string;daily?:{date:string;traffic:number}[]};
type Daily={intradayTraffic?:IntradayTrafficSnapshot|null;date:string;staff:Staff[];total:{amount:number;target:number;accessories:number;accTarget:number;vas:number;vasTarget:number;qty:number;invoices:number;upt:number};fastUpdatedAt?:string;fastSource?:string;fastWarning?:string;targetRecovery?:TargetRecovery;targetRecoveryWarning?:string};
type SummaryTrafficMeta={trafficAvailable?:boolean;cvrAvailable?:boolean;cvrProvisional?:boolean;trafficSource?:"sf-daily"|"master"|"missing";sfPeriod?:string|null;sfCapturedAt?:string|null;trafficCoveredDays?:number;trafficTotalDays?:number;cvrCoveredDays?:number};
const summaryTrafficText=(r:SummaryTrafficMeta&{traffic:number})=>(r.trafficAvailable??(r.traffic>0))?num.format(r.traffic):"—";
const summaryCvrText=(r:SummaryTrafficMeta&{traffic:number;cvr:number})=>(r.cvrAvailable??(r.traffic>0))?pct(r.cvr):"—";
const summaryTrafficCoverage=(r:SummaryTrafficMeta)=>r.trafficTotalDays!==undefined?`${r.trafficCoveredDays??0}/${r.trafficTotalDays} hari berdata`:undefined;
const summaryCvrCoverage=(r:SummaryTrafficMeta)=>r.trafficTotalDays!==undefined&&r.cvrCoveredDays!==r.trafficTotalDays?`${r.cvrCoveredDays??0}/${r.trafficTotalDays} hari berdata`:undefined;
type DailyRow=SummaryTrafficMeta&{
 date:string;day?:string;totalSales:number;target:number;achievementPct:number;traffic:number;cvr:number;upt:number;atv:number;transaction:number;invoice:number;qty:number;
 breakdown:{device:number;accessories:number;vas:number};
 lob:{iphoneQty:number;macbookQty:number;ipadQty:number;appleWatchQty:number;airpodsQty:number};
 vas:{qoalaQty:number;qoalaValue:number;telkomselQty:number;telkomselValue:number;xlQty:number;xlValue:number;indosatQty:number;indosatValue:number};
};
type LobFocus={lob?:Record<string,{target:number|null;achievement:number}>;types?:unknown[];configuredFocusKeys?:string[]};
type DailySummary={
 from?:string;to?:string;
 summary:SummaryTrafficMeta&{totalSales:number;target:number;achievementPct:number;transaction:number;invoice:number;qty:number;upt:number;atv:number;traffic:number;cvr:number;growthPct:number|null;previousTotal?:number;bestDay?:{date:string;amount:number}|null;lowestDay?:{date:string;amount:number}|null};
 breakdown:{device:number;accessories:number;vas:number;lob:{iphone:number;macbook:number;ipad:number;appleWatch:number;airpods:number}};
 lobFocus?:LobFocus;dailyRows?:DailyRow[];staleWarning?:string;focusWarning?:string;sfTrafficWarning?:string;generatedAt?:string;
};
type Weekly={labelA:string;labelB:string;availableWeeks?:string[];periodA?:{start:string;end:string};periodB:{start:string;end:string};a:{scheme:Record<string,{qty:number;amount:number}>;vas:Record<string,{qty:number;amount:number}>;lob:Record<string,Record<string,{qty:number;amount:number}>>};b:{scheme:Record<string,{qty:number;amount:number}>;vas:Record<string,{qty:number;amount:number}>;lob:Record<string,Record<string,{qty:number;amount:number}>>};targets:{configured?:boolean;sourceWeek?:string;lob:Record<string,number>;types?:Record<string,Record<string,{target:number;focus:boolean}>>;grandTotal:number};analysis:Record<string,{review:string;actionPlan:string;target:number;achievement:number;gap:number}>;feedbackCount?:number;feedbackSummary?:string};
type Feedback={rows:{date:string;staffId:string;name:string;category:string;raw:string;professional:string}[];summary?:string;dutyRoster?:DutyRoster};
type Cx={rows:{date:string;staffId:string;name:string;cx:number;member:number}[];dutyRoster?:DutyRoster};

const money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const num=new Intl.NumberFormat("id-ID");
const pct=(v:number|null|undefined)=>`${new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(Number(v||0))}%`;
const today=()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date());
const periodNow=()=>today().slice(0,7);
const monthLabel=(p:string)=>new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(`${p}-01T00:00:00Z`));
function initials(name:string){return name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase()}
function shortStaffName(name:string){ return name.trim(); }
function dailyStaffListName(name:string){ const parts=name.trim().split(/\s+/).filter(Boolean); return parts.length>=3?parts.slice(0,2).join(" "):parts.join(" "); }
function salesDateLabel(date:string){
 const d=new Date(`${date}T00:00:00+07:00`);
 const day=new Intl.DateTimeFormat("id-ID",{day:"numeric",timeZone:"Asia/Jakarta"}).format(d);
 const month=new Intl.DateTimeFormat("id-ID",{month:"short",timeZone:"Asia/Jakarta"}).format(d).replace(".","");
 const year=new Intl.DateTimeFormat("id-ID",{year:"numeric",timeZone:"Asia/Jakarta"}).format(d);
 const weekday=new Intl.DateTimeFormat("id-ID",{weekday:"long",timeZone:"Asia/Jakarta"}).format(d);
 return `${day} ${month} ${year} • ${weekday}`;
}

function Card({children,className=""}:{children:ReactNode;className?:string}){return <section className={`m238m-card ${className}`}>{children}</section>}
function Progress({value}:{value:number}){return <div className="m238m-progress"><i style={{width:`${Math.max(0,Math.min(100,value))}%`}}/></div>}
function Metric({label,value,sub}:{label:string;value:string;sub?:string}){return <Card className="m238m-metric"><span>{label}</span><strong>{value}</strong>{sub?<small>{sub}</small>:null}</Card>}
function CategoryTargets({accessories,vas,accTarget,vasTarget}:{accessories:number;vas:number;accTarget:number;vasTarget:number}){
 return <div className="m238m-category-targets">{[
  {label:"Accessories",actual:accessories,target:accTarget},
  {label:"VAS",actual:vas,target:vasTarget}
 ].map(({label,actual,target})=>{
  const configured=target>0,gap=Math.max(0,target-actual),achievement=configured?actual/target*100:0;
  return <Card key={label} className="m238m-category-target">
   <div className="m238m-category-target-head"><strong>{label}</strong><b>{configured?pct(achievement):"—"}</b></div>
   <dl><div><dt>Target</dt><dd>{configured?money.format(target):"Belum diisi"}</dd></div><div><dt>Penjualan</dt><dd>{money.format(actual)}</dd></div></dl>
   {configured?<Progress value={achievement}/>:null}
   <div className="m238m-category-target-gap"><span>Gap ke Target</span><strong>{configured?money.format(gap):"—"}</strong></div>
   <small>{!configured?"Target belum diisi":gap>0?"Sisa penjualan menuju target":"Target tercapai"}</small>
  </Card>;
 })}</div>;
}
function Segmented<T extends string>({value,onChange,items}:{value:T;onChange:(v:T)=>void;items:{value:T;label:string}[]}){return <div className="m238m-segment">{items.map(x=><button key={x.value} onClick={()=>onChange(x.value)} className={value===x.value?"active":""}>{x.label}</button>)}</div>}
function Skeleton(){return <div className="m238m-stack m238m-fade m238-hand-skeleton"><DelayedHandLoader/><div className="m238m-skeleton hero"/><div className="m238m-grid">{Array.from({length:4},(_,i)=><div key={i} className="m238m-skeleton tile"/>)}</div><div className="m238m-skeleton list"/><div className="m238m-skeleton list"/></div>}

function ClosingNeeds({overview}:{overview:Overview}){
 const staff=(overview.staff||[]).filter(x=>!/digimap\.co\.id|online/i.test(`${x.name} ${x.position||""}`));
 const storageKey=`m238-closing-staff:${overview.period}:${today()}`;
 const[selected,setSelected]=useState<string[]|null>(null);
 useEffect(()=>{
  try{const saved=JSON.parse(localStorage.getItem(storageKey)||"null");setSelected(Array.isArray(saved)?saved.map(String):staff.map(x=>String(x.id||x.name)))}catch{setSelected(staff.map(x=>String(x.id||x.name)))}
 },[storageKey]);
 useEffect(()=>{if(selected!==null)localStorage.setItem(storageKey,JSON.stringify(selected))},[selected,storageKey]);
 if(overview.period!==periodNow()||overview.target.amount<=0)return null;
 const current=today(),end=new Date(Date.UTC(Number(overview.period.slice(0,4)),Number(overview.period.slice(5,7)),0));
 const now=new Date(`${current}T00:00:00Z`),daysRemaining=Math.max(1,Math.floor((end.getTime()-now.getTime())/86400000)+1);
 const gap=Math.max(0,overview.summary.gap),dailyNeed=Math.ceil(gap/daysRemaining),activeIds=selected??staff.map(x=>String(x.id||x.name));
 const perStaff=activeIds.length?Math.ceil(dailyNeed/activeIds.length):0;
 const toggle=(id:string)=>setSelected(currentIds=>(currentIds??[]).includes(id)?(currentIds??[]).filter(x=>x!==id):[...(currentIds??[]),id]);
 return <Card className="m238m-closing">
  <div className="m238m-closing-head"><div><span>Kebutuhan Closing</span><strong>{gap>0?money.format(dailyNeed):"Target tercapai"}</strong><small>{gap>0?`Rata-rata per hari selama ${daysRemaining} hari tersisa`:"Tidak ada gap ke target bulan ini"}</small></div><Target size={20}/></div>
  {gap>0?<><div className="m238m-closing-stats"><div><span>Proyeksi</span><b>{money.format(overview.summary.estimate.amount)}</b></div><div><span>Per staff aktif</span><b>{activeIds.length?money.format(perStaff):"Pilih staff"}</b></div></div>
  <details className="m238m-closing-staff"><summary><Users size={16}/> Staff aktif manual <b>{activeIds.length}/{staff.length}</b></summary><div>{staff.map(person=>{const id=String(person.id||person.name);return <label key={id}><input type="checkbox" checked={activeIds.includes(id)} onChange={()=>toggle(id)}/><span>{shortStaffName(person.name)}<small>{person.position||person.status||"Staff"}</small></span></label>})}</div></details></>:null}
 </Card>
}


export default function MobileDashboardApp(){
  const [returnCashier,setReturnCashier]=useState(false),[returnSettings,setReturnSettings]=useState(false);
  useEffect(()=>{const url=new URL(window.location.href),section=url.searchParams.get("section");if(section==="settings"){setReturnCashier(false);setReturnSettings(true);setTab("more");setSheet(null);url.searchParams.delete("section");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash)}else if(section==="kasir"){setReturnCashier(true);setTab("more");url.searchParams.delete("section");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash)}},[]);
  const[moreTaskBusy,setMoreTaskBusy]=useState(false),[teamView,setTeamView]=useState<TeamView>("achievement");
  const[tab,setTab]=useState<Tab>("home"),[storedPeriod,setPeriod]=useState(periodNow()),[storedPeriodMode,setPeriodMode]=useState<DashboardPeriodMode>("month"),[storedWeek,setSelectedWeek]=useState(""),[storedRange,setActiveRange]=useState<{from:string;to:string}|null>(null),[sheet,setSheet]=useState<SheetName>(null),[moreKind,setMoreKind]=useState(""),[moreData,setMoreData]=useState<any>(null),[moreBusy,setMoreBusy]=useState(false);
  const[calendarWeekStart,setCalendarWeekStart]=useState(()=>appleFiscalWeek(today()).from);
  useEffect(()=>{
    const update=()=>setCalendarWeekStart(appleFiscalWeek(today()).from);
    const timer=window.setInterval(update,60000);
    document.addEventListener("visibilitychange",update);
    window.addEventListener("focus",update);
    return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",update);window.removeEventListener("focus",update)};
  },[]);
  const[weekPeriods,setWeekPeriods]=useState<WeekPeriod[]>([]),[weekPeriodsState,setWeekPeriodsState]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const[overviewResult,setOverviewResult]=useState<{url:string;data:Overview}|null>(null),[fullOverviewResult,setFullOverviewResult]=useState<{url:string;data:Overview}|null>(null),[trafficResult,setTrafficResult]=useState<{url:string;data:Traffic}|null>(null),[daily,setDaily]=useState<Daily|null>(null),[summaryResult,setSummaryResult]=useState<{key:string;data:DailySummary}|null>(null),[weekly,setWeekly]=useState<Weekly|null>(null),[weeklySummary,setWeeklySummary]=useState<DailySummary|null>(null),[feedback,setFeedback]=useState<Feedback|null>(null),[cx,setCx]=useState<Cx|null>(null),[staffDetail,setStaffDetail]=useState<Staff|null>(null),[staffDetailMode,setStaffDetailMode]=useState<"daily"|"monthly">("monthly"),[dayDetail,setDayDetail]=useState<DailyRow|null>(null);
  const[homeMode,setHomeMode]=useState<HomeMode>("monthly"),[salesMode,setSalesMode]=useState<SalesMode>("daily"),[reportMode,setReportMode]=useState<ReportMode>("weekly"),[teamFilter,setTeamFilter]=useState("all"),[adminStart,setAdminStart]=useState<"soh"|"bnpl">("soh"),[loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[error,setError]=useState(""),[dark,setDark]=useState(false),[themePreset,setThemePreset]=useState<ThemePreset>("classic"),[motionPreset,setMotionPreset]=useState<MotionPreset>("smooth"),[motionStyle,setMotionStyle]=useState<MotionStyle>("clean"),[fontPreset,setFontPreset]=useState<FontPreset>("system");
  const[reportScope,setReportScope]=useState<{period:string;mode:DashboardPeriodMode;range:{from:string;to:string}|null;label:string}|null>(null);
  // Local view defaults must not overwrite the dashboard's saved filter.
  const scopeDate=today(),automaticDaily=tab==="sales"&&salesMode==="daily";
  const reportWeeklyView=tab==="report"&&reportMode==="weekly";
  const defaultReportWeek=useMemo(()=>appleFiscalWeek(calendarWeekStart),[calendarWeekStart]);
  const localReportScope=useMemo(()=>reportWeeklyView?(reportScope??(storedPeriodMode==="week"&&storedRange?{period:storedPeriod,mode:"week" as const,range:storedRange,label:storedWeek}:{period:defaultReportWeek.from.slice(0,7),mode:"week" as const,range:{from:defaultReportWeek.from,to:defaultReportWeek.to},label:normalizeWeekLabel(defaultReportWeek.label)})):null,[reportWeeklyView,reportScope,storedPeriodMode,storedRange,storedPeriod,storedWeek,defaultReportWeek]);
  const period=automaticDaily?scopeDate.slice(0,7):localReportScope?.period??storedPeriod,periodMode:DashboardPeriodMode=automaticDaily?"daily":localReportScope?.mode??storedPeriodMode,selectedWeek=automaticDaily?"":localReportScope?.label??storedWeek;
  const activeRange=useMemo(()=>automaticDaily?{from:scopeDate,to:scopeDate}:localReportScope?localReportScope.range:storedRange,[automaticDaily,scopeDate,localReportScope,storedRange]);
  const reportWeekStart=periodMode==="week"&&activeRange?activeRange.from:calendarWeekStart;
  // An explicit non-week report filter is session-local; re-entry defaults to Weekly.
  useEffect(()=>{if(!reportWeeklyView)setReportScope(null)},[reportWeeklyView]);
  const isLiveDaily=periodMode==="daily"&&activeRange?.from===scopeDate;
  const intraday=useIntradayTraffic(isLiveDaily?daily:null,tab==="sales"&&salesMode==="daily"&&isLiveDaily,daily?.fastUpdatedAt);
  const[dailyError,setDailyError]=useState(""),[summaryError,setSummaryError]=useState("");
  const [homeOpsRefresh,setHomeOpsRefresh]=useState(0);const homeQueue=useHomeQueueSummary(tab==="home",homeOpsRefresh);

  const activeDates=useMemo(()=>{
    const monthlyFrom=`${period}-01`,monthlyTo=period===periodNow()?today():`${period}-${String(new Date(Number(period.slice(0,4)),Number(period.slice(5,7)),0).getDate()).padStart(2,"0")}`;
    return periodMode!=="month"&&activeRange?{from:activeRange.from,to:activeRange.to}:{from:monthlyFrom,to:monthlyTo};
  },[period,periodMode,activeRange]);
  const activeLabel=periodLabel(periodMode,period,activeDates,selectedWeek);
  const summaryScope=periodMode+":"+activeDates.from+":"+activeDates.to;
  const summary=summaryResult?.key===summaryScope?summaryResult.data:null;
  const setSummary=useCallback((data:DailySummary|null)=>setSummaryResult(data?{key:summaryScope,data}:null),[summaryScope]);
  const overviewUrl=useMemo(()=>periodMode!=="month"&&activeRange?`/api/overview?lite=1&period=${activeDates.from.slice(0,7)}&from=${activeDates.from}&to=${activeDates.to}&label=${encodeURIComponent(activeLabel)}`:`/api/overview?lite=1&period=${period}`,[period,periodMode,activeRange,activeDates,activeLabel]);
  const trafficUrl=useMemo(()=>`/api/traffic?from=${activeDates.from}&to=${activeDates.to}`,[activeDates]);

  // A previous month's response must never be rendered under the current filter.
  const overview=overviewResult?.url===overviewUrl?overviewResult.data:null;
  const[compareSelection,setCompareSelection]=useState<{period:string;value:ComparisonFilter}|null>(null),[fullOverviewError,setFullOverviewError]=useState("");
  const defaultFilter=defaultComparison(period),compareFilter=compareSelection?.period===period?compareSelection.value:defaultFilter;
  const activeCompare=homeMode==="compare"?compareFilter:defaultFilter;
  const fullOverviewUrl="/api/overview?period="+encodeURIComponent(period)+"&"+compareQuery(activeCompare)+"&cutoffDay="+scopeDate;
  const fullOverview=fullOverviewResult?.url===fullOverviewUrl?fullOverviewResult.data:null;
  const traffic=trafficResult?.url===trafficUrl&&!trafficResult.data.degraded?trafficResult.data:null;
  const overviewRequest=useRef(0),fullOverviewRequest=useRef(0);
  const dirtyViews=useRef({overview:false,daily:false,summary:false}),targetRefreshPeriod=useRef("");
  useEffect(()=>{try{const changed=sessionStorage.getItem("m238:target-changed"),url=new URL(window.location.href),requested=url.searchParams.get("targetPeriod");if(changed){dirtyViews.current={overview:true,daily:true,summary:true};sessionStorage.removeItem("m238:target-changed")}if(requested&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(requested)){setPeriod(requested);targetRefreshPeriod.current=requested;dirtyViews.current.overview=true;url.searchParams.delete("targetPeriod");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash)}}catch{}},[]);
  const loadOverview=useCallback(async(force=false)=>{
    force=force||dirtyViews.current.overview||targetRefreshPeriod.current===period;dirtyViews.current.overview=false;if(targetRefreshPeriod.current===period)targetRefreshPeriod.current="";
    const sequence=++overviewRequest.current,isCurrent=()=>sequence===overviewRequest.current;
    setError("");
    let hasMatchingData=!!peekJsonCache<Overview>(overviewUrl);
    if(!hasMatchingData)setLoading(true);else setRefreshing(true);
    const warning=(e:Error)=>{
      if(!isCurrent())return;
      dirtyViews.current.overview=true;
      const lead=e.message==="OFFLINE"?"Koneksi offline.":"Periode ini belum berhasil dimuat.";
      setError(hasMatchingData?lead+" Menampilkan data terakhir untuk periode ini.":lead+" Tekan Refresh untuk mencoba lagi.");
    };
    const overviewPromise=swrJson<Overview>(force?`${overviewUrl}&refresh=1`:overviewUrl,300000,(data)=>{if(isCurrent()){hasMatchingData=true;setOverviewResult({url:overviewUrl,data});}},{force,timeoutMs:30000,retries:0,onRefreshError:warning});
    // The URL identifies the period; matching requests can still be deduplicated.
    const trafficPromise=swrJson<Traffic>(trafficUrl,300000,(data)=>{if(isCurrent())setTrafficResult({url:trafficUrl,data});},{force}).catch(()=>undefined);
    try{
      const result=await overviewPromise;
      if(force)await trafficPromise;
      return result;
    }catch(e){
      warning(e instanceof Error?e:new Error("Data gagal dimuat"));throw e;
    }finally{if(isCurrent()){setLoading(false);setRefreshing(false);}}
  },[overviewUrl,trafficUrl,period]);

  const loadFullOverview=useCallback(async(force=false)=>{
    const sequence=++fullOverviewRequest.current;
    setFullOverviewError("");const url=fullOverviewUrl;
    return swrJson<Overview>(force?url+"&refresh=1":url,180000,(data)=>{if(sequence===fullOverviewRequest.current)setFullOverviewResult({url,data});},{force}).catch(e=>{if(sequence===fullOverviewRequest.current)setFullOverviewError("Data compare belum berhasil dimuat. Tekan Refresh untuk mencoba lagi.");throw e});
  },[fullOverviewUrl]);
  useEffect(()=>{if(tab==="home"||tab==="team"||sheet==="share"||sheet==="staff-report")void loadOverview().catch(()=>undefined)},[tab,sheet,loadOverview]);
  useEffect(()=>{if(tab==="home"&&homeMode!=="monthly"&&!fullOverview)void loadFullOverview().catch(()=>undefined)},[tab,homeMode,fullOverview,loadFullOverview]);
  useEffect(()=>{
    if(!overview)return;
    if(process.env.NODE_ENV!=="production")console.debug("[M238 PERF] home-ready",{stats:getM238PerfStats()});
  },[overview]);
  useEffect(()=>{
    // Housekeeping is once per mount and does not run during each Home refresh.
    if(typeof window.requestIdleCallback==="function"){
      const task=window.requestIdleCallback(()=>clearExpiredLocalCache());
      return()=>window.cancelIdleCallback(task);
    }
    const task=window.setTimeout(()=>clearExpiredLocalCache(),5000);
    return()=>window.clearTimeout(task);
  },[]);
  useEffect(()=>{
    let backgroundAt=0;
    const onVisibility=()=>{if(document.hidden){backgroundAt=Date.now();return}if((tab==="home"||tab==="team")&&backgroundAt&&Date.now()-backgroundAt>180000)void loadOverview(false).catch(()=>undefined)};
    const onOnline=()=>{if(tab==="home"||tab==="team")void loadOverview(true).catch(()=>undefined)};
    document.addEventListener("visibilitychange",onVisibility);
    window.addEventListener("online",onOnline);
    return()=>{document.removeEventListener("visibilitychange",onVisibility);window.removeEventListener("online",onOnline)};
  },[tab,loadOverview]);
  // Apply a whole appearance package at once, including the root and browser chrome.
  const applyTheme=useCallback((preset:ThemePreset)=>{
    const standalone=window.matchMedia("(display-mode: standalone)").matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;
    const profile=resolveThemePackage(preset,standalone,window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setThemePreset(preset);setFontPreset(profile.font);setMotionPreset(profile.motion);setMotionStyle(profile.style);setDark(profile.dark);
    try{for(const [key,value] of Object.entries(themeStorageValues(preset,profile)))localStorage.setItem(key,value)}catch{}
    document.documentElement.classList.toggle("dark",profile.dark);
    let meta=document.querySelector('meta[name="theme-color"]') as HTMLMetaElement|null;
    if(!meta){meta=document.createElement("meta");meta.name="theme-color";document.head.appendChild(meta)}
    meta.content=profile.background;
  },[]);
  useEffect(()=>{
    let initial:ThemePreset="classic";
    try{initial=resolveThemeId(localStorage.getItem("m238-theme-preset"),localStorage.getItem("m238-theme")==="dark")}catch{}
    applyTheme(initial);
  },[applyTheme]);

  const loadDaily=useCallback(async(force=false)=>{
    force=force||dirtyViews.current.daily;dirtyViews.current.daily=false;
    const date=activeDates.from,url=`/api/daily-fast?date=${date}${force?"&refresh=1":""}`;
    setDailyError("");
    const warn=()=>{dirtyViews.current.daily=true;setDailyError("Daily Sales belum bisa diperbarui.")};
    try{return await swrJson<Daily>(url,60000,setDaily,{force,scope:"daily",timeoutMs:12000,retries:0,onRefreshError:warn})}
    catch(e){warn();throw e}
  },[activeDates.from]);
  const summaryRequest=useRef(0);
  const loadSummary=useCallback(async(force=false,includeFocus=false,revalidate=false)=>{
    force=force||dirtyViews.current.summary;dirtyViews.current.summary=false;
    const sequence=++summaryRequest.current,isCurrent=()=>sequence===summaryRequest.current;
    const mode=periodMode!=="month"&&activeRange?"range":"monthly",archiveRevision=activeDates.from<"2026-01-01"?"&archiveRev=20251024d":"",baseUrl=`/api/daily-summary-fast?from=${activeDates.from}&to=${activeDates.to}&mode=${mode}${archiveRevision}&sfDailyRev=1`;
    const url=includeFocus?baseUrl:`${baseUrl}&focus=0`;
    const previous=peekJsonCache<DailySummary>(url)||(!includeFocus?peekJsonCache<DailySummary>(baseUrl):null);
    setSummary(previous?.data??null);setSummaryError(previous?.data?.staleWarning||"");
    const warn=()=>{if(isCurrent()){dirtyViews.current.summary=true;setSummaryError("Sumber data sedang sibuk. Ringkasan Sales belum bisa diperbarui.")}};
    try{return await swrJson<DailySummary>(force?`${url}&refresh=1`:url,180000,(data,meta)=>{if(isCurrent()){setSummary(data);if(data.staleWarning)dirtyViews.current.summary=true;setSummaryError(data.staleWarning||(meta.stale?"Menampilkan data terakhir sementara sinkronisasi berjalan.":includeFocus?data.focusWarning:"")||"")}}, {force:force||revalidate,scope:"summary",timeoutMs:30000,retries:0,onRefreshError:warn})}
    catch(e){warn();throw e}
  },[periodMode,activeRange,activeDates,setSummary]);
  const weeklyRequest=useRef(0),weeklySummaryAnchor=useRef("");
  const loadWeekly=useCallback(async(force=false)=>{
    const seq=++weeklyRequest.current,isCurrent=()=>seq===weeklyRequest.current;
    const url=`/api/weekly-stable?weekStart=${reportWeekStart}`;
    setWeekly(previous=>previous?.periodB?.start===reportWeekStart?previous:null);
    if(weeklySummaryAnchor.current!==reportWeekStart){setWeeklySummary(null);weeklySummaryAnchor.current=reportWeekStart}
    const w=await cachedJson<Weekly>(url,180000,force,{timeoutMs:30000,retries:0});
    if(w.periodB?.start!==reportWeekStart)throw new Error("Week belum sesuai kalender");
    if(!isCurrent())return w;
    setWeekly(w);
    if(w.periodB?.start&&w.periodB?.end){
      const summary=await cachedJson<DailySummary>(`/api/daily-summary-fast?from=${w.periodB.start}&to=${w.periodB.end}&mode=range&focus=0&sfDailyRev=1`,180000,force,{timeoutMs:30000,retries:0});
      if(isCurrent())setWeeklySummary(summary);
    }
    return w;
  },[reportWeekStart]);
  const feedbackReq=useRef(0),cxReq=useRef(0);
  const[feedbackError,setFeedbackError]=useState(""),[cxError,setCxError]=useState("");
  const reportQuery=periodMode!=="month"&&activeRange?`from=${activeRange.from}&to=${activeRange.to}`:`period=${period}`;
  const dirtyReport=useRef({feedback:false,cx:false});
  useEffect(()=>{feedbackReq.current++;cxReq.current++;setFeedback(null);setCx(null);setFeedbackError("");setCxError("")},[reportQuery]);
  const loadFeedback=useCallback(async(force=false)=>{
    const seq=++feedbackReq.current;setFeedbackError("");
    const refresh=force||dirtyReport.current.feedback;
    try{
      const data=await cachedJson<Feedback>(`/api/feedback?${reportQuery}&includeDuty=1${refresh?"&refresh=1":""}`,15000,refresh,{timeoutMs:20000,retries:0,persist:false,onRefreshError:e=>{throw e}});
      if(seq===feedbackReq.current){setFeedback(data);dirtyReport.current.feedback=false;}
    }catch(e){if(seq===feedbackReq.current){setFeedbackError(e instanceof Error?e.message:"Feedback gagal dimuat.");setFeedback(null);}}
  },[reportQuery]);
  const loadCx=useCallback(async(force=false)=>{
    const seq=++cxReq.current;setCxError("");
    const refresh=force||dirtyReport.current.cx;
    try{
      const data=await cachedJson<Cx>(`/api/cx-member?${reportQuery}&includeDuty=1${refresh?"&refresh=1":""}`,15000,refresh,{timeoutMs:20000,retries:0,persist:false,onRefreshError:e=>{throw e}});
      if(seq===cxReq.current){setCx(data);dirtyReport.current.cx=false;}
    }catch(e){if(seq===cxReq.current){setCxError(e instanceof Error?e.message:"CX gagal dimuat.");setCx(null);}}
  },[reportQuery]);
  useEffect(()=>{
    const changed=(event:Event)=>{const kind=(event as CustomEvent<"feedback"|"cx">).detail;if(kind==="feedback"){dirtyReport.current.feedback=true;setFeedback(null);if(tab==="report"&&reportMode==="feedback")void loadFeedback(true)}else if(kind==="cx"){dirtyReport.current.cx=true;setCx(null);if(tab==="report"&&reportMode==="cx")void loadCx(true)}};
    window.addEventListener("m238:report-data-changed",changed);return()=>window.removeEventListener("m238:report-data-changed",changed);
  },[tab,reportMode,loadFeedback,loadCx]);

  // Warm only code modules after Home is usable. Data stays lazy and loads from the
  // same API paths when the user opens Sales, Report, or Promo.
  useEffect(()=>{
    if(!overview)return;
    let cancelled=false;
    const warmModules=window.setTimeout(()=>{
      if(cancelled)return;
      void import("@/components/mobile-dashboard-report").catch(()=>undefined);
      void import("@/components/mobile-dashboard-more").catch(()=>undefined);
    },1800);
    return()=>{cancelled=true;window.clearTimeout(warmModules)};
  },[overview]);

  useEffect(()=>{if(sheet==="share"||sheet==="staff-report")void loadSummary(false,false).catch(()=>undefined)},[sheet,loadSummary]);
  useEffect(()=>{if(tab!=="sales")return;if(salesMode==="daily")void loadDaily().catch(()=>undefined);if(salesMode==="summary"||salesMode==="lob")void loadSummary(false,salesMode==="lob",salesMode==="summary").catch(()=>undefined)},[tab,salesMode,loadDaily,loadSummary]);
  useEffect(()=>{if(tab!=="report")return;if(reportMode==="weekly"){const timer=window.setTimeout(()=>void (periodMode==="week"?loadWeekly():loadSummary()).catch(()=>undefined),200);return()=>window.clearTimeout(timer)}if(reportMode==="feedback")void loadFeedback();if(reportMode==="cx")void loadCx()},[tab,reportMode,periodMode,loadWeekly,loadSummary,loadFeedback,loadCx]);
  const loadWeekPeriods=useCallback(async(force=false)=>{
    setWeekPeriodsState("loading");
    try{
      const data=await cachedJson<{weeks:WeekPeriod[]}>("/api/week-periods",60_000,force,{scope:"week-periods"});
      setWeekPeriods(data.weeks);
      setWeekPeriodsState("ready");
    }catch{setWeekPeriodsState("error")}
  },[]);

  const refresh=useCallback(async()=>{
    setRefreshing(true);
    try{
      if(tab==="home"){setHomeOpsRefresh(v=>v+1);window.dispatchEvent(new Event("m238:home-reminder-refresh"));await Promise.all([loadOverview(true),homeMode!=="monthly"?loadFullOverview(true):Promise.resolve()])}
      else if(tab==="sales"){if(salesMode==="lob")window.dispatchEvent(new CustomEvent("m238:third-party-refresh"));if(salesMode==="champion")window.dispatchEvent(new CustomEvent("m238:lob-champion-refresh"));else await (salesMode==="daily"?loadDaily(true):loadSummary(true,salesMode==="lob"))}
      else if(tab==="report"){
        if(reportMode==="weekly-reason")window.dispatchEvent(new Event("m238:weekly-reason-refresh"));
        else await (reportMode==="weekly"?(periodMode==="week"?loadWeekly(true):loadSummary(true)):reportMode==="feedback"?loadFeedback(true):loadCx(true));
      }
      else if(tab==="team")await loadOverview(true);
    }catch{if(tab!=="sales"&&tab!=="home"&&tab!=="team")setError("Data belum berhasil diperbarui. Coba lagi.");}finally{setRefreshing(false)}
  },[tab,salesMode,reportMode,periodMode,homeMode,loadFullOverview,loadOverview,loadDaily,loadSummary,loadWeekly,loadFeedback,loadCx]);

  const refreshSettingsData=useCallback(async()=>{
    // The operator is in More; reload each report when opened, rather than
    // hitting three large Sheets reads immediately after a successful write.
    dirtyViews.current={daily:true,overview:true,summary:true};
    setFullOverviewResult(null);
  },[]);

  const openStaff=async(staff:Staff,mode:"daily"|"monthly"="monthly")=>{
    setStaffDetailMode(mode);setStaffDetail(staff);setSheet("staff");if(mode==="daily")return;
    try{
      const from=periodMode!=="month"&&activeRange?activeRange.from:`${period}-01`,to=periodMode!=="month"&&activeRange?activeRange.to:(period===periodNow()?today():`${period}-${String(new Date(Number(period.slice(0,4)),Number(period.slice(5,7)),0).getDate()).padStart(2,"0")}`);
      const staffUrl=periodMode!=="month"&&activeRange?`/api/staff-performance-month?period=${activeRange.from.slice(0,7)}&from=${activeRange.from}&to=${activeRange.to}`:`/api/staff-performance-month?period=${period}`;
      const[d,incData]=await Promise.all([
        cachedJson<{staff:Staff[]}>(staffUrl,180000),
        cachedJson<any>(`/api/incentive-range?from=${from}&to=${to}`,180000)
      ]);
      const full=d.staff.find(x=>x.id===staff.id);
      const ir=(incData.rows||[]).find((x:any)=>String(x.id)===String(staff.id));
      if(full){
        setStaffDetail({...full,
          incentive:ir?.incentive?{
            mac:Number(ir.incentive.mac||0),
            iphone:Number(ir.incentive.iphone||0),
            ipad:Number(ir.incentive.ipad||0),
            watch:Number(ir.incentive.watch||0),
            accessories:Number(ir.incentive.accessories||0),
            qoala:Number(ir.incentive.qoala||0),
            total:Number(ir.incentive.total||0)
          }:full.incentive,
          incentiveDetail:ir?{from:incData.from,to:incData.to,qty:ir.qty||{},activeDays:Number(ir.activeDays||0),rates:ir.rates||{accessories:{},qoala:{}},teamTotal:Number(incData.total||0)}:undefined
        });
      }
    }catch{}
  };
  const openHomeSalesDetail=async()=>{
    setSheet("home-sales");
    if(summary)return;
    try{await loadSummary()}catch(e){setError(e instanceof Error?e.message:"Gagal memuat detail Total Sales")}
  };
  const transaction=overview?.summary.invoices||0,homeTraffic=trafficForSalesDates((overview?.daily??[]).map(r=>r.date),traffic?.daily??[]),trafficValue=homeTraffic.total,cvr=homeTraffic.complete&&trafficValue>0?transaction/trafficValue*100:0,achievement=overview?.target.amount?((overview.summary.amount/overview.target.amount)*100):0;
  const teamAll=useMemo(()=>(overview?.staff||[]).filter(x=>!/digimap\.co\.id|online/i.test(`${x.name} ${x.position||""}`)).sort((a,b)=>b.amount-a.amount),[overview]);
  const team=useMemo(()=>{
    if(teamFilter==="top")return [...teamAll].slice(0,3);
    if(teamFilter==="low")return teamAll.filter(s=>{const target=s.targets?.amount||s.target||0,ar=target?s.amount/target*100:(s.achievement||0);return target>0&&ar<100}).sort((a,b)=>{const ta=a.targets?.amount||a.target||0,tb=b.targets?.amount||b.target||0,aa=ta?a.amount/ta*100:(a.achievement||0),ab=tb?b.amount/tb*100:(b.achievement||0);return aa-ab||(tb-b.amount)-(ta-a.amount)});
    return teamAll;
  },[teamAll,teamFilter]);

  const openPeriodSheet=()=>setSheet("period");
  const applyScope=(mode:DashboardPeriodMode,month:string,range:{from:string;to:string}|null,label="")=>{
    if(tab==="report"&&reportMode==="weekly"){
      if(mode!==periodMode||month!==period||(range?.from||"")!==(activeRange?.from||"")||(range?.to||"")!==(activeRange?.to||"")){
        summaryRequest.current++;weeklyRequest.current++;
        setReportScope({period:month,mode,range,label});setSummary(null);setWeeklySummary(null);
      }
      setSheet(null);return;
    }
    if(mode===storedPeriodMode&&month===storedPeriod&&(range?.from||"")===(storedRange?.from||"")&&(range?.to||"")===(storedRange?.to||"")){setSheet(null);if(tab==="sales"&&(automaticDaily||mode==="daily"&&range?.from===today()))setSalesMode(mode==="daily"&&range?.from===today()?"daily":"summary");return}
    summaryRequest.current++;weeklyRequest.current++;feedbackReq.current++;cxReq.current++;
    setPeriodMode(mode);setPeriod(month);setActiveRange(range);setSelectedWeek(label);
    setSummary(null);setDaily(null);setWeeklySummary(null);setFeedback(null);setCx(null);setHomeMode("monthly");setTeamView("achievement");setReportMode("weekly");setSalesMode(mode==="daily"&&range?.from===today()?"daily":"summary");setSheet(null);
  };
  const dailyToday=()=>{setSalesMode("daily");setSheet(null)};
  const openDailySales=()=>{dailyToday();setTab("sales")};
  const changeSalesMode=(mode:SalesMode)=>{if(mode==="daily"){dailyToday();return}setSalesMode(mode)};
  const shareText=`M238 PIM 2 • ${activeLabel}\nSales ${money.format(overview?.summary.amount||0)}\nAchievement ${pct(achievement)}\nUPT ${(overview?.summary.upt||0).toFixed(1)}`;
  const shareWhatsAppSummary=()=>{if(!overview)return;window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`,"_blank");setSheet(null)};

  const handleMore=async(action:string)=>{
    if(action==="daily-sales"){openDailySales();return}
    if(action==="soh"||action==="bnpl"){setAdminStart(action);setTab("admin");setSheet(null);return}
    if(action==="activity"){setTab("sales");setSalesMode("summary");return}
    setMoreKind(action);setSheet("more");
    if(action!=="incentive"){setMoreData(null);return}
    const from=periodMode!=="month"&&activeRange?activeRange.from:`${period}-01`,to=periodMode!=="month"&&activeRange?activeRange.to:(period===periodNow()?today():`${period}-${String(new Date(Number(period.slice(0,4)),Number(period.slice(5,7)),0).getDate()).padStart(2,"0")}`),url=`/api/incentive-range?from=${from}&to=${to}`,hit=peekJsonCache<any>(url);
    if(hit)setMoreData(hit.data);else setMoreData(null);
    setMoreBusy(!hit);
    try{setMoreData(await cachedJson<any>(url,180000,false,{scope:"incentive",onRefreshError:()=>setError("Gagal memperbarui data. Menampilkan data terakhir.")}))}
    catch(e){if(!hit)setMoreData({error:e instanceof Error?e.message:"Gagal memuat data"})}
    finally{setMoreBusy(false)}
  };

  const[dailyPhoto,setDailyPhoto]=useState<{files:{file:File;url:string}[];caption:string;title:string;date:string;started:number;context:string}|null>(null),[dailyPhotoBusy,setDailyPhotoBusy]=useState(false),[dailyPhotoError,setDailyPhotoError]=useState("");
  const photoEpoch=useRef(0),shareInProgress=useRef(false);
  const photoContext=`${tab}:${salesMode}:${overviewUrl}:${intraday.confirmed?.asOf||""}:${intraday.confirmed?.fingerprint||""}`;
  const clearDailyPhoto=useCallback(()=>{
    photoEpoch.current++;setDailyPhoto(null);setDailyPhotoBusy(false);setDailyPhotoError("");
  },[]);
  useEffect(()=>()=>{for(const page of dailyPhoto?.files??[])URL.revokeObjectURL(page.url)},[dailyPhoto]);
  useEffect(()=>{clearDailyPhoto()},[sheet,photoContext,clearDailyPhoto]);
  useEffect(()=>{
    window.addEventListener("m238:data-activity",clearDailyPhoto);
    return()=>window.removeEventListener("m238:data-activity",clearDailyPhoto);
  },[clearDailyPhoto]);
  const photoIsCurrent=!!dailyPhoto&&dailyPhoto.context===photoContext&&dailyPhoto.date===today()&&Date.now()-dailyPhoto.started<DAILY_PHOTO_MS;
  const expireDailyPhoto=()=>{
    clearDailyPhoto();setDailyPhotoError("Preview sudah kedaluwarsa. Pilih jenis report untuk buat ulang.");
  };
  useEffect(()=>{
    if(!dailyPhoto)return;
    const expire=()=>{clearDailyPhoto();setDailyPhotoError("Preview sudah kedaluwarsa. Pilih jenis report untuk buat ulang.")};
    const timer=window.setTimeout(expire,Math.max(0,DAILY_PHOTO_MS-(Date.now()-dailyPhoto.started)));
    const onVisible=()=>{if(!document.hidden&&(dailyPhoto.date!==today()||Date.now()-dailyPhoto.started>=DAILY_PHOTO_MS))expire()};
    document.addEventListener("visibilitychange",onVisible);
    return()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",onVisible)};
  },[dailyPhoto,clearDailyPhoto]);
  const sharePreparedDaily=async()=>{
    if(!dailyPhoto||shareInProgress.current)return;
    if(!photoIsCurrent||Date.now()-dailyPhoto.started>=DAILY_PHOTO_MS||dailyPhoto.date!==today()){expireDailyPhoto();return}
    shareInProgress.current=true;setDailyPhotoError("");
    const epoch=photoEpoch.current;
    try{
      const files=dailyPhoto.files.map(page=>page.file);
      if(navigator.share&&(!navigator.canShare||navigator.canShare({files}))){
        await navigator.share({files,title:dailyPhoto.title,text:dailyPhoto.caption});
        if(epoch===photoEpoch.current)setSheet(null);
        return;
      }
      setDailyPhotoError("Share foto belum didukung di browser ini. Pakai Unduh PNG pada masing-masing foto.");
    }catch(e){if(epoch===photoEpoch.current&&!shareWasCancelled(e))setDailyPhotoError("Bagikan foto belum berhasil. Pakai Unduh PNG, lalu kirim fotonya.")}
    finally{shareInProgress.current=false}
  };
  const shareDailyKind=async(kind:DailyShareKind)=>{
    if(dailyPhotoBusy)return;
    const epoch=++photoEpoch.current,date=today(),started=Date.now();
    setDailyPhotoBusy(true);setDailyPhotoError("");setDailyPhoto(null);
    try{
      const reports=await import("@/components/daily-sales-alerts");
      const time=()=>new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Jakarta"}).format(new Date()).replace(":",".");
      let blobs:Blob[],title:string,label:string,stamp:string,warning="";
      if(kind==="acc-detail"||kind==="vas-detail"){
        const type=kind==="acc-detail"?"acc":"vas",focus=await reports.fetchDailyFocus(date,type);
        stamp=time();blobs=await reports.makeFocusDetailPictures(focus,type,stamp);
        title=type==="acc"?"Detail ACC Fokus":"Detail VAS";label=type==="acc"?"Detail-ACC-Fokus":"Detail-VAS";
      }else if(kind==="daily"){
        const [base,focus,trafficRead]=await Promise.all([reports.fetchDailyShare(date),reports.fetchDailyFocus(date).catch(()=>null),fetchIntradayRead(date)]);
        const freshIntraday=snapshotForReport(base,trafficRead,intraday.confirmed);
        stamp=time();blobs=[await reports.makeDailySalesPicture({...base,intradayTraffic:freshIntraday},focus,stamp)];title="Daily Sales";label="Daily-Sales";
        if(!focus||!focus.rowCount||Math.abs(focus.accValue-base.total.accessories)>=1||Math.abs(focus.vasValue-base.total.vas)>=1)warning="Detail bertanda — belum terverifikasi. Buat ulang foto untuk cek lagi.";
        if(intraday.confirmed&&!freshIntraday?.spw.verified)warning+=(warning?" ":"")+"Cutoff SPW berubah/belum terverifikasi. CVR pada foto ditahan.";
      }else{
        const base=await reports.fetchDailyShare(date);
        stamp=time();title=kind==="lob"?"LOB Daily":"VAS Daily";label=kind==="lob"?"LOB-Daily":"VAS-Daily";
        blobs=[await (kind==="lob"?reports.makeLobPicture(base,stamp):reports.makeVasPicture(base,stamp))];
      }
      if(epoch!==photoEpoch.current)return;
      if(date!==today()||Date.now()-started>=DAILY_PHOTO_MS){expireDailyPhoto();return}
      const files=blobs.map((blob,i)=>{
        const page=blobs.length>1?`-${String(i+1).padStart(2,"0")}`:"";
        const file=new File([blob],`M238-${label}-${date}-${stamp}-${started}${page}.png`,{type:"image/png"});
        return {file,url:URL.createObjectURL(file)};
      });
      setDailyPhoto({files,title,caption:`M238 PIM 2 · ${title}\n${new Intl.DateTimeFormat("id-ID",{dateStyle:"long",timeZone:"Asia/Jakarta"}).format(new Date(date+"T12:00:00+07:00"))} · Foto dibuat ${stamp} WIB`,date,started,context:photoContext});
      if(warning)setDailyPhotoError(warning);
    }catch{if(epoch===photoEpoch.current)setDailyPhotoError("Data terbaru belum berhasil dibaca. Belum ada foto yang siap dibagikan. Coba lagi.")}
    finally{if(epoch===photoEpoch.current)setDailyPhotoBusy(false)}
  };

  const pull=useM238PullRefresh(async()=>{clearDailyPhoto();await refresh()},refreshing||loading&&(!overview&&(tab==="home"||tab==="team")),!sheet&&["home","sales","team","report"].includes(tab));

  return <div ref={pull.rootRef} className="m238m-app" data-theme={themePreset} data-navigation={THEME_PACKAGES[themePreset].navigation} data-transition={THEME_PACKAGES[themePreset].transition} data-motion={motionPreset} data-motion-style={motionStyle} data-font={fontPreset}>
    <div className="m238m-topbar">
    <header className="m238m-header">
      <div style={{minWidth:0}}><span>M238 Dashboard</span><strong>Digimap PIM 2</strong></div>
      <div className="m238m-header-actions" style={{flexShrink:0,alignItems:"center"}}>{tab==="home"?<HomeClosingReminder onOpen={()=>{setSalesMode("champion");setTab("sales");window.scrollTo(0,0)}}/>:null}<TransactionQueueShortcut count={homeQueue?homeQueue.waiting+homeQueue.checking:undefined}/>{tab!=="home"?<button onClick={()=>setSheet("share")} aria-label="Share"><Share2 size={19}/></button>:null}<button onClick={()=>{if(["home","sales","team","report"].includes(tab))void pull.trigger().catch(()=>undefined);else{clearDailyPhoto();void refresh()}}} aria-label="Refresh" disabled={pull.busy}><RefreshCw size={19} className={pull.busy?"spin":""}/></button><PullRefreshIndicator distance={pull.distance} busy={pull.busy&&(!loading||!!overview)}/></div>
      <ThemeArtwork artwork={THEME_PACKAGES[themePreset].artwork} key={themePreset+":"+tab}/>
    </header>
    {tab==="sales"&&salesMode==="champion"?null:<div className="m238m-top-controls">
      <div className="m238m-period-row"><button className="m238m-period" onClick={openPeriodSheet}><CalendarDays size={15}/><span>{activeLabel}</span><small>{periodMode==="week"?"Weekly":periodMode==="daily"?"Daily":periodMode==="range"?"Range":(period===periodNow()?normalizeWeekLabel(appleFiscalWeek(calendarWeekStart).label):"Month")}</small><ChevronRight size={15}/></button>{tab==="home"?<button className="m238m-period-share" onClick={()=>setSheet("share")} aria-label="Share Daily Achievement"><Share2 size={18}/></button>:null}</div>
      {overview&&tab==="home"&&periodMode==="month"?<HomeModeTabs mode={homeMode} setMode={setHomeMode} period={period} years={homeMode==="compare"?compareFilter:defaultFilter}/>:null}
    </div>}
    </div>
    <main className="m238m-content">

      <ThemeStage key={tab}>
      {error&&(tab==="home"||tab==="team"||tab==="report")?<Card className="m238m-error">{error}</Card>:null}
      {loading&&!overview&&(tab==="home"||tab==="team")?<Skeleton/>:null}
      {overview&&tab==="home"&&homeMode==="compare"?<ComparisonControls value={compareFilter} onChange={value=>setCompareSelection({period,value})}/>:null}
      {tab==="home"&&homeMode!=="monthly"&&fullOverviewError?<Card className="m238m-error">{fullOverviewError}<button type="button" onClick={()=>void loadFullOverview(true).catch(()=>undefined)}>Coba lagi</button></Card>:null}
      {overview&&tab==="home"?<HomeScreen mode={homeMode} setMode={setHomeMode} showTabs={false} overview={homeMode==="monthly"?overview:(fullOverview||overview)} traffic={traffic} cvr={cvr} achievement={achievement} periodMode={periodMode} fullLoading={homeMode!=="monthly"&&!fullOverview&&!fullOverviewError} operational={<HomeOperationalInsights status={overview.homeDataStatus} failed={!!error} refreshing={loading||refreshing} refreshKey={homeOpsRefresh}/>} onOpenSalesDetail={()=>void openHomeSalesDetail()} onGoSales={openDailySales} onGoTeam={()=>setTab("team")} onGoReport={()=>setTab("report")} onShare={()=>setSheet("share")}/>:null}
      {tab==="sales"?<SalesScreen key={overviewUrl} mode={salesMode} setMode={changeSalesMode} daily={isLiveDaily&&daily?.date===activeDates.from?{...daily,intradayTraffic:intraday.snapshot}:null} intradayControl={intraday} summary={summary} loadError={salesMode==="daily"?dailyError:salesMode==="summary"||salesMode==="lob"?summaryError:""} onRetry={()=>void (salesMode==="daily"?loadDaily(true):loadSummary(true,salesMode==="lob")).catch(()=>undefined)} period={period} periodMode={periodMode} selectedWeek={selectedWeek} activeRange={activeRange} onStaff={s=>void openStaff(s,"daily")} onDay={row=>{setDayDetail(row);setSheet("day");void loadSummary(false,false,true).catch(()=>undefined)}} onShare={()=>setSheet("share")}/>:null}
      {tab==="team"&&overview?<TeamScreen key={overviewUrl} scoped={periodMode!=="month"} view={teamView} setView={setTeamView} incentiveDates={activeDates} monthlyOverview={periodMode==="month"?overview:null} rows={team} allRows={teamAll} filter={teamFilter} setFilter={setTeamFilter} onStaff={s=>void openStaff(s,"monthly")} period={period} showMonthActual={periodMode==="month"&&overview?.period===period}/>:null}
      {tab==="report"?<ReportScreen key={overviewUrl} scopedSummary={summary} scopedLabel={activeLabel} onShare={()=>setSheet("share")} mode={reportMode} setMode={setReportMode} weekly={weekly?.periodB?.start===reportWeekStart?weekly:null} weeklySummary={weekly?.periodB?.start===reportWeekStart?weeklySummary:null} feedback={feedback} cx={cx} reportLoadError={reportMode==="feedback"?feedbackError:reportMode==="cx"?cxError:""} onRetryReport={()=>void (reportMode==="feedback"?loadFeedback(true):loadCx(true))} staff={overview?.staff||[]} period={period} periodMode={periodMode} activeRange={activeRange} selectedWeek={selectedWeek} weekPeriods={weekPeriods}/>:null}
      {tab==="admin"?<AdminScreen initialTab={adminStart} period={period} periodMode={periodMode} selectedWeek={selectedWeek} activeRange={activeRange}/>:null}
      {tab==="more"?<MoreScreen initialScreen={returnCashier?"kasir":returnSettings?"settings":"menu"} theme={themePreset} onTheme={applyTheme} onAction={handleMore} onBusyChange={setMoreTaskBusy} onChanged={refreshSettingsData} period={period} periodMode={periodMode} selectedWeek={selectedWeek} activeRange={activeRange}/>:null}
      </ThemeStage>
    </main>

    <MobileThemeNavigation theme={themePreset} tab={tab} disabled={moreTaskBusy} onNavigate={key=>{setReturnCashier(false);setReturnSettings(false);if(key==="sales")openDailySales();else setTab(key)}}/>

    <Sheet open={sheet==="staff-report"} onClose={()=>setSheet(null)} title="Share Pencapaian Staff">
     {sheet==="staff-report"?<>
      <StaffAchievementShare key={overviewUrl+":staff-legacy"} initialDate={periodMode==="daily"?activeDates.from:activeDates.to} initialWeek={periodMode==="week"?activeDates.from:undefined} initialMode={periodMode==="month"?"daily":periodMode==="week"?"weekly":"day"}/>
      {!isLiveDaily&&overview?<details className="m238m-card"><summary>Foto ringkasan staff · Periode aktif</summary><PeriodShare key={overviewUrl+":staff"} overview={overview} range={activeDates} label={activeLabel} summary={summary} staffOnly/></details>:null}
     </>:null}
    </Sheet>
    {sheet==="period"?<DashboardPeriodPicker mode={periodMode} period={period} range={activeRange} today={today()} recordedWeeks={weekPeriods} weekState={weekPeriodsState} loadWeeks={loadWeekPeriods} onClose={()=>setSheet(null)} onApply={applyScope}/>:null}

    {(sheet==="staff-target-share"||sheet==="staff-comparison-share")?<Sheet open onClose={()=>setSheet(null)} title={sheet==="staff-target-share"?"Share Target Staff":"Share Comparison Target Staff"}>
      <button className="m238m-cancel" onClick={()=>setSheet("share")}>Kembali ke Share Report</button>
      <StaffTargetComparisonShare key={period+":"+sheet} period={period} kind={sheet==="staff-target-share"?"target":"comparison"}/>
    </Sheet>:null}

    <Sheet open={sheet==="share"} onClose={()=>setSheet(null)} title="Share Report">
      {tab==="team"?<div className="m238m-action-list">
        <button onClick={()=>setSheet("staff-target-share")}><Target/>Target Bulanan Staff · Value, Device, ACC, VAS</button>
        <button onClick={()=>setSheet("staff-comparison-share")}><Share2/>Comparison Target Bulanan Staff</button>
      </div>:null}
      {sheet==="share"&&tab==="home"&&activeDates.to>="2026-01-01"?<HomeAchievementShare key={overviewUrl+":legacy-home"} asOfDate={activeDates.to}/>:null}
       {sheet==="share"&&overview?<details className="m238m-card" open={tab!=="home"||activeDates.to<"2026-01-01"}><summary>Foto Sales Report · Periode aktif</summary><PeriodShare key={overviewUrl} overview={overview} range={activeDates} label={activeLabel} summary={summary}/></details>:sheet==="share"&&tab!=="home"?<Skeleton/>:null}
      <div className="m238m-action-list">
        <button onClick={()=>setSheet("staff-report")}><MessageCircle/>Pencapaian Staff · Harian / MTD / Mingguan</button>
        {tab==="sales"&&!isLiveDaily?<button onClick={()=>{dailyToday();setSheet("share")}}><Share2/>Foto Daily · Pilih Hari Ini</button>:null}
        {tab==="sales"&&isLiveDaily?<>
        <button disabled={dailyPhotoBusy} onClick={()=>void shareDailyKind("daily")}><MessageCircle/>Daily Sales Staff + ACC Fokus & VAS</button>
        <button disabled={dailyPhotoBusy} onClick={()=>void shareDailyKind("acc-detail")}><Share2/>Detail ACC Fokus (foto terpisah)</button>
        <button disabled={dailyPhotoBusy} onClick={()=>void shareDailyKind("vas-detail")}><Share2/>Detail VAS (foto terpisah)</button>
        {dailyPhotoBusy?<p role="status" className="p-2 text-xs font-semibold">Menyiapkan foto report…</p>:null}
        {dailyPhoto&&photoIsCurrent?<div className="space-y-2 rounded-2xl border bg-white p-3 dark:bg-slate-950">
          <p className="text-sm font-bold">Foto {dailyPhoto.title} siap{dailyPhoto.files.length>1?` · ${dailyPhoto.files.length} foto`:""}</p>
          <button type="button" onClick={()=>void sharePreparedDaily()}><Share2/>Share foto ke WhatsApp</button>
          {dailyPhoto.files.map(({file,url},i)=><div key={file.name} className="space-y-1"><img src={url} alt={`Preview foto ${dailyPhoto.title}, halaman ${i+1}`} className="w-full rounded-lg border"/><a href={url} download={file.name} onClick={e=>{if(Date.now()-dailyPhoto.started>=DAILY_PHOTO_MS||dailyPhoto.date!==today()){e.preventDefault();expireDailyPhoto()}}} className="inline-flex min-h-10 items-center text-sm font-bold text-blue-700">Unduh PNG{dailyPhoto.files.length>1?` ${i+1}`:""}</a></div>)}
        </div>:null}
        {dailyPhotoError?<p role="status" className="p-2 text-xs font-semibold text-amber-700">{dailyPhotoError}</p>:null}
        <button disabled={dailyPhotoBusy} onClick={()=>void shareDailyKind("lob")}><Share2/>LOB Daily</button><button disabled={dailyPhotoBusy} onClick={()=>void shareDailyKind("vas")}><Share2/>VAS Daily</button></>:null}
        <button disabled={!overview} onClick={shareWhatsAppSummary}><MessageCircle/>WhatsApp Summary</button>
      </div>
      <button className="m238m-cancel" onClick={()=>setSheet(null)}>Cancel</button>
    </Sheet>

    <Sheet open={sheet==="home-sales"} onClose={()=>setSheet(null)} title={`Detail Total Sales • ${monthLabel(period)}`}>
      {overview?<HomeSalesDetail overview={overview} traffic={traffic} summary={summary}/>:<Skeleton/>}
    </Sheet>

    <Sheet open={sheet==="staff"} onClose={()=>setSheet(null)} title={staffDetail?`${staffDetail.name} • ${staffDetailMode==="daily"?"Hari Ini":activeLabel}`:"Staff Detail"}>
      {staffDetail?<StaffDetail staff={staffDetail} mode={staffDetailMode}/>:<Skeleton/>}
    </Sheet>
    <Sheet open={sheet==="day"} onClose={()=>setSheet(null)} title={dayDetail?`Daily Detail • ${dayDetail.date}`:"Daily Detail"}>
      {dayDetail?<DailyDetail row={summary?.dailyRows?.find(r=>r.date===dayDetail.date)??dayDetail}/>:<Skeleton/>}
    </Sheet>
    <Sheet open={sheet==="more"} onClose={()=>setSheet(null)} title={moreKind==="incentive"?"Estimasi Incentive":moreKind==="bnpl"?"BNPL & Trade-In":moreKind==="soh"?"Stock On Hand":moreKind==="stokan"?"Stokan":moreKind==="mading"?"Mading Performance":moreKind==="checklist"?"Checklist Store":moreKind==="add-feedback"?"Tambah Feedback":moreKind==="add-cx"?"Input CX & Member":"Detail"}>
      {moreBusy?<Skeleton/>:<MoreDetail kind={moreKind} data={moreData} period={period}/>}
    </Sheet>
  </div>
}


type HomeCategorySelection={kind:OverviewCategoryKind;group:string|null;scope:string};
const HOME_CATEGORY_LABEL={device:"Device",accessories:"Accessories",vas:"VAS"} as const;

function HomeCategoryDetailSheet({overview,selection,onSelectGroup,onClose}:{overview:Overview;selection:HomeCategorySelection;onSelectGroup:(group:string|null)=>void;onClose:()=>void}){
 const[search,setSearch]=useState(""),[visible,setVisible]=useState(60);
 const[shareOpen,setShareOpen]=useState(false),[shareMode,setShareMode]=useState<CategoryShareMode>("products"),[sharePart,setSharePart]=useState(0),[shareFeedback,setShareFeedback]=useState("");
 const[shareStyle,setShareStyle]=useState<"picture"|"text">("picture"),[photoPart,setPhotoPart]=useState(0);
 const[photos,setPhotos]=useState<{input:CategoryShareInput;pages:{file:File;url:string}[]}|null>(null),[photoBusy,setPhotoBusy]=useState(false);
 const detail=overview.categoryDetails?.[selection.kind],groups=detail?.items||[];
 const activeGroup=selection.group===null?null:groups.find(group=>group.label===selection.group);
 const selectedGroups=useMemo(()=>selection.group===null?detail?.items||[]:activeGroup?[activeGroup]:[],[detail,selection.group,activeGroup]);
 const ready=!!detail&&(selection.group===null||!!activeGroup)&&selectedGroups.every(group=>Array.isArray(group.products));
 const productRows=selectedGroups.flatMap(group=>(group.products||[]).map(product=>({product,group:group.label})));
 const query=search.trim().toLowerCase();
 const filtered=productRows.filter(({product,group})=>!query||[product.name,product.article,product.brand,product.vendor,group].some(value=>value.toLowerCase().includes(query)));
 const categoryLabel=HOME_CATEGORY_LABEL[selection.kind],title=activeGroup?.label||selection.group||categoryLabel;
 const unit=selection.kind==="device"?"unit":"qty";
 const total=selection.group===null?overview.summary[selection.kind]:activeGroup?.value;
 const qty=selection.group===null?detail?.qty:activeGroup?.qty;
 const canShare=!!detail&&(selection.group===null||!!activeGroup)&&total!==undefined&&qty!==undefined;
 const effectiveMode=shareMode==="products"&&!ready?"summary":shareMode;
 const shareInput=useMemo<CategoryShareInput|null>(()=>shareOpen&&canShare?({categoryLabel,groupLabel:selection.group,periodLabel:overview.label,unit,qty:qty!,total:total!,groups:selectedGroups,mode:effectiveMode}):null,[shareOpen,canShare,categoryLabel,selection.group,overview.label,unit,qty,total,selectedGroups,effectiveMode]);
 const sharePayload=useMemo(()=>shareInput?buildHomeCategoryShare(shareInput):null,[shareInput]);
 const currentPhotos=photos?.input===shareInput?photos.pages:[];
 const photoIndex=Math.min(photoPart,Math.max(0,currentPhotos.length-1));
 useEffect(()=>{
  let alive=true,urls:string[]=[];
  setPhotos(null);setPhotoPart(0);setPhotoBusy(false);
  if(!shareInput||shareStyle!=="picture")return;
  setPhotoBusy(true);setShareFeedback("");
  void import("@/lib/m238-home-category-picture").then(({makeHomeCategoryPictures})=>makeHomeCategoryPictures(shareInput)).then(files=>{
   if(!alive)return;
   const pages=files.map(file=>{const url=URL.createObjectURL(file);urls.push(url);return{file,url}});
   setPhotos({input:shareInput,pages})
  }).catch(()=>{if(alive)setShareFeedback("Gambar belum berhasil dibuat. Coba pilih format teks atau buka kembali.")}).finally(()=>{if(alive)setPhotoBusy(false)});
  return()=>{alive=false;for(const url of urls)URL.revokeObjectURL(url)};
 },[shareInput,shareStyle]);
 const sharePhoto=async(all=false)=>{
  const files=all?currentPhotos.map(page=>page.file):currentPhotos[photoIndex]?[currentPhotos[photoIndex].file]:[];
  if(!files.length)return;setShareFeedback("");
  try{
   if(navigator.share&&(!navigator.canShare||navigator.canShare({files})))await navigator.share({files,title:`Penjualan ${title} • ${overview.label}`});
   else setShareFeedback("Share foto belum didukung. Unduh PNG lalu kirim ke WhatsApp.")
  }catch(error){if(!shareWasCancelled(error))setShareFeedback("Share foto belum berhasil. Unduh PNG lalu kirim manual.")}
 };
 const partIndex=sharePayload?Math.min(sharePart,sharePayload.messages.length-1):0;
 const shareMessage=sharePayload?.messages[partIndex]||"";
 const openShare=()=>{setShareOpen(value=>!value);setShareMode(ready?"products":"summary");setShareStyle("picture");setSharePart(0);setPhotoPart(0);setShareFeedback("")};
 const sendWhatsApp=()=>{if(shareMessage)window.open(`https://wa.me/?text=${encodeURIComponent(shareMessage)}`,"_blank","noopener,noreferrer")};
 const copyShare=async()=>{if(!sharePayload)return;try{await navigator.clipboard.writeText(sharePayload.fullText);setShareFeedback("Teks lengkap disalin.")}catch{setShareFeedback("Tidak bisa menyalin otomatis. Pilih dan salin teks pada kotak pesan.")}};
 const nativeShare=async()=>{if(!sharePayload||!navigator.share)return;try{await navigator.share({title:`Penjualan ${title} • ${overview.label}`,text:sharePayload.fullText})}catch(error){if(!shareWasCancelled(error))setShareFeedback("Share belum berhasil. Gunakan WhatsApp per bagian atau salin teks.")}};
 return <Sheet open onClose={onClose} title={`Detail ${categoryLabel} • ${overview.label}`}>
  <div className="m238m-stack">
   <Card className="m238m-detail-sales"><span>{title}</span><strong>{total===undefined?"—":money.format(total)}</strong><small>{qty===undefined?"Qty belum tersedia":`${num.format(qty)} ${unit}`} • {overview.label}</small></Card>
   {canShare?<button type="button" className="m238m-home-wa-trigger" onClick={openShare} aria-expanded={shareOpen}><MessageCircle size={19}/><span>Share WhatsApp</span><ChevronRight size={16} aria-hidden="true"/></button>:null}
   {sharePayload?<Card className="m238m-form-card m238m-home-wa-panel">
    <div className="m238m-segment" role="group" aria-label="Media share WhatsApp"><button type="button" className={shareStyle==="picture"?"active":""} aria-pressed={shareStyle==="picture"} onClick={()=>{setShareStyle("picture");setShareFeedback("")}}>Kartu Gambar</button><button type="button" className={shareStyle==="text"?"active":""} aria-pressed={shareStyle==="text"} onClick={()=>{setShareStyle("text");setShareFeedback("")}}>Teks</button></div>
    <div className="m238m-segment" role="group" aria-label="Format share WhatsApp"><button type="button" className={effectiveMode==="summary"?"active":""} aria-pressed={effectiveMode==="summary"} onClick={()=>{setShareMode("summary");setSharePart(0);setShareFeedback("")}}>Ringkasan</button><button type="button" disabled={!ready} className={effectiveMode==="products"?"active":""} aria-pressed={effectiveMode==="products"} onClick={()=>{setShareMode("products");setSharePart(0);setShareFeedback("")}}>Detail Produk</button></div>
    {shareStyle==="picture"?<>
     {photoBusy?<p role="status" className="m238m-wa-photo-status">Menyiapkan kartu laporan…</p>:currentPhotos.length?<div className="m238m-wa-photo-stack">
      <img src={currentPhotos[photoIndex].url} alt={`Preview laporan ${title} halaman ${photoIndex+1}`} className="m238m-wa-photo-preview"/>
      {currentPhotos.length>1?<div className="m238m-wa-parts"><button type="button" disabled={photoIndex===0} onClick={()=>setPhotoPart(photoIndex-1)}>Sebelumnya</button><small>Foto {photoIndex+1}/{currentPhotos.length}</small><button type="button" disabled={photoIndex===currentPhotos.length-1} onClick={()=>setPhotoPart(photoIndex+1)}>Berikutnya</button></div>:null}
      <button type="button" className="m238m-primary m238m-wa-send" onClick={()=>void sharePhoto()}><Share2 size={17}/>Share foto ke WhatsApp{currentPhotos.length>1?` · ${photoIndex+1}`:""}</button>
      <div className="m238m-wa-secondary"><a className="m238m-link-button" href={currentPhotos[photoIndex].url} download={currentPhotos[photoIndex].file.name}>Unduh PNG</a>{currentPhotos.length>1?<button type="button" className="m238m-link-button" onClick={()=>void sharePhoto(true)}>Share semua foto</button>:null}</div>
     </div>:null}
    </>:<>
    <label className="m238m-form-label">Preview pesan<textarea className="m238m-wa-message" readOnly value={shareMessage}/></label>
    {sharePayload.messages.length>1?<><div className="m238m-wa-parts"><button type="button" disabled={partIndex===0} onClick={()=>{setSharePart(partIndex-1);setShareFeedback("")}}>Sebelumnya</button><small>Bagian {partIndex+1}/{sharePayload.messages.length}</small><button type="button" disabled={partIndex===sharePayload.messages.length-1} onClick={()=>{setSharePart(partIndex+1);setShareFeedback("")}}>Berikutnya</button></div><small>Produk banyak, pesan dibagi agar link WhatsApp tidak terlalu panjang.</small></>:null}
    <button type="button" className="m238m-primary m238m-wa-send" onClick={sendWhatsApp}><MessageCircle size={17}/>Buka WhatsApp{sharePayload.messages.length>1?` · Bagian ${partIndex+1}`:""}</button>
    <div className="m238m-wa-secondary"><button type="button" className="m238m-link-button" onClick={()=>void copyShare()}>Salin teks lengkap</button>{sharePayload.messages.length>1?<button type="button" className="m238m-link-button" onClick={()=>void nativeShare()} disabled={typeof navigator==="undefined"||!navigator.share}>Share semua</button>:null}</div>
    </>}
    {shareFeedback?<small role="status">{shareFeedback}</small>:null}
   </Card>:null}
   {detail?<Card className="m238m-form-card">
    <label className="m238m-form-label">Kategori<select value={selection.group??""} onChange={event=>{onSelectGroup(event.target.value||null);setSearch("");setVisible(60);setShareOpen(false);setSharePart(0);setShareFeedback("")}}><option value="">Semua {categoryLabel}</option>{groups.map(group=><option key={group.label} value={group.label}>{group.label}</option>)}</select></label>
    {ready?<label className="m238m-form-label">Cari produk<input type="search" placeholder="Nama produk, SKU, brand…" value={search} onChange={event=>{setSearch(event.target.value);setVisible(60)}}/></label>:null}
   </Card>:null}
   {!ready?<Card className="m238m-empty">Rincian produk belum tersedia. Perbarui dashboard untuk memuat data terbaru.</Card>:<>
    <div className="m238m-section-head"><h2>Produk Terjual</h2><span>{num.format(filtered.length)} produk</span></div>
    <div className="m238m-list">{filtered.slice(0,visible).map(({product,group})=><Card key={JSON.stringify([group,product.id])} className="m238m-product-detail-row m238m-home-product-row"><div><strong>{product.name}</strong><span>{[selection.group===null?group:"",product.article,product.brand,product.vendor&&product.vendor!==product.brand?product.vendor:""].filter(Boolean).join(" • ")}</span></div><div><b>{money.format(product.value)}</b><small>{num.format(product.qty)} {unit}</small></div></Card>)}
     {!filtered.length?<Card className="m238m-empty">{query?"Tidak ada produk yang cocok.":"Belum ada penjualan produk pada periode ini."}</Card>:null}
    </div>
    {filtered.length>visible?<button type="button" className="m238m-link-button m238m-home-products-more" onClick={()=>setVisible(value=>value+60)}>Tampilkan lebih banyak ({num.format(filtered.length-visible)})</button>:null}
   </>}
  </div>
 </Sheet>
}

function HomeModeTabs({mode,setMode,period,years}:{mode:HomeMode;setMode:(v:HomeMode)=>void;period:string;years?:ComparisonFilter}){
 return <div className="m238m-home-tabs">
    <button className={mode==="monthly"?"active":""} onClick={()=>setMode("monthly")}>Overview Bulanan</button>
    <button className={mode==="ytd"?"active":""} onClick={()=>setMode("ytd")}>YTD Overview</button>
    <button className={mode==="compare"?"active":""} onClick={()=>setMode("compare")}>Compare<br/>{(years??defaultComparison(period)).previous} vs {(years??defaultComparison(period)).current}</button>
  </div>
}

export function HomeScreen({mode,setMode,showTabs=true,overview,traffic,cvr,achievement,periodMode,fullLoading,operational,onOpenSalesDetail,onGoSales,onGoTeam,onGoReport,onShare}:{mode:HomeMode;setMode:(v:HomeMode)=>void;showTabs?:boolean;overview:Overview;traffic:Traffic|null;cvr:number;achievement:number;periodMode:DashboardPeriodMode;fullLoading:boolean;operational:ReactNode;onOpenSalesDetail:()=>void;onGoSales:()=>void;onGoTeam:()=>void;onGoReport:()=>void;onShare:()=>void}){
 const[category,setCategory]=useState<"amount"|"device"|"accessories"|"vas">("amount");
 const[categoryPick,setCategoryPick]=useState<HomeCategorySelection|null>(null);
 const categoryScope=`${overview.period}|${overview.label}`;
 const categorySelection=categoryPick?.scope===categoryScope&&mode==="monthly"?categoryPick:null;
 const openCategoryDetail=(kind:OverviewCategoryKind,group:string|null=null)=>setCategoryPick({kind,group,scope:categoryScope});
 useEffect(()=>{setCategoryPick(null)},[categoryScope,mode]);
 const categoryTabs=[{key:"amount",label:"Total Sales"},{key:"device",label:"Device"},{key:"accessories",label:"ACC"},{key:"vas",label:"VAS"}] as const;
 const categoryLabel=categoryTabs.find(x=>x.key===category)!.label;
 const categorySales=overview.summary[category],categoryTarget=overview.target[category],hasCategoryTarget=categoryTarget>0;
 const categoryAchievement=hasCategoryTarget?categorySales/categoryTarget*100:0,categoryGap=Math.max(0,categoryTarget-categorySales);
 const categoryPoint=category==="amount"?overview.summary.point.total:overview.summary.point[category];
 const categoryDetail=category==="amount"?null:overview.categoryDetails?.[category];
 const categoryStaff=category==="amount"?[]:[...overview.staff].filter(person=>person[category]!==0).sort((a,b)=>b[category]-a[category]);
 const salesRows=overview.daily||[],latestDataDate=salesRows.at(-1)?.date||"",latestSales=salesRows.at(-1)?.amount||0,prevSales=salesRows.at(-2)?.amount||0,salesDelta=prevSales?((latestSales-prevSales)/prevSales)*100:null;
 const trafficRows=traffic?.daily||[],homeTraffic=trafficForSalesDates(salesRows.map(r=>r.date),trafficRows),latestTraffic=trafficRows.at(-1)?.traffic||0,prevTraffic=trafficRows.at(-2)?.traffic||0,trafficDelta=prevTraffic?((latestTraffic-prevTraffic)/prevTraffic)*100:null;
 const insight=salesDelta==null
  ? (achievement>=100?"Target bulan ini sudah tercapai. Pertahankan momentum penjualan.":achievement>=80?"Achievement sudah mendekati target. Fokuskan opportunity yang siap closing.":"Achievement masih perlu didorong. Prioritaskan opportunity dan follow-up yang aktif.")
  : `Sales hari terakhir ${salesDelta>=0?"naik":"turun"} ${pct(Math.abs(salesDelta))} dibanding hari sebelumnya.`;

 const categoryAttention=[
  {label:"Device",actual:overview.summary.device,target:overview.target.device},
  {label:"Accessories",actual:overview.summary.accessories,target:overview.target.accessories},
  {label:"VAS",actual:overview.summary.vas,target:overview.target.vas}
 ].filter(x=>x.target>0&&x.actual<x.target).sort((a,b)=>(a.actual/a.target)-(b.actual/b.target));
 const homeAlerts=overview.period===periodNow()?[
  ...(latestDataDate&&latestDataDate<today()?[{key:"stale",title:"Data penjualan belum hari ini",detail:`Data terakhir ${salesDateLabel(latestDataDate)}. Perbarui SPW bila transaksi hari ini sudah tersedia.`}]:[]),
  ...(overview.target.amount<=0?[{key:"target",title:"Target bulan belum tersedia",detail:"Tambahkan target agar kebutuhan closing dan achievement dapat dihitung."}]:overview.summary.estimate.amount<overview.target.amount?[{key:"projection",title:"Proyeksi masih di bawah target",detail:`Estimasi akhir bulan ${money.format(overview.summary.estimate.amount)}.`}]:[])
 ]:[];
 const staffRows=(overview.staff||[]).filter(x=>!/digimap\.co\.id|online/i.test(`${x.name} ${x.position||""}`));
 const ranked=[...staffRows].sort((a,b)=>b.amount-a.amount);
 const topStaff=ranked[0]||null;
 const followStaff=[...staffRows].filter(s=>(s.achievement??((s.target||s.targets?.amount||0)>0?s.amount/(s.target||s.targets?.amount||1)*100:100))<100).sort((a,b)=>(a.achievement??0)-(b.achievement??0))[0]||null;
 const lobQty=staffRows.reduce((a,s)=>({iphone:a.iphone+Number(s.lob?.iphone||0),ipad:a.ipad+Number(s.lob?.ipad||0),mac:a.mac+Number(s.lob?.mac||0),watch:a.watch+Number(s.lob?.watch||0),airpods:a.airpods+Number(s.lob?.airpods||0)}),{iphone:0,ipad:0,mac:0,watch:0,airpods:0});
 const lobRows=[["iPhone",lobQty.iphone],["iPad",lobQty.ipad],["MacBook",lobQty.mac],["Apple Watch",lobQty.watch],["AirPods",lobQty.airpods]].sort((a,b)=>Number(b[1])-Number(a[1]));
 return <>
 <div className="m238m-stack m238m-enter">
  {showTabs?<HomeModeTabs mode={mode} setMode={setMode} period={overview.period}/>:null}

  {fullLoading?<Skeleton/>:mode==="monthly"?<>
    <div className="m238m-section-head"><h2>Store Performance</h2>{category!=="amount"?<button className="m238m-link-button" onClick={()=>setCategory("amount")}>Total Sales</button>:null}</div>
    <div className="m238m-stack" key={category}>
    <Card className={`m238m-hero m238m-home-hero m238m-category-hero-${category}`}>
     <div className="m238m-hero-title"><span>{categoryLabel}</span><button type="button" className="m238m-hero-detail" onClick={category==="amount"?onOpenSalesDetail:()=>openCategoryDetail(category)} aria-label={`Lihat detail ${categoryLabel}`}><ChevronRight size={18}/></button></div>
     <strong>{money.format(categorySales)}</strong><p>{hasCategoryTarget?`${pct(categoryAchievement)} dari Target`:"Target belum diisi"}</p><Progress value={categoryAchievement}/>
     <div className="m238m-hero-meta"><span>Target <b>{hasCategoryTarget?money.format(categoryTarget):"Belum diisi"}</b></span><span>{periodMode==="month"?(category==="amount"?"Point Store":`Point ${categoryLabel}`):"Periode"} <b>{periodMode==="month"?categoryPoint.toFixed(1):overview.label}</b></span></div>
    </Card>
    <div className="m238m-home-category-tiles" role="group" aria-label="Kategori penjualan">{categoryTabs.slice(1).map(t=><button key={t.key} aria-pressed={category===t.key} onClick={()=>setCategory(category===t.key?"amount":t.key)}><span>{t.label}</span><strong>{money.format(overview.summary[t.key])}</strong><small>{overview.target[t.key]>0?pct(overview.summary[t.key]/overview.target[t.key]*100):"—"}</small></button>)}</div>
    {category==="amount"?<div className="m238m-home-category-tiles m238m-home-gap"><div><span>Estimasi</span><strong>{money.format(overview.summary.estimate.amount)}</strong></div><div><span>Sisa Target</span><strong>{hasCategoryTarget?money.format(categoryGap):"—"}</strong></div></div>:null}
    <div className="m238m-grid m238m-home-kpis"><Metric label={`Achievement${category==="amount"?"":` ${categoryLabel}`}`} value={hasCategoryTarget?pct(categoryAchievement):"—"} sub={!hasCategoryTarget?"Target belum diisi":categoryAchievement>=100?"Target tercapai":"Need Push"}/><Metric label={`Gap${category==="amount"?" ke Target":` ${categoryLabel}`}`} value={hasCategoryTarget?money.format(categoryGap):"—"} sub={!hasCategoryTarget?"Target belum diisi":categoryGap>0?"Sisa ke target":"Target tercapai"}/>{category==="amount"?<><Metric label="CVR" value={homeTraffic.complete&&homeTraffic.total>0?pct(cvr):"—"} sub={homeTraffic.complete?"Traffic → transaksi":homeTraffic.salesDays?homeTraffic.coveredDays+"/"+homeTraffic.salesDays+" hari berdata":"Traffic belum tersedia"}/><Metric label="UPT" value={overview.summary.upt.toFixed(1)} sub="Unit per transaksi"/></>:<><Metric label={`Qty ${categoryLabel}`} value={categoryDetail?num.format(categoryDetail.qty):"—"} sub={category==="device"?"Unit device terjual":"Qty terjual"}/><Metric label={`Invoice ${categoryLabel}`} value={categoryDetail?num.format(categoryDetail.invoices):"—"} sub="Invoice berisi kategori ini"/></>}</div>
    {category==="amount"&&salesRows.length>1?<Card className="m238m-home-trend"><div className="m238m-section-head"><h2>Sales Trend</h2><span>7 hari terakhir</span></div><div className="m238m-trend-bars">{salesRows.slice(-7).map(row=><div key={row.date}><div title={money.format(row.amount)} style={{height:`${Math.max(2,row.amount/Math.max(1,...salesRows.slice(-7).map(r=>r.amount))*70)}px`}}/><small>{row.date.slice(-2)}</small></div>)}</div><small>Terakhir {salesDateLabel(latestDataDate)} · {money.format(latestSales)}</small></Card>:null}
    {category==="amount"?<details className="m238m-home-fold"><summary>Status data &amp; fokus staff</summary>{operational}</details>:null}
    <TargetRecoveryPanel plan={overview.targetRecovery} category={category}/>
    {category!=="amount"?<>
     <div className="m238m-section-head"><h2>{category==="device"?"Penjualan per Device":category==="accessories"?"Rincian Accessories":"Qoala & Provider"}</h2><span>{overview.label}</span></div>
     {categoryDetail?<div className="m238m-list">{categoryDetail.items.map(item=><button type="button" key={item.label} className="m238m-click-card" onClick={()=>openCategoryDetail(category,item.label)} aria-label={`Lihat detail ${item.label}`}><Card className="m238m-product-detail-row m238m-home-category-row"><div><strong>{item.label}</strong><span>{num.format(item.qty)} {category==="device"?"unit":"qty"}</span></div><div><b>{money.format(item.value)}</b><small>{categorySales?pct(item.value/categorySales*100):"0%"} dari {categoryLabel}<ChevronRight size={14} aria-hidden="true"/></small></div></Card></button>)}{!categoryDetail.items.length?<Card className="m238m-empty">Belum ada penjualan {categoryLabel} pada periode ini.</Card>:null}</div>:<Card className="m238m-empty">Rincian belum tersedia. Perbarui dashboard untuk memuat data terbaru.</Card>}
     <div className="m238m-section-head"><h2>Penjualan {categoryLabel} per Staff</h2><span>{categoryStaff.length} staff</span></div>
     <div className="m238m-list">{categoryStaff.map(person=><Card key={person.id} className="m238m-product-detail-row"><div><strong>{person.name}</strong></div><b>{money.format(person[category])}</b></Card>)}{!categoryStaff.length?<Card className="m238m-empty">Belum ada penjualan {categoryLabel} staff.</Card>:null}</div>
    </>:<>
    <details className="m238m-home-fold"><summary>Closing &amp; notifikasi penting</summary><ClosingNeeds overview={overview}/>
    <div className="m238m-section-head"><h2>Notifikasi Penting</h2><span>{homeAlerts.length+categoryAttention.length+(followStaff?1:0)} item</span></div>
    {homeAlerts.length?<div className="m238m-home-alerts">{homeAlerts.map(alert=><Card key={alert.key} className="m238m-home-alert"><Bell size={18}/><div><strong>{alert.title}</strong><small>{alert.detail}</small></div></Card>)}</div>:null}
    <div className="m238m-attention-grid">
      {categoryAttention.slice(0,3).map(x=>{const a=x.target?x.actual/x.target*100:0;return <Card key={x.label} className="m238m-attention-card"><span>{x.label}</span><strong>{pct(a)}</strong><small>Belum achieve • gap {money.format(Math.max(0,x.target-x.actual))}</small></Card>})}
      {followStaff?<button className="m238m-click-card" onClick={onGoTeam}><Card className="m238m-attention-card staff"><span>Staff perlu follow-up</span><strong>{shortStaffName(followStaff.name)}</strong><small>Achievement {pct(followStaff.achievement??0)} • cek Team</small></Card></button>:null}
      {!homeAlerts.length&&!categoryAttention.length&&!followStaff?<Card className="m238m-attention-ok"><Target size={18}/><div><strong>Tidak ada warning utama</strong><small>Target kategori dan staff berada di jalur yang baik.</small></div></Card>:null}
    </div>

    </details>
    <div className="m238m-section-head"><h2>LOB Performance</h2><button className="m238m-link-button" onClick={onGoSales}>Lihat Semua</button></div>
    <div className="m238m-lob-strip">{lobRows.map(([label,value])=><Card key={String(label)} className="m238m-lob-mini"><span>{label}</span><strong>{num.format(Number(value))} unit</strong></Card>)}</div>

    <div className="m238m-section-head"><h2>Team Hari Ini</h2><button className="m238m-link-button" onClick={onGoTeam}>Lihat Semua</button></div>
    <div className="m238m-team-highlight">
      {topStaff?<button className="m238m-click-card" onClick={onGoTeam}><Card className="m238m-team-tile top"><span>Top Performer</span><strong>{shortStaffName(topStaff.name)}</strong><b>{money.format(topStaff.amount)}</b></Card></button>:null}
      {followStaff?<button className="m238m-click-card" onClick={onGoTeam}><Card className="m238m-team-tile follow"><span>Perlu Follow-up</span><strong>{shortStaffName(followStaff.name)}</strong><b>{money.format(followStaff.amount)}</b></Card></button>:null}
    </div>

    <div className="m238m-section-head"><h2>Quick Actions</h2></div>
    <div className="m238m-quick-actions">
      <button onClick={onGoSales}><TrendingUp size={17}/><span>Sales Periode</span></button>
      <button onClick={onGoReport}><FileDown size={17}/><span>Weekly Report</span></button>
      <button onClick={onGoReport}><MessageCircle size={17}/><span>Feedback</span></button>
      <button onClick={onShare}><Share2 size={17}/><span>Share</span></button>
    </div>

    <Card className="m238m-insight"><Lightbulb size={18}/><div><span>Insight Hari Ini</span><p>{insight}</p></div></Card>
    </>}
    </div>
  </>:mode==="ytd"?<YtdOverview overview={overview}/>:<CompareOverview overview={overview}/>}
 </div>
 {categorySelection?<HomeCategoryDetailSheet key={`${categorySelection.scope}|${categorySelection.kind}`} overview={overview} selection={categorySelection} onSelectGroup={group=>setCategoryPick({...categorySelection,group})} onClose={()=>setCategoryPick(null)}/>:null}
 </>
}

function YtdOverview({overview}:{overview:Overview}){
 const previous=overview.compareYears?.previous??2025,current=overview.compareYears?.current??2026;
 const y=overview.ytd,[selectedLob,setSelectedLob]=useState<CompareLob|null>(null);
 if(!y||!overview.comparison)return <Card className="m238m-empty">Data compare belum tersedia.</Card>;
 const lobs=overview.comparison.ready?(y.lobs||[]):[];
 const contribution=selectedLob&&y.amount2026?((selectedLob.amount2026||0)/y.amount2026)*100:0;
 return <>
  <ComparisonPeriodNote data={overview.comparison}/>
  <Card className="m238m-ytd-hero"><div className="m238m-section-head compact"><h2>Total Sales {comparisonModeLabel(overview.comparison?.mode??"ytd")}</h2></div><div className="m238m-compare-pair"><div><span>{current}</span><strong title={money.format(y.amount2026)}>{overview.comparison?.current.available?compactComparisonMoney(y.amount2026):"—"}</strong></div><div><span>{previous}</span><strong title={money.format(y.amount2025)}>{overview.comparison?.previous.available?compactComparisonMoney(y.amount2025):"—"}</strong></div></div><div className={"m238m-growth-pill "+((y.growth??0)>=0?"positive":"negative")}>{y.growth==null?"Growth —":(y.growth>=0?"+":"")+pct(y.growth)+" Growth"}</div><details className="mt-2 text-xs"><summary className="text-blue-600 font-semibold">Nominal lengkap</summary><p>{current}: {overview.comparison?.current.available?money.format(y.amount2026):"—"}</p><p>{previous}: {overview.comparison?.previous.available?money.format(y.amount2025):"—"}</p></details></Card>
  <ComparisonMetrics data={overview.comparison} years={overview.compareYears}/>
  {lobs.length?<><div className="m238m-section-head"><h2>Top LOB {comparisonModeLabel(overview.comparison.mode)}</h2><span>Tap untuk detail</span></div><div className="m238m-list">{lobs.map(r=><button key={r.lob} className="m238m-click-card" onClick={()=>setSelectedLob(r)}><Card className="m238m-compare-row"><div><strong>{r.lob}</strong><span>{num.format(r.qty2026||0)} vs {num.format(r.qty2025)} unit</span></div><div><b title={money.format(r.amount2026||0)}>{compactComparisonMoney(r.amount2026||0)}</b><small className={(r.growth||0)>=0?"positive":"negative"}>{r.growth==null?"—":(r.growth>=0?"+":"")+pct(r.growth)}</small><ChevronRight size={15}/></div></Card></button>)}</div></>:null}
  <Sheet open={!!selectedLob} onClose={()=>setSelectedLob(null)} title={selectedLob?`${selectedLob.lob} • Detail`:"LOB Detail"}>
   {selectedLob?<div className="m238m-stack">
    <Card className="m238m-detail-sales"><span>{selectedLob.lob} {comparisonModeLabel(overview.comparison.mode)} {current}</span><strong>{money.format(selectedLob.amount2026||0)}</strong><small>{num.format(selectedLob.qty2026||0)} unit</small></Card>
    <div className="m238m-detail-list">
      <div><span>Value {current}</span><b>{money.format(selectedLob.amount2026||0)}</b></div>
      <div><span>Value {previous}</span><b>{money.format(selectedLob.amount2025||0)}</b></div>
      <div><span>Variance Value</span><b className={(selectedLob.diff||0)>=0?"positive":"negative"}>{selectedLob.diff==null?"—":`${selectedLob.diff>=0?"+":""}${money.format(selectedLob.diff)}`}</b></div>
      <div><span>Growth Value</span><b className={(selectedLob.growth||0)>=0?"positive":"negative"}>{selectedLob.growth==null?"—":`${selectedLob.growth>=0?"+":""}${pct(selectedLob.growth)}`}</b></div>
      <div><span>Qty {current}</span><b>{num.format(selectedLob.qty2026||0)} unit</b></div>
      <div><span>Qty {previous}</span><b>{num.format(selectedLob.qty2025||0)} unit</b></div>
      <div><span>Variance Qty</span><b className={(selectedLob.qtyDiff||0)>=0?"positive":"negative"}>{selectedLob.qtyDiff==null?"—":`${selectedLob.qtyDiff>=0?"+":""}${num.format(selectedLob.qtyDiff)} unit`}</b></div>
      <div><span>Growth Qty</span><b className={(selectedLob.qtyGrowth||0)>=0?"positive":"negative"}>{selectedLob.qtyGrowth==null?"—":`${selectedLob.qtyGrowth>=0?"+":""}${pct(selectedLob.qtyGrowth)}`}</b></div>
      <div><span>Kontribusi ke Sales {comparisonModeLabel(overview.comparison.mode)} {current}</span><b>{pct(contribution)}</b></div>
    </div>
    <Card className="m238m-lob-compare-bar"><div><span>{previous}</span><b>{money.format(selectedLob.amount2025||0)}</b></div><div className="m238m-dual-bar"><i style={{width:`${Math.min(100,selectedLob.amount2025?100:0)}%`}}/><em style={{width:`${Math.min(100,selectedLob.amount2025?((selectedLob.amount2026||0)/selectedLob.amount2025)*100:100)}%`}}/></div><div><span>{current}</span><b>{money.format(selectedLob.amount2026||0)}</b></div></Card>
   </div>:null}
  </Sheet>
 </>
}

function CompareOverview({overview}:{overview:Overview}){
 const previous=overview.compareYears?.previous??2025,current=overview.compareYears?.current??2026;
 const[showMonthly,setShowMonthly]=useState(false);
 const rows=(overview.compare||[]).filter(r=>r.started);
 return <><YtdOverview overview={overview}/>{rows.length?<button type="button" className="m238m-link-button" onClick={()=>setShowMonthly(true)}>Detail per bulan <ChevronRight size={15}/></button>:null}
 <Sheet open={showMonthly} onClose={()=>setShowMonthly(false)} title={`Compare Total Sales ${previous} vs ${current}`}>
 <div className="m238m-stack"><ComparisonPeriodNote data={overview.comparison}/><div className="m238m-monthly-compare-list">{rows.map(r=><Card key={r.month} className="m238m-month-compare-card"><div className="m238m-month-compare-head"><strong>{new Intl.DateTimeFormat("id-ID",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(2000,r.month-1,1)))}</strong><small className={(r.growth||0)>=0?"positive":"negative"}>{r.growth==null?"—":`${r.growth>=0?"+":""}${pct(r.growth)}`}</small></div><div className="m238m-month-values"><div><span>{previous}</span><b>{money.format(r.amount2025)}</b></div><div><span>{current}</span><b>{r.amount2026==null?"—":money.format(r.amount2026)}</b></div></div><div className="m238m-month-variance"><span>Variance</span><b className={(r.diff||0)>=0?"positive":"negative"}>{r.diff==null?"—":`${r.diff>=0?"+":""}${money.format(r.diff)}`}</b></div></Card>)}</div></div></Sheet></>
}
function HomeSalesDetail({overview,traffic,summary}:{overview:Overview;traffic:Traffic|null;summary:DailySummary|null}){
 const ach=overview.target.amount?overview.summary.amount/overview.target.amount*100:0;
 const coverage=trafficForSalesDates((overview.daily??[]).map(r=>r.date),traffic?.daily??[]);
 const cvr=coverage.complete&&coverage.total>0?overview.summary.invoices/coverage.total*100:0;
 return <div className="m238m-stack">
  <Card className="m238m-detail-sales"><span>Total Sales</span><strong>{money.format(overview.summary.amount)}</strong><small>{overview.label}</small></Card>
  <div className="m238m-detail-list">
   {[
    ["Target",money.format(overview.target.amount)],
    ["Achievement",pct(ach)],
    ["Gap / Variance",money.format(overview.summary.gap)],
    ["Estimate",money.format(overview.summary.estimate.amount)],
    ["Point Store",overview.summary.point.total.toFixed(1)],
    ["Device",money.format(overview.summary.device)],
    ["Accessories",money.format(overview.summary.accessories)],
    ["VAS",money.format(overview.summary.vas)],
    ["Transaction",num.format(overview.summary.invoices)],
    ["Qty",num.format(overview.summary.qty)],
    ["UPT",overview.summary.upt.toFixed(1)],
    ["ATV",money.format(overview.summary.atv)],
    ["Traffic",summary?summaryTrafficText(summary.summary):coverage.available?num.format(coverage.total)+(coverage.complete?"":" ("+coverage.coveredDays+"/"+coverage.salesDays+" hari)"):"—"],
    ["CVR",summary?summaryCvrText(summary.summary):coverage.complete&&coverage.total>0?pct(cvr):"—"],
    ["Best Day",summary?.summary.bestDay?`${summary.summary.bestDay.date} • ${money.format(summary.summary.bestDay.amount)}`:"—"],
    ["Lowest Day",summary?.summary.lowestDay?`${summary.summary.lowestDay.date} • ${money.format(summary.summary.lowestDay.amount)}`:"—"],
    ["Growth vs Previous",summary?.summary.growthPct==null?"—":`${summary.summary.growthPct>=0?"+":""}${pct(summary.summary.growthPct)}`]
   ].map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}
  </div>
 </div>
}

function DailyCategorySheet({date,kind,open,onClose}:{date:string;kind:"device"|"accessories"|"vas"|null;open:boolean;onClose:()=>void}){
 const[data,setData]=useState<any>(null),[busy,setBusy]=useState(false),[vasTab,setVasTab]=useState<"qoala"|"telkomsel"|"xl"|"indosat">("qoala"),[deviceTab,setDeviceTab]=useState("all");
 useEffect(()=>{
  if(!open||!kind||!date)return;
  let alive=true;setBusy(true);setData(null);
  cachedJson<any>(`/api/daily-staff-detail?date=${date}&detail=1`,30000).then(d=>{if(alive)setData(d.detail||null)}).catch(()=>alive&&setData(null)).finally(()=>alive&&setBusy(false));
  return()=>{alive=false};
 },[open,kind,date]);
 useEffect(()=>{if(open){if(kind==="vas")setVasTab("qoala");if(kind==="device")setDeviceTab("all")}},[open,kind,date]);
 const title=kind==="device"?"Device Terjual":kind==="accessories"?"Accessories Terjual":"VAS Terjual";
 const deviceTabs=[{value:"all",label:"Semua"},{value:"iPhone",label:"iPhone"},{value:"iPad",label:"iPad"},{value:"MacBook",label:"Mac"},{value:"Apple Watch",label:"Apple Watch"},{value:"AirPods",label:"AirPods"}];
 const deviceLob=(product:any)=>{const raw=String(product.lob||"").trim(),name=String(product.name||"");if(raw==="Mac"||raw==="MacBook"||/^(?:MacBook|Mac mini|Mac Studio|Mac Pro|iMac)\b/i.test(name))return "MacBook";return raw};
 const products=(data?.products||[]) as any[],vasItems=(data?.vasItems||[]) as any[],items=kind==="vas"?vasItems.filter((item:any)=>item.provider===vasTab):products.filter((p:any)=>p.kind===kind&&(kind!=="device"||deviceTab==="all"||deviceLob(p)===deviceTab));
 const selectedDeviceLabel=deviceTabs.find(tab=>tab.value===deviceTab)?.label||"Semua",selectedDeviceValue=items.reduce((sum:number,item:any)=>sum+Number(item.value||0),0),selectedDeviceQty=items.reduce((sum:number,item:any)=>sum+Number(item.qty||0),0);
 const vasTabs=[{value:"qoala",label:"Qoala"},{value:"telkomsel",label:"Telkomsel"},{value:"xl",label:"XL"},{value:"indosat",label:"Indosat"}] as const;
 const selectedVas=vasTabs.find(tab=>tab.value===vasTab)!,selectedVasValue=items.reduce((sum:number,item:any)=>sum+Number(item.value||0),0),selectedVasQty=items.reduce((sum:number,item:any)=>sum+Number(item.qty||0),0);
 return <Sheet open={open} onClose={onClose} title={`${title} • ${date}`}>
  {busy?<Skeleton/>:data?<div className="m238m-stack">
   {kind==="device"?<div className="m238m-device-lob-tabs" role="group" aria-label="Filter LOB device">{deviceTabs.map(tab=><button type="button" key={tab.value} aria-pressed={deviceTab===tab.value} className={deviceTab===tab.value?"active":""} onClick={()=>setDeviceTab(tab.value)}>{tab.label}</button>)}</div>:null}
   {kind==="vas"?<Segmented value={vasTab} onChange={setVasTab} items={vasTabs.map(tab=>({...tab}))}/>:null}
   <Card className="m238m-detail-sales"><span>{kind==="vas"?`${selectedVas.label} Terjual`:kind==="device"&&deviceTab!=="all"?`${selectedDeviceLabel} Terjual`:title}</span><strong>{kind==="device"?money.format(deviceTab==="all"?Number(data.device||0):selectedDeviceValue):kind==="accessories"?money.format(Number(data.accessories||0)):money.format(selectedVasValue)}</strong><small>{kind==="vas"?`${num.format(selectedVasQty)} qty • ${salesDateLabel(date)}`:kind==="device"?`${num.format(selectedDeviceQty)} unit • ${salesDateLabel(date)}`:salesDateLabel(date)}</small></Card>
   <div className="m238m-list">
    {kind==="vas"?(items.length?items.map((v:any,i:number)=><Card key={v.provider+"-"+v.name+"-"+i} className="m238m-product-detail-row"><div><strong>{v.name}</strong><span>{selectedVas.label} • {num.format(Number(v.qty||0))} qty</span></div><b>{money.format(Number(v.value||0))}</b></Card>):<Card className="m238m-empty">Belum ada penjualan {selectedVas.label} pada tanggal ini.</Card>):(items.length?items.map((p:any,i:number)=><Card key={(p.article||p.name)+"-"+i} className="m238m-product-detail-row"><div><strong>{p.name}</strong><span>{kind==="device"?<>{p.focus?<b className="m238m-focus-badge">Focus</b>:null}{p.lob?<> {p.lob}</>:null}</>:<>{p.supplier?<b className="m238m-focus-badge">{p.supplier}</b>:null}{p.brandName?` ${p.brandName}`:""}{p.article?` • ${p.article}`:""}</>}</span></div><div><b>{num.format(Number(p.qty||0))} {kind==="device"?"unit":"qty"}</b><small>{money.format(Number(p.value||0))}</small></div></Card>):<Card className="m238m-empty">{kind==="device"&&deviceTab!=="all"?`Belum ada penjualan ${selectedDeviceLabel} pada tanggal ini.`:`Tidak ada ${kind==="device"?"device":"accessories"} yang terjual.`}</Card>)}
   </div>
  </div>:<Card className="m238m-empty">Detail penjualan belum tersedia.</Card>}
 </Sheet>
}

function SalesScreen({mode,setMode,daily,intradayControl,summary,loadError,onRetry,period,periodMode,selectedWeek,activeRange,onStaff,onDay,onShare}:{mode:SalesMode;setMode:(v:SalesMode)=>void;daily:Daily|null;intradayControl:IntradayController;summary:DailySummary|null;loadError:string;onRetry:()=>void;period:string;periodMode:DashboardPeriodMode;selectedWeek:string;activeRange:{from:string;to:string}|null;onStaff:(s:Staff)=>void;onDay:(r:DailyRow)=>void;onShare:()=>void}){
 const[showTodayDetail,setShowTodayDetail]=useState(false),[dailyCard,setDailyCard]=useState<"overall"|"device"|"accessories"|"vas">("overall"),[metricPick,setMetricPick]=useState<"upt"|"invoice"|"qty"|null>(null),[metricDetail,setMetricDetail]=useState<any>(null),[metricBusy,setMetricBusy]=useState(false),[invoiceDetail,setInvoiceDetail]=useState<any>(null),[categoryPick,setCategoryPick]=useState<"device"|"accessories"|"vas"|null>(null),[dailyLobPick,setDailyLobPick]=useState<{label:string;key:"iphone"|"mac"|"ipad"|"watch"|"airpods"}|null>(null),[dailyVasPick,setDailyVasPick]=useState<{label:string;key:"qoala"|"telkomsel"|"xl"|"indosat"}|null>(null),[dailyDrillStaff,setDailyDrillStaff]=useState<Staff|null>(null),[dailyProductDetail,setDailyProductDetail]=useState<any>(null),[dailyVasDetail,setDailyVasDetail]=useState<any>(null),[dailyProductBusy,setDailyProductBusy]=useState(false),[dailyVasBusy,setDailyVasBusy]=useState(false);
 const ach=daily?.total.target?daily.total.amount/daily.total.target*100:0,device=daily?Math.max(0,daily.total.amount-daily.total.accessories-daily.total.vas):0,deviceTarget=daily?Math.max(0,daily.total.target-daily.total.accTarget-daily.total.vasTarget):0,accAch=daily?.total.accTarget?daily.total.accessories/daily.total.accTarget*100:0,vasAch=daily?.total.vasTarget?daily.total.vas/daily.total.vasTarget*100:0;
 const dailyCardData=dailyCard==="device"?{label:"Device Today",actual:device,target:deviceTarget,achievement:deviceTarget?device/deviceTarget*100:0,detail:"device" as const}:dailyCard==="accessories"?{label:"ACC Today",actual:Number(daily?.total.accessories||0),target:Number(daily?.total.accTarget||0),achievement:accAch,detail:"accessories" as const}:dailyCard==="vas"?{label:"VAS Today",actual:Number(daily?.total.vas||0),target:Number(daily?.total.vasTarget||0),achievement:vasAch,detail:"vas" as const}:{label:"Sales Today",actual:Number(daily?.total.amount||0),target:Number(daily?.total.target||0),achievement:ach,detail:null};
 const dailyCardGap=Math.max(0,dailyCardData.target-dailyCardData.actual);
 const dailyLob=daily?.staff.reduce((a,s)=>({iphone:a.iphone+Number(s.lob?.iphone||0),mac:a.mac+Number(s.lob?.mac||0),ipad:a.ipad+Number(s.lob?.ipad||0),watch:a.watch+Number(s.lob?.watch||0),airpods:a.airpods+Number(s.lob?.airpods||0)}),{iphone:0,mac:0,ipad:0,watch:0,airpods:0})||{iphone:0,mac:0,ipad:0,watch:0,airpods:0};
 const dailyVas=daily?.staff.reduce((a,s)=>({qoalaQty:a.qoalaQty+Number(s.vasDetail?.qoala?.qty||0),qoalaValue:a.qoalaValue+Number(s.vasDetail?.qoala?.value||0),telkomselQty:a.telkomselQty+Number(s.vasDetail?.telkomsel?.qty||0),telkomselValue:a.telkomselValue+Number(s.vasDetail?.telkomsel?.value||0),xlQty:a.xlQty+Number(s.vasDetail?.xl?.qty||0),xlValue:a.xlValue+Number(s.vasDetail?.xl?.value||0),indosatQty:a.indosatQty+Number(s.vasDetail?.indosat?.qty||0),indosatValue:a.indosatValue+Number(s.vasDetail?.indosat?.value||0)}),{qoalaQty:0,qoalaValue:0,telkomselQty:0,telkomselValue:0,xlQty:0,xlValue:0,indosatQty:0,indosatValue:0})||{qoalaQty:0,qoalaValue:0,telkomselQty:0,telkomselValue:0,xlQty:0,xlValue:0,indosatQty:0,indosatValue:0};
 const dailyRows=[...(summary?.dailyRows||[])].sort((a,b)=>a.date.localeCompare(b.date));
 const lobMeta=[["iPhone","iphone",dailyLob.iphone],["MacBook","mac",dailyLob.mac],["iPad","ipad",dailyLob.ipad],["Apple Watch","watch",dailyLob.watch],["AirPods","airpods",dailyLob.airpods]] as const;
 const vasMeta=[["Qoala","qoala",dailyVas.qoalaValue,dailyVas.qoalaQty],["Telkomsel","telkomsel",dailyVas.telkomselValue,dailyVas.telkomselQty],["XL","xl",dailyVas.xlValue,dailyVas.xlQty],["Indosat","indosat",dailyVas.indosatValue,dailyVas.indosatQty]] as const;
 const openMetricDetail=async(kind:"upt"|"invoice"|"qty")=>{
   setMetricPick(kind);setMetricBusy(true);
   try{const d=await cachedJson<any>(`/api/daily-staff-detail?date=${daily?.date||today()}&detail=1`,15000,true);setMetricDetail(d||null)}
   catch{setMetricDetail(null)}finally{setMetricBusy(false)}
 };
 const openDailyLob=async(label:string,key:"iphone"|"mac"|"ipad"|"watch"|"airpods")=>{
   setDailyLobPick({label,key});setDailyDrillStaff(null);
   if(dailyProductDetail)return;
   setDailyProductBusy(true);
   try{setDailyProductDetail(await cachedJson<any>(`/api/daily-lob-detail?date=${daily?.date||today()}`,30000,true))}
   catch{setDailyProductDetail(null)}finally{setDailyProductBusy(false)}
 };

 const openDailyVas=async(label:string,key:"qoala"|"telkomsel"|"xl"|"indosat")=>{
   setDailyVasPick({label,key});setDailyDrillStaff(null);
   if(dailyVasDetail)return;
   setDailyVasBusy(true);
   try{setDailyVasDetail(await cachedJson<any>(`/api/daily-vas-detail?date=${daily?.date||today()}`,30000,true))}
   catch{setDailyVasDetail(null)}finally{setDailyVasBusy(false)}
 };
 const dailyLobKey=dailyLobPick?.key,dailyVasKey=dailyVasPick?.key;
 const lobStaff=dailyLobKey&&daily?daily.staff.filter(st=>Number(st.lob?.[dailyLobKey]||0)>0).sort((a,b)=>Number(b.lob?.[dailyLobKey]||0)-Number(a.lob?.[dailyLobKey]||0)):[];
 const vasStaff=dailyVasKey&&daily?daily.staff.filter(st=>Number(st.vasDetail?.[dailyVasKey]?.qty||0)>0||Number(st.vasDetail?.[dailyVasKey]?.value||0)>0).sort((a,b)=>Number(b.vasDetail?.[dailyVasKey]?.value||0)-Number(a.vasDetail?.[dailyVasKey]?.value||0)):[];
 const productPrefix=(key:string)=>key==="iphone"?"iPhone":key==="mac"?"MacBook":key==="ipad"?"iPad":key==="watch"?"Apple Watch":"AirPods";
 const dailyGroupProducts=dailyLobKey?((dailyProductDetail?.lob?.products||[]) as Array<{name:string;qty:number;value:number}>).filter(p=>Number(p.qty||0)>0&&(dailyLobKey==="iphone"?p.name.startsWith("iPhone"):dailyLobKey==="mac"?p.name.startsWith("MacBook"):dailyLobKey==="ipad"?p.name.startsWith("iPad"):dailyLobKey==="watch"?p.name.startsWith("Apple Watch"):p.name.startsWith("AirPods"))).sort((a,b)=>Number(b.qty||0)-Number(a.qty||0)):[];
 const selectedProductStaff=dailyDrillStaff&&dailyLobKey?(dailyProductDetail?.lob?.staff||[]).find((x:any)=>String(x.id)===String(dailyDrillStaff.id)):undefined;
 const selectedProducts=dailyDrillStaff&&dailyLobKey?Object.entries(selectedProductStaff?.products||{}).filter(([name,v]:any)=>name.startsWith(productPrefix(dailyLobKey))&&Number(v?.qty||0)>0).map(([name,v]:any)=>({name,qty:Number(v.qty||0),value:Number(v.value||0)})).sort((a,b)=>b.qty-a.qty):[];
 const selectedVasStaff=dailyDrillStaff&&dailyVasKey?(dailyVasDetail?.staff||[]).find((x:any)=>String(x.id)===String(dailyDrillStaff.id)):undefined;
 const selectedVasProducts=dailyDrillStaff&&dailyVasKey?((selectedVasStaff?.providers?.[dailyVasKey]?.products||[]) as Array<{label:string;article:string;description:string;qty:number;value:number;invoices:string[]}>):[];
 return <div className="m238m-stack m238m-enter">
  <Segmented value={mode} onChange={setMode} items={[{value:"daily",label:"Daily"},{value:"summary",label:"Summary"},{value:"lob",label:"Fokus Product"},{value:"champion",label:"LOB Champion"}]}/>
  {loadError?<Card className="m238m-empty"><span role="alert">{loadError}{((mode==="daily"&&daily)||((mode==="summary"||mode==="lob")&&summary))?" Menampilkan data terakhir.":""}</span> <button type="button" onClick={onRetry}>Coba lagi</button></Card>:null}
  {mode==="daily"?(daily?<>
    {daily.fastUpdatedAt?<div className="m238m-data-freshness"><span>Data terakhir {new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date(daily.fastUpdatedAt))} WIB</span>{daily.fastSource==="live-refresh"?<b className="live">Live Refresh</b>:Date.now()-new Date(daily.fastUpdatedAt).getTime()>30*60*1000?<b>Perlu Refresh</b>:null}</div>:null}
    <div className="m238m-focus-tabs">{[["overall","Overall"],["device","Device"],["accessories","ACC"],["vas","VAS"]].map(([value,label])=><button key={value} className={dailyCard===value?"active":""} onClick={()=>setDailyCard(value as typeof dailyCard)}>{label}</button>)}</div>
    <button className="m238m-click-card" onClick={()=>dailyCardData.detail?setCategoryPick(dailyCardData.detail):setShowTodayDetail(true)}><Card className="m238m-hero compact m238m-sales-hero m238m-tappable-card"><div className="m238m-weekly-hero-title"><span>{dailyCardData.label}</span><ChevronRight size={18}/></div><strong>{money.format(dailyCardData.actual)}</strong><p>Target {money.format(dailyCardData.target)} • {pct(dailyCardData.achievement)}</p><Progress value={dailyCardData.achievement}/><small className="m238m-tap-hint">Tap untuk lihat detail {dailyCard==="overall"?"penjualan hari ini":dailyCardData.label.replace(" Today","")}</small></Card></button>

    <div className="m238m-sales-status-grid">
      <Card className="m238m-sales-status"><span>Achievement {dailyCard==="overall"?"":dailyCardData.label.replace(" Today","")}</span><strong>{pct(dailyCardData.achievement)}</strong><small>{dailyCardData.achievement>=100?"Target tercapai":"Masih perlu closing"}</small></Card>
      <Card className="m238m-sales-status"><span>Gap {dailyCard==="overall"?"Hari Ini":dailyCardData.label.replace(" Today","")}</span><strong>{money.format(dailyCardGap)}</strong><small>{dailyCardGap>0?"Sisa ke target":"Sudah achieve"}</small></Card>
    </div>

    <IntradayTrafficCard report={daily} control={intradayControl}/>
    {dailyCard==="accessories"?<MobileDailyAccVendors date={daily.date} updatedAt={daily.fastUpdatedAt} accTotal={daily.total.accessories} staff={daily.staff}/>:<>
    <div className="m238m-section-head"><h2>Breakdown Hari Ini</h2><span>Value</span></div>
    <div className="m238m-sales-breakdown">
      <button className="m238m-click-card" onClick={()=>setCategoryPick("device")}><Card className="m238m-sales-breakdown-card m238m-tappable-card"><span>Device</span><strong>{money.format(device)}</strong><small>Tap untuk detail</small></Card></button>
      <button className="m238m-click-card" onClick={()=>setCategoryPick("accessories")}><Card className="m238m-sales-breakdown-card m238m-tappable-card"><span>ACC</span><strong>{money.format(daily.total.accessories)}</strong><small>{pct(accAch)} • Tap detail</small></Card></button>
      <button className="m238m-click-card" onClick={()=>setCategoryPick("vas")}><Card className="m238m-sales-breakdown-card m238m-tappable-card"><span>VAS</span><strong>{money.format(daily.total.vas)}</strong><small>{pct(vasAch)} • Tap detail</small></Card></button>
    </div>

    </>}
    <CategoryTargets accessories={daily.total.accessories} vas={daily.total.vas} accTarget={daily.total.accTarget} vasTarget={daily.total.vasTarget}/>
    <TargetRecoveryPanel plan={daily.targetRecovery}/>
    {daily.targetRecoveryWarning?<Card className="m238m-warning-card">{daily.targetRecoveryWarning}</Card>:null}

    <div className="m238m-sales-ops-grid">
      <button className="m238m-metric-button" onClick={()=>void openMetricDetail("upt")}><Card className="m238m-metric m238m-drill-card"><span>UPT</span><strong>{daily.total.upt.toFixed(1)}</strong><small>Tap detail per staff</small></Card></button>
      <button className="m238m-metric-button" onClick={()=>void openMetricDetail("invoice")}><Card className="m238m-metric m238m-drill-card"><span>Invoice</span><strong>{num.format(daily.total.invoices)}</strong><small>Tap nomor invoice</small></Card></button>
      <button className="m238m-metric-button" onClick={()=>void openMetricDetail("qty")}><Card className="m238m-metric m238m-drill-card"><span>Qty</span><strong>{num.format(daily.total.qty)}</strong><small>Tap detail per staff</small></Card></button>
      <button className="m238m-share-sales" onClick={onShare}><Share2 size={18}/><span>Share Daily</span><small>Staff · LOB · VAS</small></button>
    </div>

    <div className="m238m-section-head"><h2>Staff Hari Ini</h2><span>{daily.staff.length} staff</span></div>
    <div className="m238m-list">{daily.staff.map(s=><StaffRow key={s.id} staff={s} onClick={()=>onStaff(s)} shortName fullMoney/>)}</div>

    <Sheet open={!!metricPick} onClose={()=>{if(invoiceDetail){setInvoiceDetail(null)}else{setMetricPick(null);setMetricDetail(null)}}} title={invoiceDetail?"Detail Invoice":metricPick==="upt"?"UPT • Hari Ini":metricPick==="invoice"?"Invoice • Hari Ini":"Qty • Hari Ini"}>
      {invoiceDetail?<div className="m238m-stack"><button className="m238m-sheet-back" onClick={()=>setInvoiceDetail(null)}>← Kembali ke Invoice</button><Card className="m238m-detail-sales"><span>{invoiceDetail.invoice}</span><strong>{money.format(Number(invoiceDetail.value||0))}</strong><small>{invoiceDetail.name} • {num.format(Number(invoiceDetail.qty||0))} qty • UPT {Number(invoiceDetail.upt??invoiceDetail.qty??0).toFixed(1)}</small></Card><div className="m238m-section-head"><h2>Item dalam Invoice</h2><span>{num.format(Number(invoiceDetail.qty||0))} qty</span></div>{Array.isArray(invoiceDetail.items)&&invoiceDetail.items.length?<div className="m238m-list">{invoiceDetail.items.map((it:any,i:number)=><Card key={`${it.article||it.product}-${i}`} className="m238m-product-detail-row"><div><strong>{it.product||it.description||"Produk"}</strong><span>{it.article?`SAP ${it.article}`:"SAP tidak tersedia"}</span><small>{num.format(Number(it.qty||0))} × {money.format(Number(it.qty||0)?Number(it.value||0)/Number(it.qty||1):0)}</small></div><b>{money.format(Number(it.value||0))}</b></Card>)}</div>:<Card className="m238m-empty">Detail produk belum tersedia dari sumber data.</Card>}<Card className="m238m-detail-sales"><span>TOTAL</span><strong>{money.format(Number(invoiceDetail.value||0))}</strong><small>{num.format(Number(invoiceDetail.qty||0))} item • UPT {Number(invoiceDetail.upt??invoiceDetail.qty??0).toFixed(1)}</small></Card></div>:metricBusy?<Skeleton/>:metricPick==="upt"?<div className="m238m-stack"><Card className="m238m-detail-sales"><span>UPT Store</span><strong>{daily.total.upt.toFixed(1)}</strong><small>{num.format(daily.total.qty)} unit / {num.format(daily.total.invoices)} transaksi</small></Card><div className="m238m-list">{(Array.isArray(metricDetail?.staff)?metricDetail.staff:daily.staff).map((st:Staff)=><Card key={st.id} className="m238m-product-detail-row"><div><strong>{st.name}</strong><span>{num.format(Number(st.qty||0))} unit • {num.format(Number(st.invoices||0))} invoice</span></div><b>{Number(st.upt||0).toFixed(1)}</b></Card>)}</div></div>:metricPick==="qty"?<div className="m238m-stack"><Card className="m238m-detail-sales"><span>Total Qty</span><strong>{num.format(daily.total.qty)}</strong><small>Total unit hari ini</small></Card><div className="m238m-list">{(Array.isArray(metricDetail?.staff)?metricDetail.staff:daily.staff).map((st:Staff)=><Card key={st.id} className="m238m-product-detail-row"><div><strong>{st.name}</strong><span>{num.format(Number(st.invoices||0))} invoice • UPT {Number(st.upt||0).toFixed(1)}</span></div><b>{num.format(Number(st.qty||0))} unit</b></Card>)}</div></div>:<div className="m238m-stack"><Card className="m238m-detail-sales"><span>Invoice Hari Ini</span><strong>{num.format(daily.total.invoices)}</strong><small>{num.format(daily.total.qty)} qty • UPT {daily.total.upt.toFixed(1)}</small></Card>{Array.isArray(metricDetail?.detail?.invoiceRows)&&metricDetail.detail.invoiceRows.length?<div className="m238m-list">{metricDetail.detail.invoiceRows.map((r:any,i:number)=><button type="button" key={`${r.invoice}-${r.staffId}-${i}`} className="m238m-click-card m238m-invoice-card-button" onClick={e=>{e.preventDefault();e.stopPropagation();setInvoiceDetail(r)}}><Card className="m238m-product-detail-row m238m-tappable-card"><div><strong>{r.invoice}</strong><span>{r.name} • {num.format(Number(r.qty||0))} qty • UPT {Number(r.upt??r.qty??0).toFixed(1)}</span></div><div><b>{money.format(Number(r.value||0))}</b><ChevronRight size={16}/></div></Card></button>)}</div>:<Card className="m238m-empty">Nomor invoice belum tersedia dari source hari ini.</Card>}</div>}
    </Sheet>

    <div className="m238m-sales-drill-actions">
      <button onClick={()=>setShowTodayDetail(true)}><Activity size={17}/><span>Lihat LOB & VAS</span><ChevronRight size={16}/></button>
      <button onClick={()=>setMode("summary")}><CalendarDays size={17}/><span>Lihat Summary Periode</span><ChevronRight size={16}/></button>
    </div>
  </>:loadError?null:<Skeleton/>):mode==="summary"?(summary?<>
    <Card className="m238m-hero compact m238m-sales-hero"><span>Sales Summary • {periodMode==="month"?monthLabel(period):selectedWeek}</span><strong>{money.format(summary.summary.totalSales)}</strong><p>{pct(summary.summary.achievementPct)} dari Target • {summary.summary.growthPct==null?"No comparison":`${summary.summary.growthPct>=0?"+":""}${pct(summary.summary.growthPct)} vs periode sebelumnya`}</p><Progress value={summary.summary.achievementPct}/></Card>
    <div className="m238m-grid"><Metric label="Target" value={money.format(summary.summary.target)}/><Metric label="Traffic" value={summaryTrafficText(summary.summary)} sub={summaryTrafficCoverage(summary.summary)}/><Metric label="Transaction" value={num.format(summary.summary.transaction)}/><Metric label={summary.summary.cvrProvisional?"CVR sementara":"CVR"} value={summaryCvrText(summary.summary)} sub={summaryCvrCoverage(summary.summary)}/><Metric label="ATV" value={money.format(summary.summary.atv)}/><Metric label="UPT" value={summary.summary.upt.toFixed(1)}/><Metric label="Qty" value={num.format(summary.summary.qty)}/><Metric label="Invoice" value={num.format(summary.summary.invoice)}/></div>
    <div className="m238m-section-head"><h2>Breakdown</h2></div>
    <div className="m238m-grid"><Metric label="Device" value={money.format(summary.breakdown.device)}/><Metric label="ACC" value={money.format(summary.breakdown.accessories)}/><Metric label="VAS" value={money.format(summary.breakdown.vas)}/></div>
    {summary.sfTrafficWarning?<p role="status" className="m238m-empty">{summary.sfTrafficWarning}</p>:null}
     <div className="m238m-section-head"><h2>Per Hari</h2><span>Urut dari tanggal 1</span></div>
    <div className="m238m-list">{dailyRows.map(r=><button key={r.date} className="m238m-day-row" onClick={()=>onDay(r)}><div className="m238m-day-main"><strong>{salesDateLabel(r.date)}</strong><b>{money.format(r.totalSales)}</b><small>Achievement {pct(r.achievementPct)} • {r.cvrProvisional?"CVR sementara":"CVR"} {summaryCvrText(r)} • UPT {r.upt.toFixed(1)}</small></div><ChevronRight size={17}/></button>)}</div>
  </>:loadError?null:<Skeleton/>):mode==="champion"?<LobChampion/>:(summary?<FocusProductView summary={summary} period={period} periodMode={periodMode} selectedWeek={selectedWeek} activeRange={activeRange}/>:loadError?null:<Skeleton/>)}

  <Sheet open={showTodayDetail} onClose={()=>setShowTodayDetail(false)} title="Detail Sales Today">
   {daily?<div className="m238m-stack">
    <Card className="m238m-hero compact m238m-sales-hero"><span>Sales Today</span><strong>{money.format(daily.total.amount)}</strong><p>Target {money.format(daily.total.target)} • {pct(ach)}</p><Progress value={ach}/></Card>

    <div className="m238m-section-head"><h2>Sales Breakdown</h2><span>Hari ini</span></div>
    <div className="m238m-grid">
      <button className="m238m-metric-button" onClick={()=>setCategoryPick("device")}><Card className="m238m-metric m238m-drill-card"><span>Device</span><strong>{money.format(device)}</strong><small>Tap detail</small><ChevronRight size={15}/></Card></button>
      <button className="m238m-metric-button" onClick={()=>setCategoryPick("accessories")}><Card className="m238m-metric m238m-drill-card"><span>ACC</span><strong>{money.format(daily.total.accessories)}</strong><small>Tap detail</small><ChevronRight size={15}/></Card></button>
      <button className="m238m-metric-button" onClick={()=>setCategoryPick("vas")}><Card className="m238m-metric m238m-drill-card"><span>VAS</span><strong>{money.format(daily.total.vas)}</strong><small>Tap detail</small><ChevronRight size={15}/></Card></button>
      <Metric label="Invoice" value={num.format(daily.total.invoices)}/>
      <Metric label="Qty" value={num.format(daily.total.qty)}/>
      <Metric label="UPT" value={daily.total.upt.toFixed(1)}/>
    </div>

    <div className="m238m-section-head"><h2>LOB</h2><span>Tap untuk detail model</span></div>
    <div className="m238m-grid">{lobMeta.map(([label,key,value])=><button key={label} className="m238m-metric-button" onClick={()=>void openDailyLob(label,key)}><Card className="m238m-metric m238m-drill-card"><span>{label}</span><strong>{num.format(Number(value))}</strong><small>Total unit</small><ChevronRight size={15}/></Card></button>)}</div>

    <div className="m238m-section-head"><h2>VAS</h2><span>Tap untuk detail penjualan</span></div>
    <div className="m238m-list">{vasMeta.map(([label,key,value,qty])=><button key={label} className="m238m-click-card" onClick={()=>void openDailyVas(label,key)}><Card className="m238m-vas-row"><div><strong>{label}</strong><span>{num.format(Number(qty))} qty</span></div><div className="m238m-row-chevron"><b>{money.format(Number(value))}</b><ChevronRight size={16}/></div></Card></button>)}</div>

    <div className="m238m-section-head"><h2>Staff Sales</h2><span>{daily.staff.length} staff</span></div>
    <div className="m238m-list">{daily.staff.filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount).map((staff,i)=><Card key={staff.id} className="m238m-staff-breakdown-row"><span>#{i+1}</span><strong>{shortStaffName(staff.name)}</strong><b>{money.format(staff.amount)}</b></Card>)}</div>
   </div>:null}
  </Sheet>

  <DailyCategorySheet date={daily?.date||today()} kind={categoryPick} open={!!categoryPick} onClose={()=>setCategoryPick(null)}/>

  <Sheet open={!!dailyLobPick} onClose={()=>{setDailyLobPick(null);setDailyDrillStaff(null)}} title={dailyLobPick?`${dailyLobPick.label} • Hari Ini`:"Detail LOB"}>
   {dailyLobPick?<div className="m238m-stack">
    <Card className="m238m-detail-sales"><span>{dailyLobPick.label}</span><strong>{num.format(Number(dailyLob[dailyLobPick.key]||0))} unit</strong><small>Penjualan hari ini</small></Card>
    <div className="m238m-section-head"><h2>Model Terjual</h2><span>{dailyGroupProducts.length} model</span></div>
    {dailyProductBusy?<Skeleton/>:dailyGroupProducts.length?<div className="m238m-list">{dailyGroupProducts.map(p=><Card key={p.name} className="m238m-product-detail-row"><div><strong>{p.name}</strong><span>Penjualan hari ini</span></div><b>{num.format(Number(p.qty||0))} unit</b></Card>)}</div>:<Card className="m238m-empty">Belum ada breakdown model pada source detail hari ini.</Card>}
    <div className="m238m-section-head"><h2>Staff yang Menjual</h2><span>{lobStaff.length} staff</span></div>
    {lobStaff.length?<div className="m238m-list">{lobStaff.map((st,i)=><button key={st.id} className="m238m-click-card" onClick={()=>setDailyDrillStaff(st)}><Card className="m238m-product-detail-row"><div><strong>#{i+1} {shortStaffName(st.name)}</strong><span>Tap untuk detail staff</span></div><div><b>{num.format(Number(st.lob?.[dailyLobKey!]||0))} unit</b><ChevronRight size={15}/></div></Card></button>)}</div>:<Card className="m238m-empty">Belum ada staff yang menjual {dailyLobPick.label} hari ini.</Card>}
   </div>:null}
  </Sheet>

  <Sheet open={!!dailyVasPick} onClose={()=>{setDailyVasPick(null);setDailyDrillStaff(null)}} title={dailyVasPick?`${dailyVasPick.label} • Hari Ini`:"Detail VAS"}>
   {dailyVasPick?<div className="m238m-stack">
    {(()=>{const row=vasMeta.find(([,key])=>key===dailyVasPick.key);return <Card className="m238m-detail-sales"><span>{dailyVasPick.label}</span><strong>{money.format(Number(row?.[2]||0))}</strong><small>{num.format(Number(row?.[3]||0))} qty • Penjualan hari ini</small></Card>})()}
    <div className="m238m-section-head"><h2>Staff yang Menjual</h2><span>{vasStaff.length} staff</span></div>
    {vasStaff.length?<div className="m238m-list">{vasStaff.map((st,i)=>{const x=st.vasDetail?.[dailyVasKey!];return <button key={st.id} className="m238m-click-card" onClick={()=>setDailyDrillStaff(st)}><Card className="m238m-product-detail-row"><div><strong>#{i+1} {shortStaffName(st.name)}</strong><span>{num.format(Number(x?.qty||0))} qty • Tap untuk detail</span></div><div><b>{money.format(Number(x?.value||0))}</b><ChevronRight size={15}/></div></Card></button>})}</div>:<Card className="m238m-empty">Belum ada penjualan {dailyVasPick.label} hari ini.</Card>}
   </div>:null}
  </Sheet>

  <Sheet open={!!dailyDrillStaff} onClose={()=>setDailyDrillStaff(null)} title={dailyDrillStaff?`${shortStaffName(dailyDrillStaff.name)} • Detail Penjualan`:"Detail Staff"}>
   {dailyDrillStaff&&dailyLobPick?<div className="m238m-stack">
    <Card className="m238m-detail-sales"><span>{dailyLobPick.label}</span><strong>{num.format(Number(dailyDrillStaff.lob?.[dailyLobKey!]||0))} unit</strong><small>{daily?.date||today()}</small></Card>
    <div className="m238m-section-head"><h2>Unit / Model Terjual</h2><span>{selectedProducts.length} type</span></div>
    {dailyProductBusy?<Skeleton/>:selectedProducts.length?<div className="m238m-list">{selectedProducts.map(p=><Card key={p.name} className="m238m-product-detail-row"><div><strong>{p.name}</strong><span>Penjualan hari ini</span></div><b>{num.format(p.qty)} unit</b></Card>)}</div>:<Card className="m238m-empty">{dailyLobPick.key==="airpods"?"Breakdown model AirPods belum tersedia dari source detail harian; total unit staff tetap ditampilkan di atas.":"Tidak ada breakdown model yang cocok pada source detail harian."}</Card>}
   </div>:dailyDrillStaff&&dailyVasPick?<div className="m238m-stack">
    <Card className="m238m-detail-sales"><span>{dailyVasPick.label} • {shortStaffName(dailyDrillStaff.name)}</span><strong>{money.format(Number(dailyDrillStaff.vasDetail?.[dailyVasKey!]?.value||0))}</strong><small>{num.format(Number(dailyDrillStaff.vasDetail?.[dailyVasKey!]?.qty||0))} qty • Hari ini</small></Card>
    <div className="m238m-section-head"><h2>Detail {dailyVasPick.label}</h2><span>{selectedVasProducts.length} item</span></div>
    {dailyVasBusy?<Skeleton/>:selectedVasProducts.length?<div className="m238m-list">{selectedVasProducts.map((p,i)=><Card key={p.article+"-"+i} className="m238m-product-detail-row"><div><strong>{p.label}</strong><span>{p.description||p.article}{p.qty>1?` • ${num.format(p.qty)} qty`:""}</span></div><b>{money.format(Number(p.value||0))}</b></Card>)}</div>:<Card className="m238m-empty">Belum ada detail produk {dailyVasPick.label} pada source harian.</Card>}
   </div>:null}
  </Sheet>
 </div>
}
function FocusProductView({summary,period,periodMode,selectedWeek,activeRange}:{summary:DailySummary;period:string;periodMode:DashboardPeriodMode;selectedWeek:string;activeRange:{from:string;to:string}|null}){
 const[tab,setTab]=useState<FocusMode>("lob"),[focus,setFocus]=useState<any>(null),[thirdData,setThirdData]=useState<any>(null),[staffPerf,setStaffPerf]=useState<Staff[]>([]);
 const[lobTargets,setLobTargets]=useState<Record<string,number>>({}),[lobActive,setLobActive]=useState<Record<string,number>>({}),[vasTargets,setVasTargets]=useState<Record<string,number>>({}),[thirdTargets,setThirdTargets]=useState<Record<string,number>>({});
 const[shares,setShares]=useState<Array<{id:string;name:string;share:number}>>([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[notice,setNotice]=useState("");
 const[qoalaReport,setQoalaReport]=useState<QoalaStaffReport|null>(null);
 const[selectedLob,setSelectedLob]=useState<string|null>(null),[selectedProduct,setSelectedProduct]=useState<string|null>(null),[selectedVas,setSelectedVas]=useState<string|null>(null),[selectedThird,setSelectedThird]=useState<string|null>(null),[editFocus,setEditFocus]=useState(false),[editVas,setEditVas]=useState(false),[editThird,setEditThird]=useState(false);
 const lob=summary.breakdown.lob||{iphone:0,macbook:0,ipad:0,appleWatch:0,airpods:0};
 const vas=(summary.dailyRows||[]).reduce((a,r)=>({qoalaQty:a.qoalaQty+(r.vas?.qoalaQty||0),qoalaValue:a.qoalaValue+(r.vas?.qoalaValue||0),telkomselQty:a.telkomselQty+(r.vas?.telkomselQty||0),telkomselValue:a.telkomselValue+(r.vas?.telkomselValue||0),xlQty:a.xlQty+(r.vas?.xlQty||0),xlValue:a.xlValue+(r.vas?.xlValue||0),indosatQty:a.indosatQty+(r.vas?.indosatQty||0),indosatValue:a.indosatValue+(r.vas?.indosatValue||0)}),{qoalaQty:0,qoalaValue:0,telkomselQty:0,telkomselValue:0,xlQty:0,xlValue:0,indosatQty:0,indosatValue:0});
 const vasTotal=vas.qoalaValue+vas.telkomselValue+vas.xlValue+vas.indosatValue,vasQty=vas.qoalaQty+vas.telkomselQty+vas.xlQty+vas.indosatQty;
 const lobRows=[["iPhone","iPhone",lob.iphone],["MacBook","MacBook",lob.macbook],["iPad","iPad",lob.ipad],["Apple Watch","Apple Watch",lob.appleWatch],["AirPods","AirPods",lob.airpods]] as const;
 const vasRows=[["Qoala","qoala",vas.qoalaValue,vas.qoalaQty],["Telkomsel","telkomsel",vas.telkomselValue,vas.telkomselQty],["XL","xl",vas.xlValue,vas.xlQty],["Indosat","indosat",vas.indosatValue,vas.indosatQty]] as const;

 const targetScope=periodMode==="week"?"weekly":periodMode==="month"?"monthly":"range",targetPeriod=periodMode==="week"?(activeRange?.from||""):periodMode==="month"?period:activeRange?`${activeRange.from}:${activeRange.to}`:"";
 const qoalaRange=periodMode!=="month"?activeRange:{from:`${period}-01`,to:period===periodNow()?today():new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0)).toISOString().slice(0,10)};
 const focusUrl=periodMode!=="month"&&activeRange?`/api/lob-target-focus?mode=range&from=${activeRange.from}&to=${activeRange.to}`:`/api/lob-target-focus?mode=month&month=${period}`;
 const thirdUrl=periodMode!=="month"&&activeRange?`/api/product-focus-3pp?mode=range&from=${activeRange.from}&to=${activeRange.to}`:periodMode==="week"&&selectedWeek?`/api/product-focus-3pp?mode=week&week=${encodeURIComponent(selectedWeek)}`:`/api/product-focus-3pp?mode=month&month=${period}`;
 const staffUrl=periodMode!=="month"&&activeRange?`/api/staff-performance-month?period=${activeRange.from.slice(0,7)}&from=${activeRange.from}&to=${activeRange.to}`:`/api/staff-performance-month?period=${period}`;
 const focusLoadId=useRef(0);
 const [loadedThirdKey,setLoadedThirdKey]=useState("");
 const load=useCallback(async(force=false)=>{
  const request=++focusLoadId.current;
  setLoading(true);
  try{
   if(tab==="lob"){
    const [fp,lt,la]=await Promise.all([
      cachedJson<any>(focusUrl,180000,force),
      cachedJson<any>(`/api/manual-target?scope=${targetScope}&period=${encodeURIComponent(targetPeriod)}&group=lob-focus`,180000,force),
      cachedJson<any>(`/api/manual-target?scope=${targetScope}&period=${encodeURIComponent(targetPeriod)}&group=lob-focus-active`,180000,force)
    ]);
    if(request!==focusLoadId.current)return;
    setFocus(fp);
    setLobTargets(Object.fromEntries(Object.entries(lt.targets||{}).map(([k,v]:any)=>[k,Number(v.target||0)])));
    setLobActive(Object.fromEntries(Object.entries(la.targets||{}).map(([k,v]:any)=>[k,Number(v.target||0)])));
    setShares((lt.staff||[]).map((x:any)=>({id:String(x.id),name:String(x.name),share:Number(x.share||0)})));
   }else if(tab==="vas"){
    const [fp,vt,sp]=await Promise.all([
      cachedJson<any>(focusUrl,180000,force),
      cachedJson<any>(`/api/manual-target?scope=${targetScope}&period=${encodeURIComponent(targetPeriod)}&group=vas-focus`,180000,force),
      cachedJson<{staff:Staff[]}>(staffUrl,180000,force)
    ]);
    if(request!==focusLoadId.current)return;
    setFocus(fp);setStaffPerf(sp.staff||[]);
    setVasTargets(Object.fromEntries(Object.entries(vt.targets||{}).map(([k,v]:any)=>[k,Number(v.target||0)])));
    setShares((vt.staff||[]).map((x:any)=>({id:String(x.id),name:String(x.name),share:Number(x.share||0)})));
   }else{
    const [third,tt,vt]=await Promise.all([
      cachedJson<any>(force?`${thirdUrl}&refresh=1`:thirdUrl,30000,force),
      cachedJson<any>(`/api/manual-target?scope=${targetScope}&period=${encodeURIComponent(targetPeriod)}&group=product-focus-value`,180000,force),
      cachedJson<any>(`/api/manual-target?scope=${targetScope}&period=${encodeURIComponent(targetPeriod)}&group=vas-focus`,180000,force)
    ]);
    if(request!==focusLoadId.current)return;
    setThirdData(third);setLoadedThirdKey(thirdUrl);
    setThirdTargets(thirdPartyTargets(tt.targets));
    setShares((vt.staff||[]).map((x:any)=>({id:String(x.id),name:String(x.name),share:Number(x.share||0)})));
   }
  }catch{if(request===focusLoadId.current&&tab==="third"){setLoadedThirdKey("");setThirdData(null);setNotice("Data Third Party belum bisa dimuat. Coba refresh.")}}finally{if(request===focusLoadId.current)setLoading(false)}
 },[tab,period,periodMode,selectedWeek,activeRange,focusUrl,thirdUrl,staffUrl,targetScope,targetPeriod]);
 useEffect(()=>{void load();return()=>{focusLoadId.current++}},[load]);
 useEffect(()=>{
  if(tab!=="third")return;
  const onActivity=(e:Event)=>{if(isCopasActivity(e))void load(true)};
  const onRefresh=()=>void load(true);
  window.addEventListener("m238:data-activity",onActivity);window.addEventListener("m238:third-party-refresh",onRefresh);
  return()=>{window.removeEventListener("m238:data-activity",onActivity);window.removeEventListener("m238:third-party-refresh",onRefresh)};
 },[tab,load]);
 useEffect(()=>{setThirdData(null);setSelectedThird(null)},[period,periodMode,selectedWeek,activeRange]);

 const products=(focus?.lob?.products||[]) as Array<{name:string;qty:number;value:number}>;
 const productMap=new Map(products.map(x=>[x.name,x]));
 const staffFocus=(focus?.lob?.staff||[]) as Array<{id:string;name:string;products:Record<string,{qty:number;value:number}>}>;
 const catalog=(Object.values(focus?.productCatalog||{}).flat() as string[]);
 const activeProducts=catalog.filter(name=>Number(lobActive[name]||0)>0);
 const focusFallback=(focus?.productFocus||[]) as string[];
 const selectedProducts=activeProducts.length?activeProducts:focusFallback;

 const saveLob=async()=>{
  setSaving(true);setNotice("");
  try{
   const [a,b]=await Promise.all([
    fetch("/api/manual-target",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({scope:targetScope,period:targetPeriod,group:"lob-focus",targets:lobTargets})}),
    fetch("/api/manual-target",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({scope:targetScope,period:targetPeriod,group:"lob-focus-active",targets:lobActive})})
   ]);
   const ja=await a.json(),jb=await b.json();if(!a.ok)throw new Error(ja.error||"Gagal menyimpan target LOB");if(!b.ok)throw new Error(jb.error||"Gagal menyimpan fokus unit");
   setNotice("Target & unit fokus tersimpan.");setEditFocus(false);await load(true);
  }catch(e){setNotice(e instanceof Error?e.message:"Gagal menyimpan")}finally{setSaving(false)}
 };
 const saveVas=async()=>{
  setSaving(true);setNotice("");
  try{const r=await fetch("/api/manual-target",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({scope:targetScope,period:targetPeriod,group:"vas-focus",targets:vasTargets})}),j=await r.json();if(!r.ok)throw new Error(j.error||"Gagal menyimpan target VAS");setNotice(j.message||"Target VAS tersimpan.");setEditVas(false);await load(true)}
  catch(e){setNotice(e instanceof Error?e.message:"Gagal menyimpan")}finally{setSaving(false)}
 };
 const saveThird=async()=>{
  setSaving(true);setNotice("");
  try{const r=await fetch("/api/manual-target",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({scope:targetScope,period:targetPeriod,group:"product-focus-value",targets:Object.fromEntries(thirdKeys.map(name=>[name,thirdTargets[name]||0]))})}),j=await r.json();if(!r.ok)throw new Error(j.error||"Gagal menyimpan target Third Party");setNotice(j.message||"Target Third Party tersimpan.");setEditThird(false);await load(true)}
  catch(e){setNotice(e instanceof Error?e.message:"Gagal menyimpan")}finally{setSaving(false)}
 };

 const lobProductsFor=(group:string)=>{
  if(group==="AirPods")return products.filter(x=>x.name.toLowerCase().includes("airpods"));
  return products.filter(x=>x.name.startsWith(group));
 };
 const selectedProductStaff=selectedProduct?staffFocus.map(s=>({id:s.id,name:s.name,qty:Number(s.products?.[selectedProduct]?.qty||0)})).filter(x=>x.qty>0).sort((a,b)=>b.qty-a.qty):[];
 const selectedVasRow=vasRows.find(x=>x[0]===selectedVas);
 const selectedVasKey=selectedVasRow?.[1] as "qoala"|"telkomsel"|"xl"|"indosat"|undefined;
 const vasTarget=selectedVas?Number(vasTargets[selectedVas]||0):0;
 const matchingQoalaReport=qoalaReport&&qoalaReport.from===qoalaRange?.from&&qoalaReport.to===qoalaRange?.to?qoalaReport:null;
 const qoalaAllocation=selectedVasKey==="qoala"?qoalaTargetBreakdown(vasTarget,shares,matchingQoalaReport):null;
 const selectedVasStaff=selectedVasKey?shares.map(sh=>{
   const perf=staffPerf.find(s=>s.id===sh.id),actual=Number(perf?.vasDetail?.[selectedVasKey]?.value||0),qty=Number(perf?.vasDetail?.[selectedVasKey]?.qty||0),target=vasTarget*sh.share,ar=target?actual/target*100:0;
   return{id:sh.id,name:sh.name,share:sh.share,actual,qty,target,ar};
 }).sort((a,b)=>b.actual-a.actual):[];
 const thirdSuppliers=(thirdData?.thirdParty?.suppliers||[]) as Array<{supplier:string;qty:number;value:number;brands:Array<{code:string;name:string;qty:number;value:number;details:Array<{name:string;article:string;qty:number;value:number}>}>;staff:Array<{name:string;qty:number;value:number}>}>;
 const thirdRows=thirdSuppliers;
 const photoPeriod=tab==="third"&&!loading&&loadedThirdKey===thirdUrl?thirdPartyPhotoPeriod({mode:periodMode,period,week:selectedWeek,range:activeRange},thirdData):null;
 const photoTotal={qty:Number(thirdData?.thirdParty?.total?.qty||0),value:Number(thirdData?.thirdParty?.total?.value||0)};
 const thirdKeys=thirdRows.map(row=>row.supplier);
 const selectedThirdData=selectedThird?thirdRows.find(x=>x.supplier.toLowerCase()===selectedThird.toLowerCase()):undefined;
 const thirdShareTotal=shares.reduce((a,x)=>a+Math.max(0,x.share),0);
 const selectedThirdTarget=selectedThird?Number(thirdTargets[selectedThird]||0):0;
 const selectedThirdStaff=selectedThirdData?(()=>{
   const sales=new Map((selectedThirdData.staff||[]).map(x=>[x.name.trim().toLowerCase(),x]));
   const names=new Map<string,string>();
   for(const x of selectedThirdData.staff||[])names.set(x.name.trim().toLowerCase(),x.name);
   for(const x of shares)names.set(x.name.trim().toLowerCase(),x.name);
   return [...names.entries()].map(([key,name])=>{
    const sale=sales.get(key),share=shares.find(x=>x.name.trim().toLowerCase()===key)?.share||0,target=thirdShareTotal?selectedThirdTarget*share/thirdShareTotal:0,actual=Number(sale?.value||0),qty=Number(sale?.qty||0),ar=target?actual/target*100:0;
    return{name,share,actual,qty,target,ar};
   }).sort((a,b)=>b.actual-a.actual||b.qty-a.qty);
  })():[];
 const selectedThirdProducts=selectedThirdData?(selectedThirdData.brands||[]).flatMap(b=>(b.details||[]).map(d=>({...d,brandCode:b.code,brandName:b.name}))).sort((a,b)=>b.qty-a.qty||b.value-a.value):[];

 return <div className="m238m-stack">
  <div className="m238m-focus-tabs m238m-focus-tabs-three">
   {[["lob","LOB"],["vas","VAS"],["third","Third Party"]].map(([k,l])=><button key={k} className={tab===k?"active":""} onClick={()=>setTab(k as FocusMode)}>{l}</button>)}
  </div>

  {tab==="lob"?<>
    <div className="m238m-section-head"><h2>Unit Fokus</h2><button className="m238m-text-action" onClick={()=>setEditFocus(!editFocus)}>{editFocus?"Tutup":"Atur Fokus & Target"}</button></div>
    {selectedProducts.length?<div className="m238m-focus-unit-grid">{selectedProducts.map(name=>{const actual=Number(productMap.get(name)?.qty||0),target=Number(lobTargets[name]||0);return <button key={name} onClick={()=>setSelectedProduct(name)} className="m238m-focus-unit-card"><span>{name}</span><strong>{num.format(actual)} unit</strong><small>{target?`Target ${num.format(target)} • AR ${pct(actual/target*100)}`:"Target belum diisi"}</small><ChevronRight size={14}/></button>})}</div>:<Card className="m238m-empty">Belum ada unit fokus yang dipilih.</Card>}
    {editFocus?<Card className="m238m-focus-editor"><strong>Pilih Unit Fokus & Target</strong><p>Centang unit yang ingin tampil di atas LOB, lalu isi target unitnya.</p><div className="m238m-focus-edit-list">{catalog.map(name=><div key={name}><label><input type="checkbox" checked={Number(lobActive[name]||0)>0} onChange={e=>setLobActive(v=>({...v,[name]:e.target.checked?1:0}))}/><span>{name}</span></label><input type="number" inputMode="numeric" min={0} value={lobTargets[name]||0} onChange={e=>setLobTargets(v=>({...v,[name]:Number(e.target.value)}))} placeholder="Target"/></div>)}</div><button className="m238m-primary" disabled={saving} onClick={()=>void saveLob()}>{saving?"Menyimpan…":"Simpan Fokus & Target"}</button></Card>:null}
    {notice?<small className="m238m-notice">{notice}</small>:null}
    <div className="m238m-section-head"><h2>LOB Performance</h2><span>Tap untuk detail</span></div>
    <div className="m238m-list">{lobRows.map(([label,key,value])=><button key={label} className="m238m-click-card" onClick={()=>setSelectedLob(key)}><Card className="m238m-lob-row"><div><strong>{label}</strong><span>Lihat detail penjualan</span></div><div className="m238m-row-chevron"><b>{num.format(value)} unit</b><ChevronRight size={16}/></div></Card></button>)}</div>
  </>:null}

  {tab==="vas"?<>
    <div className="m238m-section-head"><h2>VAS</h2><button className="m238m-text-action" onClick={()=>setEditVas(!editVas)}>{editVas?"Tutup":"Atur Target"}</button></div>
    <Card className="m238m-vas-total"><span>Total VAS • {num.format(vasQty)} qty</span><strong>{money.format(vasTotal)}</strong></Card>
    {editVas?<Card className="m238m-vas-target-editor"><strong>Target Manual VAS • {periodMode!=="month"?selectedWeek:monthLabel(period)}</strong><p>Target otomatis dibagi ke staff mengikuti %T existing. Setelah disimpan editor akan tertutup.</p>{vasRows.map(([label])=><label key={label}><span>{label}</span><input type="number" inputMode="numeric" min={0} value={vasTargets[label]||0} onChange={e=>setVasTargets(v=>({...v,[label]:Number(e.target.value)}))}/></label>)}<button className="m238m-primary" disabled={saving} onClick={()=>void saveVas()}>{saving?"Menyimpan…":"Simpan Target VAS"}</button></Card>:null}
    {notice?<small className="m238m-notice">{notice}</small>:null}
    <div className="m238m-list">
     {vasRows.map(([label,key,value,qty])=>{const target=Number(vasTargets[label]||0),ar=target?Number(value)/target*100:0;return <button key={label} className="m238m-click-card" onClick={()=>{setQoalaReport(null);setSelectedVas(label)}}><Card className="m238m-vas-row"><div><strong>{label}</strong><span>{num.format(Number(qty))} qty • Target {money.format(target)}</span></div><div className="m238m-row-chevron"><div><b>{money.format(Number(value))}</b><small>{key==="qoala"?(target?`Ach ${pct(ar)}`:"Ach —"):(target?`AR ${pct(ar)}`:"AR —")}</small></div><ChevronRight size={16}/></div></Card></button>})}
    </div>
  </>:null}

  {tab==="third"?<>
    <div className="m238m-section-head"><h2>Third Party</h2><button className="m238m-text-action" onClick={()=>setEditThird(!editThird)}>{editThird?"Tutup":"Atur Target"}</button></div>
    <Card className="m238m-vas-total"><span>Total 3PP • {num.format(Number(thirdData?.thirdParty?.total?.qty||0))} qty</span><strong>{money.format(Number(thirdData?.thirdParty?.total?.value||0))}</strong></Card>
    {photoPeriod&&thirdRows.length?<ThirdPartyPhoto key={thirdUrl} data={{periodLabel:photoPeriod,mode:periodMode,total:photoTotal,rows:thirdRows.map(r=>({name:r.supplier,qty:r.qty,value:r.value})).sort((a,b)=>b.value-a.value||b.qty-a.qty)}}/>:null}
    {editThird?<Card className="m238m-vas-target-editor"><strong>Target Manual Third Party • {periodMode!=="month"?selectedWeek:monthLabel(period)}</strong><p>Target menggunakan Value dan otomatis dibagi ke staff mengikuti %T existing. Setelah disimpan editor akan tertutup.</p>{thirdKeys.map(name=><label key={name}><span>{name}</span><input type="number" inputMode="numeric" min={0} step={1000} value={thirdTargets[name]||0} onChange={e=>setThirdTargets(v=>({...v,[name]:Number(e.target.value)}))}/></label>)}<button className="m238m-primary" disabled={saving} onClick={()=>void saveThird()}>{saving?"Menyimpan…":"Simpan Target Third Party"}</button></Card>:null}
    {notice?<small className="m238m-notice">{notice}</small>:null}
    {loading?<Card>Memuat Third Party…</Card>:<div className="m238m-list">{thirdRows.map(row=>{const target=Number(thirdTargets[row.supplier]||0),ar=target?Number(row.value||0)/target*100:0,gap=Math.max(0,target-Number(row.value||0));return <button key={row.supplier} className="m238m-click-card" onClick={()=>setSelectedThird(row.supplier)}><Card className="m238m-third-sales-row"><div><strong>{row.supplier}</strong><span>{num.format(Number(row.qty||0))} qty • Target {money.format(target)}</span></div><div className="m238m-row-chevron"><div><b>{money.format(Number(row.value||0))}</b><small>{target?`AR ${pct(ar)} • Gap ${money.format(gap)}`:"Target belum diisi"}</small></div><ChevronRight size={16}/></div></Card></button>})}</div>}
  </>:null}

  <Sheet open={!!selectedLob} onClose={()=>setSelectedLob(null)} title={selectedLob?`${selectedLob} • Detail Penjualan`:"Detail LOB"}>
   {selectedLob?<div className="m238m-stack">{lobProductsFor(selectedLob).filter(x=>x.qty>0).map(p=><button key={p.name} className="m238m-click-card" onClick={()=>setSelectedProduct(p.name)}><Card className="m238m-product-detail-row"><div><strong>{p.name}</strong><span>Penjualan periode ini</span></div><div><b>{num.format(p.qty)} unit</b><ChevronRight size={15}/></div></Card></button>)}{!lobProductsFor(selectedLob).some(x=>x.qty>0)?<Card className="m238m-empty">Belum ada penjualan pada LOB ini.</Card>:null}</div>:null}
  </Sheet>

  <Sheet open={!!selectedProduct} onClose={()=>setSelectedProduct(null)} title={selectedProduct?`${selectedProduct} • Staff`:"Detail Product"}>
   {selectedProduct?<div className="m238m-stack"><Card className="m238m-detail-sales"><span>Total Penjualan</span><strong>{num.format(Number(productMap.get(selectedProduct)?.qty||0))} unit</strong><small>Target {num.format(Number(lobTargets[selectedProduct]||0))} unit</small></Card><div className="m238m-section-head"><h2>Penjualan Staff</h2><span>{selectedProductStaff.length} staff</span></div><div className="m238m-list">{selectedProductStaff.map((r,i)=><Card key={r.id} className="m238m-staff-breakdown-row"><span>#{i+1}</span><strong>{shortStaffName(r.name)}</strong><b>{num.format(r.qty)} unit</b></Card>)}</div></div>:null}
  </Sheet>

  <Sheet open={!!selectedVas} onClose={()=>{setSelectedVas(null);setQoalaReport(null)}} title={selectedVas?`${selectedVas} • Detail Staff & AR`:"Detail VAS"}>
   {selectedVasKey&&qoalaRange?<QoalaStaffShare key={`${selectedVasKey}-${qoalaRange.from}-${qoalaRange.to}`} provider={selectedVasKey} from={qoalaRange.from} to={qoalaRange.to} label={periodLabel(periodMode,period,qoalaRange,selectedWeek)} onReport={selectedVasKey==="qoala"?setQoalaReport:undefined}/>:null}
   {selectedVas&&selectedVasRow?<div className="m238m-stack"><Card className="m238m-detail-sales"><span>{selectedVas}</span><strong>{money.format(Number(selectedVasRow[2]))}</strong><small>{num.format(Number(selectedVasRow[3]))} qty • Target {money.format(vasTarget)}</small></Card><div className="m238m-section-head"><h2>Breakdown Target & Actual</h2><span>%T Staff</span></div>{qoalaAllocation?<><Card className="m238m-detail-sales"><span>Total target staff • %T {pct(qoalaAllocation.shareTotal*100)}</span><strong>{qoalaAllocation.allocated===null?"—":money.format(qoalaAllocation.allocated)}</strong><small>{loading?"Memuat pembagian target…":qoalaAllocation.valid?"Sesuai %T Config":"%T Config belum valid (harus 100% dan staff unik). Periksa setting; bobot tidak diubah."}</small></Card>{!matchingQoalaReport?<small className="m238m-notice">Actual staff menunggu report Qoala yang sesuai periode.</small>:null}<div className="m238m-list">{qoalaAllocation.rows.map((r,i)=><Card key={r.id} className="m238m-vas-staff-row"><div className="m238m-vas-staff-head"><span>#{i+1}</span><strong>{shortStaffName(r.name)}</strong><b className={r.achievement!==null&&r.achievement>=100?"positive":""}>Ach {r.achievement===null?"—":pct(r.achievement)}</b></div><div className="m238m-vas-staff-meta"><span>Actual <b>{r.actual===null?"—":money.format(r.actual)}</b> • {r.qty===null?"—":num.format(r.qty)} qty</span><span>Target <b>{r.target===null?"—":money.format(r.target)}</b> • %T {pct(r.share*100)}</span></div><Progress value={r.achievement??0}/></Card>)}</div></>:<div className="m238m-list">{selectedVasStaff.map((r,i)=><Card key={r.id} className="m238m-vas-staff-row"><div className="m238m-vas-staff-head"><span>#{i+1}</span><strong>{shortStaffName(r.name)}</strong><b className={r.target&&r.ar>=100?"positive":""}>{r.target?pct(r.ar):"AR —"}</b></div><div className="m238m-vas-staff-meta"><span>Actual <b>{money.format(r.actual)}</b> • {num.format(r.qty)} qty</span><span>Target <b>{money.format(r.target)}</b> • %T {pct(r.share*100)}</span></div><Progress value={r.ar}/></Card>)}</div>}</div>:null}
  </Sheet>
  <Sheet open={!!selectedThird} onClose={()=>setSelectedThird(null)} title={selectedThird?`${selectedThird} • Detail 3PP`:"Third Party"}>
   {selectedThird&&selectedThirdData?<div className="m238m-stack">
    <Card className="m238m-detail-sales"><span>{selectedThird} • Actual</span><strong>{money.format(Number(selectedThirdData.value||0))}</strong><small>{num.format(Number(selectedThirdData.qty||0))} qty • Target {money.format(selectedThirdTarget)} • {selectedThirdTarget?`AR ${pct(Number(selectedThirdData.value||0)/selectedThirdTarget*100)}`:"Target belum diisi"}</small></Card>
    {photoPeriod&&selectedThirdStaff.length?<ThirdPartyPhoto key={thirdUrl+":"+selectedThird} data={{periodLabel:photoPeriod,mode:periodMode,supplier:selectedThird,total:{qty:Number(selectedThirdData.qty||0),value:Number(selectedThirdData.value||0)},rows:selectedThirdStaff.map(r=>({name:r.name,qty:r.qty,value:r.actual}))}}/>:null}
    <div className="m238m-section-head"><h2>Penjualan Staff</h2><span>{selectedThirdStaff.filter(x=>x.actual>0).length} staff sales</span></div>
    <div className="m238m-list">{selectedThirdStaff.map((r,i)=><Card key={r.name} className="m238m-vas-staff-row"><div className="m238m-vas-staff-head"><span>#{i+1}</span><strong>{shortStaffName(r.name)}</strong><b className={r.target&&r.ar>=100?"positive":""}>{r.target?pct(r.ar):"AR —"}</b></div><div className="m238m-vas-staff-meta"><span>Actual <b>{money.format(r.actual)}</b> • {num.format(r.qty)} qty</span><span>Target <b>{money.format(r.target)}</b> • %T {thirdShareTotal?pct(r.share/thirdShareTotal*100):"0%"}</span></div><Progress value={r.ar}/></Card>)}</div>
    <div className="m238m-section-head"><h2>Detail Accessories Terjual</h2><span>{selectedThirdProducts.length} item</span></div>
    <div className="m238m-list">{selectedThirdProducts.length?selectedThirdProducts.map((p,i)=><Card key={`${p.article}-${p.name}-${i}`} className="m238m-third-product-row"><div><strong>{p.name}</strong><span>{p.brandCode} • {p.brandName}{p.article?` • ${p.article}`:""}</span></div><div><b>{num.format(Number(p.qty||0))} qty</b><small>{money.format(Number(p.value||0))}</small></div></Card>):<Card className="m238m-empty">Belum ada accessories terjual untuk supplier ini pada periode aktif.</Card>}</div>
   </div>:null}
  </Sheet> </div>
}
function DailyDetail({row}:{row:DailyRow}){
 const[staffRows,setStaffRows]=useState<any[]>([]),[staffBusy,setStaffBusy]=useState(true),[selectedStaff,setSelectedStaff]=useState<any|null>(null),[detail,setDetail]=useState<any|null>(null),[detailBusy,setDetailBusy]=useState(false),[categoryPick,setCategoryPick]=useState<"device"|"accessories"|"vas"|null>(null);
 useEffect(()=>{
  let alive=true;setStaffBusy(true);
  cachedJson<any>(`/api/daily-staff-detail?date=${row.date}`,30000).then(d=>{if(alive)setStaffRows(d.staff||[])}).catch(()=>alive&&setStaffRows([])).finally(()=>alive&&setStaffBusy(false));
  return()=>{alive=false};
 },[row.date]);
 const openStaff=async(st:any)=>{
  setSelectedStaff(st);setDetail(null);setDetailBusy(true);
  try{const d=await cachedJson<any>(`/api/daily-staff-detail?date=${row.date}&staffId=${encodeURIComponent(String(st.id))}`,30000);setDetail(d.detail||null)}
  catch{setDetail(null)}finally{setDetailBusy(false)}
 };
 return <div className="m238m-stack">
  <Card className="m238m-hero compact m238m-sales-hero"><span>{salesDateLabel(row.date)}</span><strong>{money.format(row.totalSales)}</strong><p>Target {money.format(row.target)} • {pct(row.achievementPct)}</p><Progress value={row.achievementPct}/></Card>
  <div className="m238m-grid"><Metric label="Traffic" value={summaryTrafficText(row)} sub={row.trafficSource==="sf-daily"?"SF Daily":row.trafficAvailable===false?"Belum tersedia":undefined}/><Metric label={row.cvrProvisional?"CVR sementara":"CVR"} value={summaryCvrText(row)} sub={row.cvrProvisional?"Invoice SPW ÷ SF Daily":undefined}/><Metric label="Transaction" value={num.format(row.transaction)}/><Metric label="Qty" value={num.format(row.qty)}/><Metric label="UPT" value={row.upt.toFixed(1)}/><Metric label="ATV" value={money.format(row.atv)}/></div>
  <div className="m238m-section-head"><h2>Sales Breakdown</h2><span>Tap untuk detail</span></div>
  <div className="m238m-grid">
   <button className="m238m-metric-button" onClick={()=>setCategoryPick("device")}><Card className="m238m-metric m238m-drill-card"><span>Device</span><strong>{money.format(row.breakdown.device)}</strong><small>Tap detail</small><ChevronRight size={15}/></Card></button>
   <button className="m238m-metric-button" onClick={()=>setCategoryPick("accessories")}><Card className="m238m-metric m238m-drill-card"><span>ACC</span><strong>{money.format(row.breakdown.accessories)}</strong><small>Tap detail</small><ChevronRight size={15}/></Card></button>
   <button className="m238m-metric-button" onClick={()=>setCategoryPick("vas")}><Card className="m238m-metric m238m-drill-card"><span>VAS</span><strong>{money.format(row.breakdown.vas)}</strong><small>Tap detail</small><ChevronRight size={15}/></Card></button>
  </div>
  <div className="m238m-section-head"><h2>LOB Qty</h2></div>
  <div className="m238m-grid"><Metric label="iPhone" value={num.format(row.lob.iphoneQty)}/><Metric label="MacBook" value={num.format(row.lob.macbookQty)}/><Metric label="iPad" value={num.format(row.lob.ipadQty)}/><Metric label="Apple Watch" value={num.format(row.lob.appleWatchQty)}/><Metric label="AirPods" value={num.format(row.lob.airpodsQty)}/></div>
  <div className="m238m-section-head"><h2>VAS Provider</h2></div>
  <div className="m238m-grid"><Metric label="Qoala" value={money.format(row.vas.qoalaValue)} sub={`${num.format(row.vas.qoalaQty)} qty`}/><Metric label="Telkomsel" value={money.format(row.vas.telkomselValue)} sub={`${num.format(row.vas.telkomselQty)} qty`}/><Metric label="XL" value={money.format(row.vas.xlValue)} sub={`${num.format(row.vas.xlQty)} qty`}/><Metric label="Indosat" value={money.format(row.vas.indosatValue)} sub={`${num.format(row.vas.indosatQty)} qty`}/></div>

  <div className="m238m-section-head"><h2>Penjualan Staff</h2><span>{staffRows.length} staff</span></div>
  {staffBusy?<Skeleton/>:staffRows.length?<div className="m238m-list">{staffRows.map((st:any)=><button key={st.id} className="m238m-click-card" onClick={()=>void openStaff(st)}><Card className="m238m-product-detail-row"><div><strong>{shortStaffName(st.name)}</strong><span>Device {money.format(Number(st.device||0))} • ACC {money.format(Number(st.accessories||0))} • VAS {money.format(Number(st.vas||0))}</span></div><div><b>{money.format(Number(st.amount||0))}</b><small>UPT {Number(st.upt||0).toFixed(1)}</small><ChevronRight size={15}/></div></Card></button>)}</div>:<Card className="m238m-empty">Belum ada penjualan staff pada tanggal ini.</Card>}

  <DailyCategorySheet date={row.date} kind={categoryPick} open={!!categoryPick} onClose={()=>setCategoryPick(null)}/>

  <Sheet open={!!selectedStaff} onClose={()=>{setSelectedStaff(null);setDetail(null)}} title={selectedStaff?`${shortStaffName(selectedStaff.name)} • Detail Harian`:"Detail Staff"}>
   {detailBusy?<Skeleton/>:detail?<div className="m238m-stack">
    <Card className="m238m-detail-sales"><span>{selectedStaff?shortStaffName(selectedStaff.name):"Sales Staff"}</span><strong>{money.format(Number(detail.amount||0))}</strong><small>Sales Staff • {salesDateLabel(row.date)}</small></Card>
    <div className="m238m-grid"><Metric label="Device" value={money.format(Number(detail.device||0))}/><Metric label="ACC" value={money.format(Number(detail.accessories||0))}/><Metric label="VAS" value={money.format(Number(detail.vas||0))}/><Metric label="Qty" value={num.format(Number(detail.qty||0))}/><Metric label="Invoice" value={num.format(Number(detail.invoices||0))}/><Metric label="UPT" value={Number(detail.upt||0).toFixed(1)}/></div>

    {(()=>{const units=(detail.products||[]).filter((p:any)=>p.kind==="device"),acc=(detail.products||[]).filter((p:any)=>p.kind==="accessories");return <>
      <div className="m238m-section-head"><h2>Unit Terjual</h2><span>{units.length} item</span></div>
      {units.length?<div className="m238m-list">{units.map((p:any,i:number)=><Card key={(p.article||p.name)+"-unit-"+i} className="m238m-product-detail-row"><div><strong>{p.name}</strong><span>{p.lob}</span></div><div><b>{num.format(Number(p.qty||0))} unit</b><small>{money.format(Number(p.value||0))}</small></div></Card>)}</div>:<Card className="m238m-empty">Tidak ada unit terjual.</Card>}

      <div className="m238m-section-head"><h2>Accessories Terjual</h2><span>{acc.length} item</span></div>
      {acc.length?<div className="m238m-list">{acc.map((p:any,i:number)=><Card key={(p.article||p.name)+"-acc-"+i} className="m238m-product-detail-row"><div><strong>{p.name}</strong><span>{p.supplier?<><b className="m238m-focus-badge">{p.supplier}</b>{p.brandName?` • ${p.brandName}`:""}{p.article?` • ${p.article}`:""}</>:<>Accessories{p.article?` • ${p.article}`:""}</>}</span></div><div><b>{num.format(Number(p.qty||0))} qty</b><small>{money.format(Number(p.value||0))}</small></div></Card>)}</div>:<Card className="m238m-empty">Tidak ada accessories terjual.</Card>}
    </>})()}

    <div className="m238m-section-head"><h2>VAS Detail</h2><span>{(detail.vasItems||[]).length} item</span></div>
    {(detail.vasItems||[]).length?<div className="m238m-list">{(detail.vasItems||[]).map((v:any,i:number)=><Card key={v.provider+"-"+v.name+"-"+i} className="m238m-product-detail-row"><div><strong>{v.name}</strong><span>{num.format(Number(v.qty||0))} qty</span></div><b>{money.format(Number(v.value||0))}</b></Card>)}</div>:<Card className="m238m-empty">Tidak ada VAS pada staff ini.</Card>}
   </div>:<Card className="m238m-empty">Detail staff belum tersedia.</Card>}
  </Sheet>
 </div>
}
function dailySalesStaffName(name:string){
 const k=name.trim().toLowerCase();
 if(k.includes("wijaya"))return "Jaya";
 if(k.includes("sekar ayu"))return "Sekar";
 if(k.includes("nadiva"))return "Diva";
 if(k.includes("marchia audrey"))return "Audrey";
 if(k.includes("asri annisa"))return "Annisa";
 if(k.includes("rifo ar"))return "Rifo";
 if(k.includes("andhea fitri"))return "Andhea";
 if(k.includes("astri ramadhany"))return "Astri";
 if(k.includes("farabi"))return "Farabi";
 if(k.includes("rusli siregar"))return "Rusli";
 if(k.includes("aprilia"))return "Aprilia";
 return name;
}
function StaffRow({staff,onClick,shortName=false}:{staff:Staff;onClick:()=>void;shortName?:boolean;fullMoney?:boolean}){
 const target=staff.targets?.amount||staff.target||0,a=target?staff.amount/target*100:staff.achievement||0,gap=target?Math.max(0,target-staff.amount):staff.gap||0;
 return <button className="m238m-staff-row" onClick={onClick}><div className="m238m-avatar">{initials(staff.name)}</div><div className="m238m-staff-main"><div><strong>{shortName?dailyStaffListName(staff.name):staff.name}</strong><b>{money.format(staff.amount)}</b></div><Progress value={a}/><small>{pct(a)} • Gap {money.format(gap)} • UPT {(staff.upt||0).toFixed(1)}</small></div><ChevronRight size={17}/></button>
}
function TeamAttachmentRate({category,value,total}:{category:"ACC"|"VAS";value:number;total:number}){
 const rate=Number.isFinite(value)&&Number.isFinite(total)&&total>0?value/total*100:null;
 const threshold=category==="ACC"?10:5;
 const label=rate===null?"—":new Intl.NumberFormat("id-ID",{minimumFractionDigits:2,maximumFractionDigits:2}).format(rate)+"%";
 return <b className={rate===null?"":rate>=threshold?"positive":"negative"} title={`AR ${category} · target ≥ ${threshold}%`} aria-label={`AR ${category}: ${label}`}>AR {label}</b>;
}
function TeamScreen({scoped,view,setView,incentiveDates,monthlyOverview,rows,allRows,filter,setFilter,onStaff,period,showMonthActual}:{scoped:boolean;view:TeamView;setView:(view:TeamView)=>void;incentiveDates:{from:string;to:string};monthlyOverview:Overview|null;rows:Staff[];allRows:Staff[];filter:string;setFilter:(v:string)=>void;onStaff:(s:Staff)=>void;period:string;showMonthActual:boolean}){
 const[targetKind,setTargetKind]=useState<TeamTargetKind>("amount"),[showActual,setShowActual]=useState(false);
 const[targetSnap,setTargetSnap]=useState<MonthlyTeamTargets|null>(null),[targetLoading,setTargetLoading]=useState(false),[targetError,setTargetError]=useState(""),[targetRetry,setTargetRetry]=useState(0);
 const targetUrl=`/api/team-monthly-targets?period=${period}`;
 useEffect(()=>{
  if(view!=="target"||scoped)return;
  let alive=true;
  const warn=()=>{if(alive)setTargetError("Target belum bisa diperbarui. Coba lagi.")};
  setTargetError("");setTargetLoading(true);
  void swrJson<MonthlyTeamTargets>(targetUrl,60000,data=>{if(alive&&data.period===period)setTargetSnap(data)},{force:targetRetry>0,scope:"team-monthly-target",retries:0,onRefreshError:warn}).catch(warn).finally(()=>{if(alive)setTargetLoading(false)});
  return()=>{alive=false};
 },[view,period,targetUrl,targetRetry,scoped]);
 const snap=targetSnap?.period===period?targetSnap:null;
 const targetLabels=[["amount","Total Sales"],["device","Device"],["accessories","ACC"],["vas","VAS"]] as const;
 const targetName=targetLabels.find(([key])=>key===targetKind)?.[1]??"Sales";
 const label=filter==="top"?"3 staff penjualan tertinggi":filter==="low"?"Staff dengan AR di bawah 100%":"Semua staff store";
 const scored=rows.map((s,i)=>{const target=s.targets?.amount||s.target||0,ar=target?s.amount/target*100:(s.achievement||0);return{...s,rank:i+1,ar,target}});
 const allScored=allRows.map(s=>{const target=s.targets?.amount||s.target||0,ar=target?s.amount/target*100:(s.achievement||0);return{...s,ar,target}});
 const achieved=allScored.filter(s=>s.ar>=100).length;
 const follow=allScored.filter(s=>s.target>0&&s.ar<100).length;
 const avgUpt=allScored.length?allScored.reduce((a,s)=>a+Number(s.upt||0),0)/allScored.length:0;
 const actualById=new Map(allRows.map(row=>[row.id,row]));
 const withActual=showActual&&showMonthActual;
 const targetRows=(snap?.staff??[]).map(member=>{
  const row=actualById.get(member.id),target=member.targets[targetKind],value=showMonthActual?row?.[targetKind]??0:null;
  return {...member,target,actual:value,achievement:target&&value!==null?value/target*100:null,gap:target!==null&&value!==null?Math.max(0,target-value):null};
 }).sort((a,b)=>(b.target??-1)-(a.target??-1)||a.name.localeCompare(b.name,"id"));
 const totalTarget=snap?.allocated[targetKind]??null,totalActual=showMonthActual?targetRows.reduce((a,s)=>a+(s.actual??0),0):null;
 const displayedMoney=(value:number|null|undefined)=>value==null?"—":money.format(value);
 const periodLabel=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(`${period}-01T00:00:00+07:00`));
 return <div className="m238m-stack m238m-enter">
  <Segmented value={view} onChange={setView} items={[{value:"achievement",label:"Pencapaian"},{value:"target",label:scoped?"Target Periode":"Target Bulanan"},{value:"incentive",label:"Incentive"}]}/>
  {view==="incentive"?<MobileTeamIncentive {...incentiveDates} period={period} monthlyOverview={monthlyOverview}/>:view==="target"&&scoped?<><Card><strong>Target periode · {incentiveDates.from} – {incentiveDates.to}</strong><p>Target sesuai alokasi tanggal yang dipilih. Nilai target yang belum tersedia ditampilkan —.</p></Card>{allScored.map(person=><Card key={person.id} className="m238m-product-detail-row"><div><strong>{person.name}</strong><span>Aktual {money.format(person.amount)}</span></div><div><b>{person.target?money.format(person.target):"—"}</b><small>{person.target?pct(person.ar):"—"}</small></div></Card>)}</>:view==="target"?<>
   <Card className="m238m-monthly-target-intro"><div><span>Target Bulanan Staff</span><strong>{periodLabel}</strong><small>Mengikuti bulan yang dipilih di bagian atas dashboard.</small></div><Target size={22}/></Card>
   {targetError?<Card className="m238m-empty"><span role="alert">{targetError}</span> <button onClick={()=>setTargetRetry(x=>x+1)}>Coba lagi</button></Card>:null}
   {snap?<div className="m238m-target-overview" aria-label="Target bulanan toko">{targetLabels.slice(1).map(([key,label])=><button key={key} type="button" className={targetKind===key?"active":""} aria-pressed={targetKind===key} onClick={()=>setTargetKind(key)}><span>{label}</span><strong>{displayedMoney(snap.store[key])}</strong></button>)}</div>:null}
   <div className="m238m-chips m238m-target-kind">{targetLabels.map(([key,label])=><button type="button" key={key} className={targetKind===key?"active":""} aria-pressed={targetKind===key} onClick={()=>setTargetKind(key)}>{label}</button>)}</div>
   {snap&&showMonthActual?<button type="button" className="m238m-target-actual-toggle" aria-expanded={withActual} onClick={()=>setShowActual(v=>!v)}>{withActual?"Sembunyikan aktual":"Lihat aktual, Ach, dan Gap"}</button>:null}
   {targetLoading&&!snap?<p role="status" className="m238m-empty">Memuat target bulanan…</p>:null}
   {snap?<div className="m238m-monthly-target-table-wrap"><table className={`m238m-monthly-target-table${withActual?"":" target-only"}`}><thead><tr><th>Staff</th><th>Target {targetName}</th>{withActual?<><th>Aktual</th><th>Ach</th><th>Gap</th></>:null}</tr></thead><tbody>{targetRows.map(s=><tr key={s.id}><td><strong>{shortStaffName(s.name)}</strong><small>{s.position}</small>{targetKind==="amount"?<small className="m238m-staff-target-split">Device {displayedMoney(s.targets.device)} · ACC {displayedMoney(s.targets.accessories)} · VAS {displayedMoney(s.targets.vas)}</small>:null}</td><td>{s.targetExempt?"Tanpa target":displayedMoney(s.target)}</td>{withActual?<><td>{displayedMoney(s.actual)}</td><td><b className={s.achievement!==null&&s.achievement>=100?"positive":"warning"}>{s.achievement===null?"—":pct(s.achievement)}</b></td><td>{displayedMoney(s.gap)}</td></>:null}</tr>)}</tbody><tfoot><tr><td>Total alokasi staff</td><td>{displayedMoney(totalTarget)}</td>{withActual?<><td>{displayedMoney(totalActual)}</td><td>{totalTarget&&totalActual!==null?pct(totalActual/totalTarget*100):"—"}</td><td>{totalTarget!==null&&totalActual!==null?displayedMoney(Math.max(0,totalTarget-totalActual)):"—"}</td></>:null}</tr></tfoot></table>{!targetRows.length?<p className="m238m-empty">Daftar staff M238 belum tercatat.</p>:null}</div>:null}
   <Card className="m238m-team-disclaimer"><strong>Sumber Target</strong><p>Target bulanan diambil dari Config dan dialokasikan sesuai %T staff. Staff tetap ditampilkan meski belum ada penjualan, libur, atau training. Tanda — berarti target belum diisi.</p></Card>
  </>:<>
  <div className="m238m-team-summary">
    <Card><span>Achieve</span><strong>{num.format(achieved)}</strong><small>staff ≥ 100%</small></Card>
    <Card><span>Follow-up</span><strong>{num.format(follow)}</strong><small>staff &lt; 100%</small></Card>
    <Card><span>Avg UPT</span><strong>{avgUpt.toFixed(1)}</strong><small>team aktif</small></Card>
  </div>
  <div className="m238m-chips">{[["all","Semua"],["top","Top"],["low","Perlu Follow-up"]].map(([k,l])=><button key={k} className={filter===k?"active":""} onClick={()=>setFilter(k)}>{l}</button>)}</div>
  <div className="m238m-section-head"><h2>Team Performance</h2><span>{label}</span></div>
  <div className="m238m-team-cards">{scored.map(s=><button key={s.id} className="m238m-team-card-button" onClick={()=>onStaff(s)}>
    <Card className={"m238m-team-performance-card "+(s.target<=0?"":s.ar>=100?"achieve":"follow")}>
      <div className="m238m-team-performance-head">
        <div className="m238m-team-rank">#{s.rank}</div>
        <div className="m238m-avatar">{initials(s.name)}</div>
        <div className="m238m-team-name"><strong>{shortStaffName(s.name)}</strong><span>{s.position||"Staff M238"}</span></div>
        <div className={"m238m-status-pill "+(s.target<=0?"":s.ar>=100?"positive":"warning")}>{s.target<=0?"Tanpa target":s.ar>=100?"Achieve":"Follow-up"}</div>
      </div>
      <div className="m238m-team-sales"><span>Sales</span><strong>{money.format(s.amount)}</strong><b>{pct(s.ar)}</b></div>
      <Progress value={s.ar}/>
      <div className="m238m-team-metrics">
        <div><span>Device</span><b>{money.format(Number(s.device||Math.max(0,Number(s.amount||0)-Number(s.accessories||0)-Number(s.vas||0))))}</b></div>
        <div><span>ACC</span><b>{money.format(Number(s.accessories||0))}</b><TeamAttachmentRate category="ACC" value={s.accessories} total={s.amount}/></div>
        <div><span>VAS</span><b>{money.format(Number(s.vas||0))}</b><TeamAttachmentRate category="VAS" value={s.vas} total={s.amount}/></div>
        <div><span>UPT</span><b>{(s.upt||0).toFixed(1)}</b></div>
      </div>
      <div className="m238m-team-card-foot"><span>{s.target?("Target "+money.format(s.target)):"Target mengikuti periode aktif"}</span><ChevronRight size={16}/></div>
    </Card>
  </button>)}</div>
  <Card className="m238m-team-disclaimer"><strong>Catatan Ranking Staff</strong><p>Penjualan digimap.co.id / channel online tidak masuk ranking staff store.</p></Card>
  </>}
 </div>
}
function StaffDetail({staff,mode}:{staff:Staff;mode:"daily"|"monthly"}){
 const target=staff.targets?.amount||staff.target||0,a=target?staff.amount/target*100:staff.achievement||0,device=staff.device||Math.max(0,(staff.amount||0)-(staff.accessories||0)-(staff.vas||0)),gap=target?Math.max(0,target-staff.amount):staff.gap||0;
 const lob=staff.lob||{iphone:0,mac:0,ipad:0,watch:0,airpods:0},vas=staff.vasDetail||{},inc=staff.incentive,detail=staff.incentiveDetail;
 const rateText=(rates:Record<string,number>={})=>Object.entries(rates).filter(([,q])=>Number(q)>0).sort((a,b)=>Number(a[0])-Number(b[0])).map(([rate,q])=>`${num.format(Number(q))} eligible × ${money.format(Number(rate))}`).join(" + ");
 const avg=detail?.activeDays&&inc?inc.total/detail.activeDays:0,contribution=detail?.teamTotal&&inc?inc.total/detail.teamTotal*100:0;
 const periodText=detail?`${salesDateLabel(detail.from).split(" • ")[0]} – ${salesDateLabel(detail.to).split(" • ")[0]}`:"";
 return <div className="m238m-stack">
  <div className="m238m-profile"><div className="m238m-avatar big">{initials(staff.name)}</div><div><h2>{staff.name}</h2><p>{staff.position||"Staff M238"} • {mode==="daily"?"Hari ini":periodText||"Periode aktif"}</p></div></div>
  <Card className="m238m-hero compact m238m-staff-detail-hero"><span>Sales</span><strong>{money.format(staff.amount)}</strong><p>Target {money.format(target)} • {pct(a)}</p><Progress value={a}/></Card>
  <div className="m238m-grid"><Metric label="Gap" value={money.format(gap)}/><Metric label="Device" value={money.format(device)} sub={staff.targets?.device?`Target ${money.format(staff.targets.device)}`:undefined}/><Metric label="ACC" value={money.format(staff.accessories||0)} sub={staff.targets?.accessories?`Target ${money.format(staff.targets.accessories)}`:undefined}/><Metric label="VAS" value={money.format(staff.vas||0)} sub={staff.targets?.vas?`Target ${money.format(staff.targets.vas)}`:undefined}/><Metric label="Qty" value={num.format(staff.qty||0)}/><Metric label="Invoice" value={num.format(staff.invoices||0)}/><Metric label="UPT" value={(staff.upt||0).toFixed(1)}/><Metric label="ATV" value={money.format(staff.atv||0)}/></div>
  {(lob.iphone||lob.mac||lob.ipad||lob.watch||lob.airpods)?<><div className="m238m-section-head"><h2>LOB Qty</h2></div><div className="m238m-grid"><Metric label="iPhone" value={num.format(lob.iphone)}/><Metric label="MacBook" value={num.format(lob.mac)}/><Metric label="iPad" value={num.format(lob.ipad)}/><Metric label="Apple Watch" value={num.format(lob.watch)}/><Metric label="AirPods" value={num.format(lob.airpods)}/></div></>:null}
  {(vas.qoala||vas.telkomsel||vas.xl||vas.indosat)?<><div className="m238m-section-head"><h2>VAS</h2></div><div className="m238m-grid"><Metric label="Qoala" value={money.format(vas.qoala?.value||0)} sub={`${num.format(vas.qoala?.qty||0)} qty`}/><Metric label="Telkomsel" value={money.format(vas.telkomsel?.value||0)} sub={`${num.format(vas.telkomsel?.qty||0)} qty`}/><Metric label="XL" value={money.format(vas.xl?.value||0)} sub={`${num.format(vas.xl?.qty||0)} qty`}/><Metric label="Indosat" value={money.format(vas.indosat?.value||0)} sub={`${num.format(vas.indosat?.qty||0)} qty`}/></div></>:null}
  {mode==="monthly"&&inc?<><div className="m238m-section-head"><h2>Estimated Incentive</h2><span>{money.format(inc.total)}</span></div>
   <div className="m238m-incentive-detail-list">
    <Card className="m238m-incentive-detail-row"><div><strong>MacBook</strong><span>{num.format(detail?.qty?.mac||0)} unit eligible × {money.format(30000)}</span></div><b>{money.format(inc.mac)}</b></Card>
    <Card className="m238m-incentive-detail-row"><div><strong>iPhone</strong><span>{num.format(detail?.qty?.iphone||0)} unit eligible × {money.format(15000)}</span></div><b>{money.format(inc.iphone)}</b></Card>
    <Card className="m238m-incentive-detail-row"><div><strong>iPad</strong><span>{num.format(detail?.qty?.ipad||0)} unit eligible × {money.format(10000)}</span></div><b>{money.format(inc.ipad)}</b></Card>
    <Card className="m238m-incentive-detail-row"><div><strong>Apple Watch</strong><span>{num.format(detail?.qty?.watch||0)} unit eligible × {money.format(10000)}</span></div><b>{money.format(inc.watch)}</b></Card>
    <Card className="m238m-incentive-detail-row"><div><strong>Accessories</strong><span>{rateText(detail?.rates?.accessories)||`${num.format(detail?.qty?.accessories||0)} unit eligible`}</span></div><b>{money.format(inc.accessories)}</b></Card>
    <Card className="m238m-incentive-detail-row"><div><strong>Qoala</strong><span>{rateText(detail?.rates?.qoala)||`${num.format(detail?.qty?.qoala||0)} eligible`}</span></div><b>{money.format(inc.qoala)}</b></Card>
   </div>
   <Card className="m238m-incentive-total-card"><div><span>Total Estimated Incentive</span><strong>{money.format(inc.total)}</strong></div><div><span>Avg Incentive / Active Day</span><b>{money.format(avg)}</b></div><div><span>Contribution to Team</span><b>{pct(contribution)}</b></div></Card>
  </>:null}
 </div>
}
function AdminScreen({initialTab,period,periodMode,selectedWeek,activeRange}:{initialTab:"soh"|"bnpl";period:string;periodMode:DashboardPeriodMode;selectedWeek:string;activeRange:{from:string;to:string}|null}){
 const[tab,setTab]=useState<"soh"|"bnpl">(initialTab);
 useEffect(()=>setTab(initialTab),[initialTab]);
 const items=[["soh","SOH"],["bnpl","BNPL"]] as const;
 return <div className="m238m-stack m238m-enter">
  <div className="m238m-admin-tabs">{items.map(([k,l])=><button key={k} className={tab===k?"active":""} onClick={()=>setTab(k)}>{l}</button>)}</div>
  <MobileOperations kind={tab} period={period} periodMode={periodMode} selectedWeek={selectedWeek} activeRange={activeRange}/>
 </div>
}
function FeedbackInput(){
 const[date,setDate]=useState(today()),[staff,setStaff]=useState<Staff[]>([]),[staffId,setStaffId]=useState(""),[category,setCategory]=useState("external"),[value,setValue]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[msg,setMsg]=useState(""),[retry,setRetry]=useState(0);
 useEffect(()=>{let alive=true;setLoading(true);setStaff([]);setStaffId("");setMsg("");
  Promise.all([cachedJson<Daily>(`/api/daily-fast?date=${date}${retry?"&refresh=1":""}`,30000,!!retry,{timeoutMs:20000,retries:0,onRefreshError:e=>{throw e}}),cachedJson<Feedback>(`/api/feedback?date=${date}${retry?"&refresh=1":""}`,15000,true,{timeoutMs:20000,retries:0,persist:false,onRefreshError:e=>{throw e}})]).then(([d,f])=>{
   if(!alive)return;if(!f.dutyRoster?.available){setMsg(f.dutyRoster?.warning||"Schedule belum tersedia.");return}
   const submitted=new Set((f.rows||[]).map(r=>String(r.staffId)));
   const rows=staffOnDuty(d.staff||[],f.dutyRoster).filter(s=>{const target=Number(s.targets?.amount||s.target||0);return target>0&&Number(s.amount||0)<target&&!submitted.has(String(s.id))});
   setStaff(rows);setStaffId(rows[0]?.id||"");if(f.dutyRoster.warning)setMsg(f.dutyRoster.warning);
  }).catch(e=>{if(alive)setMsg(e instanceof Error?e.message:"Gagal membaca Schedule.")}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[date,retry]);
 const submit=async()=>{const person=staff.find(s=>s.id===staffId);if(!person||!value.trim())return;setBusy(true);setMsg("");try{const r=await fetch("/api/feedback",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({date,staffId:person.id,name:person.name,category,feedback:value.trim()})}),j=await r.json();if(!r.ok)throw new Error(j.error||"Gagal menyimpan feedback");setValue("");setStaff(v=>v.filter(x=>x.id!==person.id));setStaffId("");setMsg("Feedback berhasil disimpan.");window.dispatchEvent(new CustomEvent("m238:report-data-changed",{detail:"feedback"}))}catch(e){setMsg(e instanceof Error?e.message:"Gagal menyimpan feedback")}finally{setBusy(false)}};
 return <div className="m238m-stack">
  <Card className="m238m-copy-card"><strong>Tambah Feedback Staff</strong><p>Hanya staff terjadwal masuk, belum achieve, dan belum mengisi pada tanggal terpilih.</p></Card>
  <Card className="m238m-form-card"><label className="m238m-form-label">Tanggal<input type="date" value={date} max={today()} onChange={e=>{setStaff([]);setStaffId("");setDate(e.target.value)}}/></label>{loading?<small>Memuat staff…</small>:<><select value={staffId} onChange={e=>setStaffId(e.target.value)}><option value="">Pilih staff</option>{staff.map(s=><option key={s.id} value={s.id}>{shortStaffName(s.name)} • {pct((s.targets?.amount||s.target||0)?s.amount/(s.targets?.amount||s.target||1)*100:0)}</option>)}</select><select value={category} onChange={e=>setCategory(e.target.value)}><option value="external">Faktor eksternal</option><option value="promo">Promo</option><option value="bnpl">BNPL</option><option value="performance">Performa staff</option><option value="stock">Ketersediaan stok</option></select><textarea value={value} onChange={e=>setValue(e.target.value)} placeholder="Tuliskan reason / kondisi di floor…"/><button className="m238m-primary" disabled={busy||!staffId||!value.trim()} onClick={()=>void submit()}>{busy?"Menyimpan…":"Simpan Feedback"}</button>{!staff.length&&!msg?<small>Tidak ada staff terjadwal yang masih wajib feedback.</small>:null}{msg?<small>{msg}</small>:null}{!staff.length&&msg?<button type="button" className="m238m-secondary" onClick={()=>setRetry(v=>v+1)}>Coba muat staff lagi</button>:null}</>}</Card>
 </div>
}
function CxInput(){
 const[date,setDate]=useState(today()),[staff,setStaff]=useState<DutyStaff[]>([]),[staffId,setStaffId]=useState(""),[cxInput,setCxInput]=useState(""),[memberInput,setMemberInput]=useState(""),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState(""),[retry,setRetry]=useState(0);
 useEffect(()=>{let alive=true;setLoading(true);setStaff([]);setStaffId("");setMsg("");
  cachedJson<Cx>(`/api/cx-member?date=${date}${retry?"&refresh=1":""}`,15000,true,{timeoutMs:20000,retries:0,persist:false,onRefreshError:e=>{throw e}}).then(cx=>{
   if(!alive)return;if(!cx.dutyRoster?.available){setMsg(cx.dutyRoster?.warning||"Schedule belum tersedia.");return}
   const rows=dutyPending(cx.dutyRoster,cx.rows||[]);setStaff(rows);setStaffId(rows[0]?.id||"");if(cx.dutyRoster.warning)setMsg(cx.dutyRoster.warning);
  }).catch(e=>{if(alive)setMsg(e instanceof Error?e.message:"Gagal membaca Schedule.")}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[date,retry]);
 const save=async()=>{const person=staff.find(x=>x.id===staffId);if(!person)return;setBusy(true);setMsg("");try{const r=await fetch("/api/cx-member",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({date,staffId:person.id,name:person.name,cx:Number(cxInput)||0,member:Number(memberInput)||0})}),j=await r.json();if(!r.ok)throw new Error(j.error||"Data gagal disimpan");setCxInput("");setMemberInput("");setStaff(v=>v.filter(x=>x.id!==person.id));setStaffId(v=>v===person.id?"":v);setMsg("CX / New Member berhasil disimpan.");window.dispatchEvent(new CustomEvent("m238:report-data-changed",{detail:"cx"}))}catch(e){setMsg(e instanceof Error?e.message:"Data gagal disimpan")}finally{setBusy(false)}};
 return <div className="m238m-stack">
  <Card className="m238m-copy-card"><strong>Input CX & New Member</strong><p>Hanya staff terjadwal masuk yang belum input pada tanggal terpilih.</p></Card>
  <Card className="m238m-form-card"><label className="m238m-form-label">Tanggal<input type="date" value={date} max={today()} onChange={e=>{setStaff([]);setStaffId("");setDate(e.target.value)}}/></label>{loading?<small>Memuat staff…</small>:<><select value={staffId} onChange={e=>setStaffId(e.target.value)}><option value="">Pilih staff</option>{staff.map(s=><option key={s.id} value={s.id}>{shortStaffName(s.name)}</option>)}</select><div className="m238m-form-grid"><input inputMode="numeric" value={cxInput} onChange={e=>setCxInput(e.target.value)} placeholder="CX"/><input inputMode="numeric" value={memberInput} onChange={e=>setMemberInput(e.target.value)} placeholder="New Member"/></div><button className="m238m-primary" disabled={busy||!staffId} onClick={()=>void save()}>{busy?"Menyimpan…":"Simpan"}</button>{!staff.length&&!msg?<small>Semua staff yang masuk pada tanggal ini sudah input.</small>:null}{msg?<small>{msg}</small>:null}{!staff.length&&msg?<button type="button" className="m238m-secondary" onClick={()=>setRetry(v=>v+1)}>Coba muat staff lagi</button>:null}</>}</Card>
 </div>
}
function MoreDetail({kind,data,period}:{kind:string;data:any;period:string}){
 if(kind==="add-feedback")return <FeedbackInput/>;
 if(kind==="add-cx")return <CxInput/>;
 if(kind==="checklist")return <div className="m238m-action-list"><button onClick={()=>window.open("https://forms.cloud.microsoft/pages/responsepage.aspx?id=iAw5Rakbn0eYpYaKADRxVqklIyFb72JDrV7GtVMqEcNUMUdNM1Q1VU4zTU9PTlpVTERHVUpZUk9BQS4u&route=shorturl","_blank")}><ClipboardCheck/>Checklist SPV</button><button onClick={()=>window.open("https://forms.cloud.microsoft/pages/responsepage.aspx?id=iAw5Rakbn0eYpYaKADRxVqklIyFb72JDrV7GtVMqEcNUQVpVV1hBVTdHTDVDWVlMRkE0V0lRVDQySS4u&route=shorturl","_blank")}><ClipboardCheck/>Checklist Staff</button></div>;
 if(kind==="settings")return <Card>Pengaturan tampilan utama tetap tersedia di bagian Appearance. Pengaturan akun mengikuti sistem M238 yang sama.</Card>;
 if(data?.error)return <Card className="m238m-error">{data.error}</Card>;
 if(kind==="incentive")return <div className="m238m-stack"><Card className="m238m-hero compact"><span>Total Estimasi Incentive</span><strong>{money.format(data?.total||0)}</strong></Card><div className="m238m-list">{(data?.rows||[]).map((r:any)=><Card key={r.id} className="m238m-copy-card"><div className="m238m-copy-head"><strong>{r.name}</strong><b>{money.format(r.incentive?.total||0)}</b></div><p>Mac {num.format(r.qty?.mac||0)} • iPhone {num.format(r.qty?.iphone||0)} • iPad {num.format(r.qty?.ipad||0)} • Watch {num.format(r.qty?.watch||0)}</p></Card>)}</div></div>;
 return <Card>Menu mobile siap digunakan.</Card>
}
