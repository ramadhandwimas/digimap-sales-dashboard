"use client";
/* eslint-disable react-hooks/set-state-in-effect, @next/next/no-html-link-for-pages */

import {useCallback,useDeferredValue,useEffect,useMemo,useRef,useState} from "react";
import dynamic from "next/dynamic";
import {promoJson,peekPromo,clearPromoCache,DEVICE_PRICELIST_URL} from "@/lib/promo-board-client";
import {activeAccessory} from "@/lib/promo-board-accessory-client";
import {ArrowLeft,CheckCircle2,ChevronRight,MoreHorizontal,Search,X,XCircle} from "lucide-react";
import type {PromoParseResult,PromoProduct} from "@/lib/promo-board-parser";
import {activePromoPrice,type PromoComparison} from "@/lib/promo-board-insights";
import {buildPromoCatalog,mergeFirstPartyAccessoryProducts,stockStatus,type PromoCatalogItem,type PromoStockVariant,type SohRow,type StockStatus} from "@/lib/promo-board-catalog";
const PromoBoardPromoList=dynamic(()=>import("@/components/promo-board-promo-list"),{loading:()=> <p className="p-4 text-sm text-slate-500">Memuat promo…</p>});
const loadAccessories=()=>import("@/components/promo-board-accessories");
const PromoBoardAccessories=dynamic(loadAccessories,{loading:()=> <p className="p-4 text-sm text-slate-500">Memuat accessories…</p>});
import QoalaBundleQuote from "@/components/qoala-bundle-quote";
import type {AccessoryPriceProduct} from "@/lib/promo-board-accessory";
import {demoPromoSnapshot,demoPromoSoh,demoAccessorySnapshot} from "@/lib/promo-board-demo";

type Snapshot=PromoParseResult&{id?:string;uploadedAt?:string};
type HistorySnapshot=Pick<Snapshot,"id"|"uploadedAt"|"fileName"|"priceListDate"|"totalRows"|"totalSku"|"warnings">;
type PromoResponse={active?:Snapshot|null;history?:HistorySnapshot[];comparison?:PromoComparison;error?:string};
import type {PartialUpload} from "@/lib/promo-partial-upload";
type PreviewResponse={partial?:PartialUpload;preview?:PromoParseResult;comparison?:PromoComparison;identicalToActive?:boolean;previewOnly?:boolean;correctedCount?:number;correctionBaseId?:string;error?:string};
type ActivateResponse={noChange?:boolean;message?:string;error?:string};
type SohResponse={rows?:SohRow[];updated?:string;error?:string};
type AccessoryResponse={active?:{products?:AccessoryPriceProduct[]}|null;error?:string};
type ViewMode="pricelist"|"accessories"|"promo"|"manage";
type VariantChoice={item:PromoCatalogItem;variant:PromoStockVariant};
type TypeStock=Pick<PromoCatalogItem,"totalSoh"|"stockStatus"|"stockCompleteness"|"matchedVariants"|"totalVariants">;
type DetailChoice=VariantChoice&{typeStock:TypeStock};
const DEVICE_URL=DEVICE_PRICELIST_URL,STOCK_URL="/api/promo-board-soh";

const money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const dateFmt=new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric"});
const LOB_ORDER=["iPhone","Mac","iPad","Watch","AirPods","Pencil","Keyboard"];
const CAPACITY_ORDER=["64GB","128GB","256GB","512GB","1TB","2TB","4TB"];
const IPHONE_PRIORITY=["iPhone 18 Pro Max","iPhone 18 Pro","iPhone Duo","iPhone 18","iPhone Air","iPhone 17 Pro Max","iPhone 17 Pro","iPhone 17","iPhone 17e"];
const lobLabel:Record<string,string>={iPhone:"iPhone",Mac:"MacBook",iPad:"iPad",Watch:"Apple Watch",AirPods:"AirPods",Pencil:"Apple Pencil",Keyboard:"Keyboard"};

function fmtDate(value:string|null|undefined){if(!value)return"-";const d=new Date(`${value}T00:00:00`);return Number.isNaN(d.getTime())?value:dateFmt.format(d)}
function monthly(price:number,months:number){return price>0?money.format(Math.round(price/months)):"-"}
function capacitySort(a:string,b:string){const ai=CAPACITY_ORDER.indexOf(a),bi=CAPACITY_ORDER.indexOf(b);return(ai<0?999:ai)-(bi<0?999:bi)||a.localeCompare(b,undefined,{numeric:true})}
function modelSort(lob:string,a:string,b:string){
  if(lob==="Mac"){
    // Chip generations rank numerically, not by the alphabetical product name.
    // Neo is a current 2026 family; no chip number is inferred for unknown rows.
    const rank=(m:string)=>m==="MacBook Neo"?5:Number(m.match(/\bM(\d+)\b/i)?.[1]||0);
    const family=(m:string)=>m.startsWith("MacBook Pro")?0:m.startsWith("MacBook Air")?1:m==="MacBook Neo"?2:m.startsWith("Mac mini")?3:m.startsWith("Mac Studio")?4:m.startsWith("iMac")?5:6;
    return rank(b)-rank(a)||family(a)-family(b)||a.localeCompare(b,undefined,{numeric:true});
  }
  if(lob==="Watch"){
    const rank=(m:string)=>{const generation=Number(m.match(/\d+$/)?.[0]||0);if(!generation)return 0;
      if(m.includes("Series"))return generation*10+3;
      if(m.includes("Ultra"))return(generation+8)*10+2;
      if(m.includes(" SE"))return (generation>=3?generation+9:generation+6)*10+1;
      return 0;};
    return rank(b)-rank(a)||a.localeCompare(b,undefined,{numeric:true});
  }
  if(lob!=="iPhone")return a.localeCompare(b,undefined,{numeric:true});
  const ai=IPHONE_PRIORITY.indexOf(a),bi=IPHONE_PRIORITY.indexOf(b);
  if(ai>=0||bi>=0)return(ai<0?999:ai)-(bi<0?999:bi);
  const parse=(value:string)=>{const m=value.match(/^iPhone\s+(\d{2})(?:\s+(Pro Max|Pro|Plus|e))?$/i);return m?{series:Number(m[1]),variant:(m[2]||"").toLowerCase()}:null};
  const pa=parse(a),pb=parse(b);
  if(pa&&pb){if(pa.series!==pb.series)return pb.series-pa.series;const rank=(v:string)=>({"pro max":0,pro:1,plus:2,"":3,e:4}[v]??9);return rank(pa.variant)-rank(pb.variant)}
  return a.localeCompare(b,undefined,{numeric:true});
}
function stockMeta(status:StockStatus){
  if(status==="READY")return{label:"Ready",cls:"text-emerald-600 bg-emerald-50"};
  if(status==="LOW_STOCK")return{label:"Low Stock",cls:"text-amber-600 bg-amber-50"};
  if(status==="OUT_OF_STOCK")return{label:"Out of Stock",cls:"text-rose-600 bg-rose-50"};
  return{label:"SOH Belum Terbaca",cls:"text-slate-500 bg-slate-100"};
}
function summarizeTypeStock(variants:VariantChoice[]):TypeStock{
  let matchedVariants=0,sum=0;
  for(const {variant} of variants){
    if(variant.soh==null)continue;
    matchedVariants++;sum+=variant.soh;
  }
  const totalVariants=variants.length;
  const stockCompleteness=matchedVariants===0?"UNKNOWN":matchedVariants===totalVariants?"COMPLETE":"PARTIAL";
  const totalSoh=matchedVariants?sum:null;
  return{totalSoh,stockStatus:stockCompleteness==="COMPLETE"?stockStatus(totalSoh):"UNKNOWN",stockCompleteness,matchedVariants,totalVariants};
}
function totalStockMeta(item:TypeStock){
  if(item.stockCompleteness==="PARTIAL")return{label:"Stok Belum Lengkap",cls:"text-amber-600 bg-amber-50",value:item.totalSoh==null?"-":`${item.totalSoh}+`};
  if(item.stockCompleteness==="UNKNOWN")return{label:"SOH Belum Terbaca",cls:"text-slate-500 bg-slate-100",value:"-"};
  const meta=stockMeta(item.stockStatus);return{...meta,value:item.totalSoh==null?"-":String(item.totalSoh)};
}
function promoPriceIsActive(p:Pick<PromoCatalogItem["group"],"normalPrice"|"promotionPrice"|"promoStatus">){
  return p.normalPrice>0&&p.promotionPrice>0&&p.promotionPrice<p.normalPrice&&["ACTIVE","ENDING_SOON","FURTHER_NOTICE"].includes(p.promoStatus);
}
function promoMeta(p:PromoProduct){
  const hasPromo=p.promotionPrice>0&&p.normalPrice>0&&p.promotionPrice<p.normalPrice;
  if(!hasPromo)return{label:"Tidak Ada Promo",price:p.normalPrice||p.promotionPrice,cls:"text-slate-600 bg-slate-100 border-slate-200"};
  if(p.promoStatus==="UPCOMING")return{label:"Akan Datang",price:activePromoPrice(p),cls:"text-violet-700 bg-violet-50 border-violet-200"};
  if(p.promoStatus==="FURTHER_NOTICE")return{label:"Further Notice",price:p.promotionPrice,cls:"text-blue-700 bg-blue-50 border-blue-200"};
  if(p.promoStatus==="ENDING_SOON")return{label:p.daysRemaining===0?"Berakhir Hari Ini":p.daysRemaining===1?"Berakhir Besok":`Berakhir ${p.daysRemaining} Hari`,price:p.promotionPrice,cls:"text-amber-700 bg-amber-50 border-amber-200"};
  if(p.promoStatus==="EXPIRED")return{label:"Expired",price:activePromoPrice(p),cls:"text-rose-700 bg-rose-50 border-rose-200"};
  if(p.promoStatus==="ACTIVE")return{label:"Promo Aktif",price:p.promotionPrice,cls:"text-emerald-700 bg-emerald-50 border-emerald-200"};
  return{label:"Perlu Diperiksa",price:activePromoPrice(p),cls:"text-slate-600 bg-slate-50 border-slate-200"};
}

function deviceVariantLabel(item:PromoCatalogItem, variant:PromoStockVariant, detail=false){
  if(item.lob!=="AirPods"||item.model!=="AirPods 5")return variant.color;
  // Apple product certification distinguishes the case by part number. Never infer from price or SOH.
  const sap=variant.product.sapArticle.trim().toUpperCase();
  const part=sap.match(/^(?:APP)?(MKFT4|MKFU4|MKFX4|MKFW4)(?:[A-Z0-9]{1,3}\/A)?$/)?.[1];
  if(part==="MKFT4"||part==="MKFX4")return detail?"Wireless Charging Case":"WC";
  if(part==="MKFU4"||part==="MKFW4")return detail?"Casing USB-C":"Biasa";
  return sap?"Cek varian · "+sap:"Varian belum terverifikasi";
}

function DetailSheet({choice,onClose}:{choice:DetailChoice;onClose:()=>void}){
  const {item,variant,typeStock}=choice,p=variant.product,meta=promoMeta(p),total=totalStockMeta(typeStock),stock=stockMeta(variant.status),showPromo=promoPriceIsActive(p);
  return <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-slate-950/40 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={`Detail ${item.friendlyName}`} onClick={onClose}>
    <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[30px] bg-white p-5 shadow-2xl dark:bg-slate-950 sm:max-w-3xl sm:rounded-[30px]" onClick={e=>e.stopPropagation()}>
      <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200 sm:hidden"/>
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.14em] text-blue-600">{lobLabel[item.lob]}</p><h2 className="mt-1 text-2xl font-black">{item.friendlyName}</h2><p className="mt-1 text-sm font-black">{deviceVariantLabel(item,variant,true)}</p><p className="text-xs font-bold text-slate-400">{variant.product.sapArticle}</p></div><button onClick={onClose} aria-label="Tutup detail produk" className="grid size-11 place-items-center rounded-full bg-slate-100 dark:bg-slate-900"><X className="size-4"/></button></div>
      <div className="mt-4 flex flex-wrap gap-2"><span className={`rounded-full border px-3 py-1.5 text-xs font-black ${meta.cls}`}>{meta.label}</span><span className={`rounded-full px-3 py-1.5 text-xs font-black ${stock.cls}`}>{variant.soh==null?"SOH belum terbaca":`SOH ${variant.soh} • ${stock.label}`}</span><span className={`rounded-full px-3 py-1.5 text-xs font-black ${total.cls}`}>Total {total.value} • {total.label}</span></div><p className="mt-2 text-xs text-slate-500">{typeStock.matchedVariants} dari {typeStock.totalVariants} varian terbaca{typeStock.stockCompleteness==="PARTIAL"?" · stok belum lengkap":""}</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900"><p className="text-xs font-black uppercase text-slate-400">Harga Aktif</p><p className="mt-1 text-2xl font-black text-blue-600">{meta.price?money.format(meta.price):"-"}</p>{showPromo?<><p className="mt-1 text-xs text-slate-400 line-through">{money.format(p.normalPrice)}</p><p className="mt-2 text-xs font-black text-emerald-600">Hemat {money.format(p.savingAmount)} • {p.discountPercentage.toFixed(1)}%</p></>:null}</div><div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900"><QoalaBundleQuote price={meta.price} lob={item.lob} detail/></div></div>
      <div className="mt-5 rounded-2xl border p-4 text-sm dark:border-slate-800"><p><b>SAP Description:</b> {variant.product.sapDescription}</p><p className="mt-2"><b>Model:</b> {item.model}</p><p className="mt-2"><b>Generation/Chip:</b> {item.generation||item.chip||"-"}</p><p className="mt-2"><b>Size:</b> {item.size||"-"}</p><p className="mt-2"><b>Capacity:</b> {item.capacity||"-"}</p><p className="mt-2"><b>Connectivity:</b> {item.connectivity||"-"}</p><p className="mt-2"><b>RAM/Config:</b> {[item.ram,item.configuration].filter(Boolean).join(" • ")||"-"}</p></div>
      <div className="mt-3 rounded-2xl border p-4 text-sm dark:border-slate-800"><p><b>Periode:</b> {p.promoPeriodType==="FURTHER_NOTICE"?"Further Notice":p.promoEndDate?`s.d. ${fmtDate(p.promoEndDate)}`:"Perlu diperiksa"}</p><p className="mt-2"><b>Remarks:</b> {p.remarks||"-"}</p><p className="mt-2"><b>BR/ZOUT:</b> {variant.product.brZout||"-"}</p><p className="mt-2"><b>EOL:</b> {variant.product.eolStatus||"-"}</p><p className="mt-2"><b>Cash Bundling:</b> {variant.product.promotionCashBundling?money.format(variant.product.promotionCashBundling):"-"}</p><p className="mt-2"><b>Installment Bundling:</b> {variant.product.promotionInstallmentBundling?money.format(variant.product.promotionInstallmentBundling):"-"}</p></div>
    </div>
  </div>;
}

function watchBandLabel(variant:PromoStockVariant){
  const desc=variant.product.sapDescription.toUpperCase();
  const tail=desc.match(/\b(?:40|41|42|44|45|46|49)(?:\s*MM)?\s+(?:[A-Z]+(?:\s+[A-Z]+)?)[\s]+(?:AL|TI|T)\s+(.+)$/)?.[1];
  if(!tail)return variant.product.sapArticle;
  // Retain the actual strap colour code, wrist size and edition (including
  // 2027) so similar but distinct SAP articles are never indistinguishable.
  return tail.replace(/\bGPS(?:\s*[+/&-]\s*CELL(?:ULAR)?)?/g,"").replace(/-(?:IND|CIT|SOA)\b/g,"").replace(/\bSB\b/g,"Sport Band").replace(/\bSL\b/g,"Sport Loop").replace(/\b(?:ALP|AL)\b/g,"Alpine Loop").replace(/\bTL\b/g,"Trail Loop").replace(/\bOB\b/g,"Ocean Band").replace(/\b(?:TML|MIL)\b|\bMI(?=\s+(?:SM|ML|S|M|L)\b)/g,"Milanese Loop").replace(/\bSM\b/g,"S/M").replace(/\bML\b/g,"M/L").replace(/\s+/g," ").trim()||variant.product.sapArticle;
}
function uniqueVariantChoices(items:PromoCatalogItem[]):VariantChoice[]{
  const seen=new Set<string>(),out:VariantChoice[]=[];
  for(const item of items)for(const variant of item.stockVariants){const key=variant.product.sapArticle.toUpperCase();if(seen.has(key))continue;seen.add(key);out.push({item,variant})}
  return out.sort((a,b)=>a.variant.color.localeCompare(b.variant.color)||a.variant.product.sapArticle.localeCompare(b.variant.product.sapArticle));
}
function watchStockText(items:VariantChoice[]){
  const total=totalStockMeta(summarizeTypeStock(items));
  return total.value==="-"?"SOH belum terbaca":`SOH ${total.value}`;
}
function ProductTicket({items,onDetail}:{items:PromoCatalogItem[];onDetail:(choice:DetailChoice)=>void}){
  const watch=items[0]?.lob==="Watch";
  const watchSizeKey=(item:PromoCatalogItem)=>item.size||"Ukuran belum terbaca";
  const sizes=useMemo(()=>watch?Array.from(new Set(items.map(watchSizeKey))).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})):[],[items,watch]);
  const[sizeChoice,setSizeChoice]=useState("");
  const size=sizes.includes(sizeChoice)?sizeChoice:(sizes[0]||"");
  const sizeItems=useMemo(()=>watch?items.filter(i=>watchSizeKey(i)===size):items,[items,watch,size]);
  const capacities=useMemo(()=>Array.from(new Set(sizeItems.map(i=>i.capacity).filter(Boolean))).sort(capacitySort),[sizeItems]);
  const[capacity,setCapacity]=useState(capacities[0]||"");
  useEffect(()=>{if(capacities.length&&!capacities.includes(capacity))setCapacity(capacities[0]);if(!capacities.length)setCapacity("")},[capacities,capacity]);
  const capItems=useMemo(()=>sizeItems.filter(i=>!capacity||i.capacity===capacity),[sizeItems,capacity]);
  const connectivities=useMemo(()=>Array.from(new Set(capItems.map(i=>i.connectivity).filter(Boolean))),[capItems]);
  const[connectivity,setConnectivity]=useState(connectivities[0]||"");
  useEffect(()=>{if(connectivities.length&&!connectivities.includes(connectivity))setConnectivity(connectivities[0]);if(!connectivities.length)setConnectivity("")},[connectivities,connectivity]);
  const configItems=useMemo(()=>capItems.filter(i=>!connectivity||i.connectivity===connectivity),[capItems,connectivity]);
  const variants=useMemo(()=>uniqueVariantChoices(configItems),[configItems]);
  const typeStock=useMemo(()=>summarizeTypeStock(variants),[variants]);
  const colors=useMemo(()=>watch?Array.from(new Set(variants.map(v=>v.variant.color))):[],[variants,watch]);
  const[watchColor,setWatchColor]=useState("");
  const color=colors.includes(watchColor)?watchColor:colors[0];
  const shownVariants=useMemo(()=>watch?variants.filter(v=>v.variant.color===color):variants,[variants,watch,color]);
  const[selectedSap,setSelectedSap]=useState("");
  useEffect(()=>{if(shownVariants.length&&!shownVariants.some(v=>v.variant.product.sapArticle===selectedSap))setSelectedSap(shownVariants[0].variant.product.sapArticle);if(!shownVariants.length)setSelectedSap("")},[shownVariants,selectedSap]);
  const choice=shownVariants.find(v=>v.variant.product.sapArticle===selectedSap)||shownVariants[0];
  if(!choice)return null;
  const {item,variant}=choice,p=variant.product,meta=promoMeta(p),variantStock=stockMeta(variant.status),totalStock=totalStockMeta(typeStock),showPromo=promoPriceIsActive(p);
  return <section className="pb-product-ticket mt-4 rounded-[28px] border bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-5">
    <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-[.14em] text-blue-600">{lobLabel[item.lob]}</p><h2 className="mt-1 text-2xl font-black tracking-[-.03em]">{item.model}</h2></div>{meta.label!=="Tidak Ada Promo"?<span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-black ${meta.cls}`}>{meta.label}</span>:null}</div>
    {watch?<div className="mt-4"><p className="mb-2 text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Ukuran Case</p><div className="flex flex-wrap gap-2">{sizes.map(s=><button key={s} type="button" data-pb-choice aria-pressed={s===size} onClick={()=>{setSizeChoice(s);setSelectedSap("")}} className={`min-h-11 rounded-xl px-4 text-left text-sm font-black ${s===size?"bg-blue-600 text-white":"bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"}`}><span className="block">{s}</span><span className={`mt-0.5 block text-[10px] ${s===size?"text-blue-100":"text-slate-400"}`}>{watchStockText(uniqueVariantChoices(items.filter(i=>watchSizeKey(i)===s)))}</span></button>)}</div></div>:null}
    {capacities.length?<div className="mt-4"><p className="mb-2 text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Kapasitas</p><div className="flex gap-2 overflow-x-auto pb-1">{capacities.map(c=><button key={c} type="button" data-pb-choice aria-pressed={capacity===c} onClick={()=>setCapacity(c)} className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-black ${capacity===c?"bg-slate-950 text-white dark:bg-white dark:text-slate-950":"bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"}`}>{c}</button>)}</div></div>:null}
    {connectivities.length>1?<div className="mt-3"><p className="mb-2 text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Connectivity</p><div className="flex gap-2 overflow-x-auto pb-1">{connectivities.map(c=><button key={c} type="button" data-pb-choice aria-pressed={connectivity===c} onClick={()=>setConnectivity(c)} className={`min-h-10 shrink-0 rounded-xl border px-3 text-xs font-black ${connectivity===c?"border-blue-600 bg-blue-50 text-blue-700":"border-slate-200 text-slate-500 dark:border-slate-800"}`}>{c}</button>)}</div></div>:null}
    {watch?<><div className="mt-4"><p className="mb-2 text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Warna Case</p><div className="flex flex-wrap gap-2">{colors.map(c=><button key={c} type="button" data-pb-choice aria-pressed={c===color} onClick={()=>{setWatchColor(c);setSelectedSap("")}} className={`min-h-11 rounded-xl px-3 text-left text-xs font-black ${c===color?"bg-blue-600 text-white":"bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"}`}><span className="block">{c==="Unknown Color"?"Warna belum terbaca":c}</span><span className={`mt-0.5 block text-[10px] ${c===color?"text-blue-100":"text-slate-400"}`}>{watchStockText(variants.filter(v=>v.variant.color===c))}</span></button>)}</div></div>
    <div className="mt-4"><p className="mb-2 text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Varian Strap / Ukuran Tali</p><div className="flex flex-wrap gap-2">{shownVariants.map(({variant:v})=><button key={v.product.sapArticle} type="button" data-pb-choice aria-pressed={v.product.sapArticle===variant.product.sapArticle} onClick={()=>setSelectedSap(v.product.sapArticle)} className={`min-h-11 max-w-full rounded-xl px-3 text-left text-xs font-black ${v.product.sapArticle===variant.product.sapArticle?"bg-blue-600 text-white":"bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"}`}><span className="block">{watchBandLabel(v)}</span><span className="block text-[10px]">{v.product.sapArticle}</span><span className="mt-0.5 block text-[10px]">{v.soh==null?"SOH belum terbaca":`SOH ${v.soh}`}</span></button>)}</div></div></>:<div className="mt-4"><p className="mb-2 text-[10px] font-black uppercase tracking-[.14em] text-slate-400">{item.lob==="AirPods"&&item.model==="AirPods 5"?"Varian Casing":item.lob==="Pencil"||item.lob==="Keyboard"?"Varian":"Warna"}</p><div className="flex gap-2 overflow-x-auto pb-1">{variants.map(({item:variantItem,variant:v})=>{const active=v.product.sapArticle===variant.product.sapArticle;return <button key={v.product.sapArticle} type="button" data-pb-choice aria-pressed={active} onClick={()=>setSelectedSap(v.product.sapArticle)} className={`min-h-11 shrink-0 rounded-xl px-3 text-left text-xs font-black ${active?"bg-blue-600 text-white":"bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"}`}><span className="block">{deviceVariantLabel(variantItem,v)}</span><span className={`mt-0.5 block text-[10px] ${active?"text-blue-100":"text-slate-400"}`}>{v.soh==null?"SOH belum terbaca":`SOH ${v.soh}`}</span></button>})}</div></div>}
    <div className="pb-stock-total mt-3"><div><p>Total Stok Type</p><small>{[item.model,watch?item.size:"",item.capacity,item.connectivity].filter(Boolean).join(" · ")}</small></div><div><strong>{totalStock.value}</strong><span className={totalStock.cls}>{totalStock.label}</span></div></div>
    <div className="pb-selected mt-2"><b>{[deviceVariantLabel(item,variant),watch?item.size:"",item.capacity,item.connectivity].filter(Boolean).join(" · ")}<small className="mt-0.5 block font-semibold text-slate-500">{variant.product.sapArticle}</small></b><span className={variantStock.cls}>{variant.soh==null?"Stok belum terbaca":`Stok ${variant.soh}`}</span></div>
    <div className="pb-price mt-4">{showPromo?<p className="mb-3 text-xs text-slate-500"><s>{money.format(p.normalPrice)}</s><b className="ml-2 text-emerald-600">Hemat {money.format(p.savingAmount)} ({p.discountPercentage.toFixed(1)}%)</b></p>:null}<QoalaBundleQuote price={meta.price} lob={item.lob}/></div>
    <button onClick={()=>onDetail({...choice,typeStock})} className="mt-4 flex min-h-12 w-full items-center justify-center gap-1 rounded-2xl bg-slate-950 text-sm font-black text-white dark:bg-white dark:text-slate-950">Lihat Detail <ChevronRight className="size-4"/></button>
  </section>;
}

export default function PromoBoardV9({enabled=true,surface="legacy",promoOnly=false,backHref="/",previewCatalog=false}:{enabled?:boolean;surface?:"legacy"|"cart"|"upload";promoOnly?:boolean;backHref?:string;previewCatalog?:boolean}={}){
  const uploadActive=useRef(false);
  const [accessoryBusy,setAccessoryBusy]=useState(false);
  const loadVersion=useRef(0);
  const[active,setActive]=useState<Snapshot|null>(()=>previewCatalog?demoPromoSnapshot:peekPromo<PromoResponse>(DEVICE_URL)?.active||null),[history,setHistory]=useState<HistorySnapshot[]>([]),[comparison,setComparison]=useState<PromoComparison|null>(null),[soh,setSoh]=useState<SohResponse>(()=>previewCatalog?demoPromoSoh:peekPromo<SohResponse>(STOCK_URL)||{rows:[]}),[accessoryProducts,setAccessoryProducts]=useState<AccessoryPriceProduct[]>([]);
  const[loading,setLoading]=useState(()=>!previewCatalog&&!peekPromo<PromoResponse>(DEVICE_URL)),[busy,setBusy]=useState(false),[error,setError]=useState(""),[sohWarning,setSohWarning]=useState(""),[adminReady,setAdminReady]=useState(false),[accessoryReady,setAccessoryReady]=useState(false);
  const[partial,setPartial]=useState<PartialUpload|null>(null);
  const[previewOnly,setPreviewOnly]=useState(false),[correction,setCorrection]=useState<{count:number;baseId:string}|null>(null);
  const[preview,setPreview]=useState<PromoParseResult|null>(null),[previewComparison,setPreviewComparison]=useState<PromoComparison|null>(null),[selectedFile,setSelectedFile]=useState<File|null>(null);
  const[identicalToActive,setIdenticalToActive]=useState(false),[showAllIssues,setShowAllIssues]=useState(false),[notice,setNotice]=useState("");
  const[lob,setLob]=useState("iPhone"),[model,setModel]=useState(""),[modelQuery,setModelQuery]=useState(""),[view,setView]=useState<ViewMode>(surface==="upload"?"manage":promoOnly?"promo":"pricelist"),[detail,setDetail]=useState<DetailChoice|null>(null),[changeScope,setChangeScope]=useState<"device"|"accessories">("device"),[historyScope,setHistoryScope]=useState<"device"|"accessories">("device"),[manageSection,setManageSection]=useState<"overview"|"changes"|"history"|"acc-upload">("overview"),[showUpdatePicker,setShowUpdatePicker]=useState(false);
  const [scanToolbar,setScanToolbar]=useState<HTMLDivElement|null>(null);
  const navigationBusy=busy||accessoryBusy;
  const nestedUpload=surface==="upload"&&manageSection!=="overview";
  useEffect(()=>{
    if(!showUpdatePicker||typeof document==="undefined")return;
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return()=>{document.body.style.overflow=previous};
  },[showUpdatePicker]);

  const openTab=(tab:ViewMode)=>{if(!previewCatalog&&tab==="accessories"){void activeAccessory().catch(()=>{});void loadAccessories().catch(()=>{});}setView(tab);};
  const deferredModelQuery=useDeferredValue(modelQuery);
  const load=useCallback(async(force=false)=>{if(previewCatalog)return;if(force){clearPromoCache();setAdminReady(false);setAccessoryReady(false);setStockReady(false)}const run=++loadVersion.current;setLoading(!peekPromo<PromoResponse>(DEVICE_URL));setError("");setSohWarning("");
    try{const p=await promoJson<PromoResponse>(DEVICE_URL);if(loadVersion.current===run)setActive(p.active||null)}catch(e){if(loadVersion.current===run){setActive(null);setError(e instanceof Error?e.message:"Gagal membaca pricelist.")}}finally{if(loadVersion.current===run)setLoading(false)}
  },[previewCatalog]);
  const [stockReady,setStockReady]=useState(()=>previewCatalog||Boolean(peekPromo<SohResponse>(STOCK_URL)));
  useEffect(()=>{if(previewCatalog||!enabled||loading||view!=="pricelist"||!active||stockReady)return;let alive=true;const timer=window.setTimeout(()=>{void promoJson<SohResponse>(STOCK_URL).then(s=>{if(alive){setSoh(s);setStockReady(true)}}).catch(e=>{if(alive)setSohWarning(e instanceof Error?e.message:"Stok belum berhasil diperbarui.")});},120);return()=>{alive=false;window.clearTimeout(timer)};},[active,loading,view,stockReady,enabled,previewCatalog]);
  useEffect(()=>{if(previewCatalog||view!=="manage"||(manageSection!=="changes"&&manageSection!=="history")||adminReady)return;let alive=true;void promoJson<PromoResponse>("/api/promo-board").then(p=>{if(!alive)return;setHistory(p.history||[]);setComparison(p.comparison||null);setAdminReady(true)}).catch(e=>{if(alive)setError(e instanceof Error?e.message:"Riwayat belum berhasil dimuat.")});return()=>{alive=false}},[view,manageSection,adminReady,previewCatalog]);
  useEffect(()=>{if(previewCatalog||accessoryReady||!(view==="promo"||(view==="pricelist"&&["AirPods","Pencil","Keyboard"].includes(lob))))return;let alive=true;void promoJson<AccessoryResponse>("/api/promo-board-accessories?view=first-party").then(a=>{if(!alive)return;setAccessoryProducts(a.active?.products||[]);setAccessoryReady(true)}).catch(e=>{if(alive)setSohWarning(e instanceof Error?e.message:"Harga aksesori Apple belum berhasil dimuat.")});return()=>{alive=false}},[lob,view,accessoryReady,previewCatalog]);
  useEffect(()=>{if(previewCatalog||!enabled)return;void load();return()=>{loadVersion.current++}},[load,enabled,previewCatalog]);
  const catalog=useMemo(()=>buildPromoCatalog(mergeFirstPartyAccessoryProducts(active?.products||[],accessoryProducts,soh.rows||[]),soh.rows||[]),[active,accessoryProducts,soh.rows]);
  const lobItems=useMemo(()=>catalog.filter(i=>i.lob===lob),[catalog,lob]);
  const allModels=useMemo(()=>Array.from(new Set(lobItems.map(i=>i.model))).sort((a,b)=>modelSort(lob,a,b)),[lobItems,lob]);
  const visibleModels=useMemo(()=>{const q=deferredModelQuery.trim().toLowerCase();if(!q)return allModels;const matched=new Set(lobItems.filter(i=>[i.model,i.capacity,i.chip,i.generation,i.size,i.connectivity,i.ram,i.configuration,...i.stockVariants.flatMap(v=>[v.color,v.product.sapArticle,v.product.sapDescription])].join(" ").toLowerCase().includes(q)).map(i=>i.model));return allModels.filter(m=>matched.has(m))},[allModels,lobItems,deferredModelQuery]);
  useEffect(()=>{if(allModels.length&&!allModels.includes(model))setModel(allModels[0]);if(!allModels.length)setModel("")},[allModels,model]);
  const selectedItems=useMemo(()=>lobItems.filter(i=>i.model===model&&visibleModels.includes(model)),[lobItems,model,visibleModels]);
  useEffect(()=>{if(visibleModels.length&&!visibleModels.includes(model))setModel(visibleModels[0])},[visibleModels,model]);
  const visibleChanges=useMemo(()=>comparison?.changes.filter(change=>change.type!=="UNCHANGED").slice(0,100)||[],[comparison]);
  const heldUpload=active?.warnings?.find(w=>/^\d+ SKU valid diproses;/.test(w));
  const clearPreview=()=>{setPartial(null);setPreviewOnly(false);setCorrection(null);setPreview(null);setPreviewComparison(null);setSelectedFile(null);setIdenticalToActive(false);setShowAllIssues(false);};
  const previewFile=async(file:File)=>{
    if(previewCatalog||uploadActive.current)return;
    if(!/\.xlsx?$/i.test(file.name)||file.size>8*1024*1024||!file.size){setError("Pilih file Excel .xlsx / .xls, maksimal 8 MB.");return}
    uploadActive.current=true;setBusy(true);setError("");setNotice("");setSelectedFile(file);setPartial(null);setPreviewOnly(false);setCorrection(null);setPreview(null);setPreviewComparison(null);setShowAllIssues(false);setIdenticalToActive(false);setShowUpdatePicker(false);
    try{
      const form=new FormData();form.append("file",file);form.append("mode","preview");
      const r=await fetch("/api/promo-board",{method:"POST",body:form,cache:"no-store"}),j=await r.json().catch(()=>({error:r.status===413?"File terlalu besar. Maksimal 8 MB.":r.status===401?"Sesi login berakhir. Silakan login kembali.":"Server belum merespons dengan benar. Coba periksa file lagi."})) as PreviewResponse;
      if(!r.ok||!j.preview)throw new Error(j.error||"Pricelist gagal dianalisa");
      setPreview(j.preview);setPartial(j.partial??null);setPreviewOnly(Boolean(j.previewOnly));setCorrection(j.correctedCount&&j.correctionBaseId?{count:j.correctedCount,baseId:j.correctionBaseId}:null);setPreviewComparison(j.comparison||null);setIdenticalToActive(Boolean(j.identicalToActive));
    }catch(e){setError(e instanceof Error?e.message:"Pricelist gagal dianalisa")}
    finally{uploadActive.current=false;setBusy(false)}
  };
  const activate=async()=>{
    if(uploadActive.current||!selectedFile||!preview||(preview.blockingErrors&&!partial)||identicalToActive||previewOnly)return;
    uploadActive.current=true;setBusy(true);setError("");setNotice("");
    try{
      const form=new FormData();form.append("file",selectedFile);form.append("mode","activate");if(correction)form.append("correctionBaseId",correction.baseId);if(partial){form.append("partial","valid-only");form.append("baseId",partial.baseId);}
      const r=await fetch("/api/promo-board",{method:"POST",body:form,cache:"no-store"}),j=await r.json().catch(()=>({error:"Status aktivasi belum terkonfirmasi. Muat ulang untuk memeriksa pricelist aktif sebelum mencoba lagi."})) as ActivateResponse&PreviewResponse&{active?:Snapshot};
      if(!r.ok){if(j.preview)setPreview(j.preview);if(r.status===409){setPartial(null);setCorrection(null);setPreviewOnly(true);}throw new Error(j.error||"Gagal mengaktifkan Pricelist")}
      if(j.active)setActive(j.active);clearPreview();setNotice(j.message||"Pricelist berhasil diaktifkan.");if(!j.noChange)await load(true);
    }catch(e){setError(e instanceof Error?e.message:"Gagal mengaktifkan Pricelist")}
    finally{uploadActive.current=false;setBusy(false)}
  };
  return <div data-pb-upload={surface==="upload"?true:undefined} className={`pb-page ${surface==="cart"?"pb-cart-surface":"min-h-[100dvh]"} bg-[#eef3f9] pb-[calc(28px+env(safe-area-inset-bottom))] text-slate-950 dark:bg-slate-900 dark:text-white`}><div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
    <header className={`pb-toolbar sticky top-0 z-30 -mx-4 border-b border-slate-200/80 bg-[#eef3f9]/95 px-4 pb-3 pt-[max(4px,env(safe-area-inset-top))] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95 ${view==="accessories"?"pb-toolbar-accessories":view==="pricelist"?"pb-toolbar-device":view==="promo"?"pb-toolbar-promo":""}`}>
      {surface!=="cart"?<div className="flex items-center justify-between gap-3">{nestedUpload?<button type="button" className="pb-upload-back inline-flex min-h-11 items-center gap-1 text-xs font-black text-slate-500" disabled={navigationBusy} aria-label="Kembali ke Upload Data" onClick={()=>setManageSection("overview")}><ArrowLeft className="size-4"/> Upload Data</button>:<a href={backHref} className="inline-flex min-h-11 items-center gap-1 text-xs font-black text-slate-500 pb-upload-back" aria-label={backHref.includes("section=kasir")?"Kembali ke Kasir":"Kembali ke Dashboard"} aria-disabled={navigationBusy||undefined} onClick={e=>{if(navigationBusy)e.preventDefault()}}><ArrowLeft className="size-4"/> {backHref.includes("section=kasir")?"Kasir":"Dashboard"}</a>}<div className="min-w-0 text-center"><p className="text-[10px] font-black uppercase tracking-[.14em] text-blue-600">DIGIMAP PIM 2</p><p className="text-xs font-bold text-slate-500">{surface==="upload"?"Upload Data":"Pricelist & Promo"}</p></div>{surface==="legacy"?<button disabled={busy} onClick={()=>{setView("manage");setManageSection("overview")}} aria-label="Manage Pricelist" className="grid size-11 place-items-center rounded-full bg-white shadow-sm dark:bg-slate-950"><MoreHorizontal className="size-5"/></button>:<span className="size-11"/>}</div>:null}
      {view!=="manage"&&!promoOnly?<><div className="mt-3 flex items-center gap-2"><div className="pb-tabs grid min-w-0 flex-1 grid-cols-3 rounded-2xl bg-slate-200/80 p-1 dark:bg-slate-800">{[["pricelist","Device"],["accessories","Accessories"],["promo","Promo"]].map(([key,label])=><button key={key} disabled={busy} aria-pressed={view===key} onClick={()=>openTab(key as ViewMode)} className={`min-h-10 rounded-xl text-xs font-black transition ${view===key?"bg-white text-blue-600 shadow-sm dark:bg-slate-950":"text-slate-500"}`}>{label}</button>)}</div>{view==="accessories"?<div ref={setScanToolbar} className="w-[68px] shrink-0" data-acc-scan-slot/>:null}</div>{view==="pricelist"&&active?.priceListDate?<p className="pb-device-date mt-2 text-right text-[10px] font-bold text-slate-500">Pricelist Device • Update {fmtDate(active.priceListDate)}</p>:null}</>:null}
    </header>
    {error?<div role="alert" className="mt-3 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-700"><XCircle className="size-5"/>{error}{view==="pricelist"&&!selectedFile?<button type="button" onClick={()=>void load(true)} className="shrink-0 underline">Coba lagi</button>:null}</div>:null}{notice?<div role="status" className="mt-3 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-700"><CheckCircle2 className="size-5"/>{notice}</div>:null}{sohWarning&&view==="pricelist"?<div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-700">{sohWarning}</div>:null}
    {surface==="legacy"&&heldUpload&&view==="pricelist"?<button type="button" className="mt-2 w-full text-right text-xs font-semibold text-slate-500" onClick={()=>{setView("manage");setManageSection("overview")}}>Catatan upload terakhir · Lihat detail</button>:null}
    {heldUpload&&view==="manage"&&manageSection==="overview"?<details className="pb-upload-warning mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-950"><summary>Catatan upload terakhir · {active?.totalSku||0} SKU aktif</summary><p className="mt-2">{heldUpload} Ini adalah hasil pemeriksaan file sebelumnya, bukan status kegagalan memuat harga.</p><ul className="mt-2 list-disc pl-4">{active?.warnings?.filter(w=>w!==heldUpload).map((w,i)=><li key={i}>{w}</li>)}</ul></details>:null}
    {view==="accessories"?<PromoBoardAccessories mode="catalog" enabled={enabled&&!previewCatalog} demoSnapshot={previewCatalog?demoAccessorySnapshot:undefined} scanToolbar={scanToolbar}/>:view==="promo"?<PromoBoardPromoList catalog={catalog}/>:view==="pricelist"?<>
      <section className="pb-filters mt-4 rounded-3xl border bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-950"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"/><input value={modelQuery} onChange={e=>setModelQuery(e.target.value)} aria-label="Cari device" placeholder="Cari model, warna, atau kode SAP" className="h-12 w-full rounded-2xl border bg-transparent pl-10 pr-4 text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-200"/></div><div className="mt-3 flex gap-2 overflow-x-auto pb-1">{LOB_ORDER.map(x=><button key={x} type="button" data-pb-choice aria-pressed={lob===x} onClick={()=>{setLob(x);setModel("");setModelQuery("")}} className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-black ${lob===x?"bg-slate-950 text-white dark:bg-white dark:text-slate-950":"bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"}`}>{lobLabel[x]}</button>)}</div><div className="pb-model-select"><label htmlFor="pb-model">Model</label><select id="pb-model" value={visibleModels.includes(model)?model:""} onChange={event=>setModel(event.target.value)}><option value="" disabled>{visibleModels.length?"Pilih model":"Tidak ada model yang cocok"}</option>{visibleModels.map(m=><option key={m} value={m}>{m}</option>)}</select></div></section>
      <div className="mt-3 text-xs font-bold text-slate-500">{model?`${lobLabel[lob]} • ${model}`:"Pilih tipe untuk melihat harga"}{soh.updated?` • SOH ${soh.updated}`:""}</div>{loading?<div className="mt-4 rounded-3xl border bg-white p-8 text-center text-sm text-slate-400 dark:bg-slate-950">Memuat pricelist...</div>:selectedItems.length?<ProductTicket key={`${lob}-${model}`} items={selectedItems} onDetail={setDetail}/>:<div className="mt-4 rounded-3xl border border-dashed p-8 text-center text-sm text-slate-400">{error?"Harga belum bisa dimuat. Tekan Coba lagi.":modelQuery?"Tidak ada produk yang cocok. Coba model, warna, atau kode SAP lain.":`Belum ada data ${lobLabel[lob]} pada pricelist aktif.`}</div>}
    </>:<section className="mt-4">
      <div className="flex items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.14em] text-blue-600">TEAM M238</p><h1 className="text-2xl font-black">{surface==="upload"?"Upload Data":"Kelola Pricelist"}</h1></div>{surface==="legacy"?<button disabled={busy} onClick={()=>setView("pricelist")} className="min-h-10 rounded-xl border bg-white px-3 text-xs font-black dark:bg-slate-950">Kembali</button>:null}</div>{surface==="upload"?<p className="mt-2 text-sm text-slate-500">Pilih file → Cek perubahan → Aktifkan harga jual. Data Master tetap terpisah.</p>:null}
      {manageSection==="overview"?<><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-3xl border bg-white p-4 shadow-sm dark:bg-slate-950"><p className="text-xs font-black uppercase text-slate-400">Device</p><p className="mt-1 text-lg font-black">{fmtDate(active?.priceListDate)}</p><p className="mt-1 text-xs text-slate-500">{active?.totalSku||0} SKU</p><button disabled={busy} onClick={()=>setShowUpdatePicker(true)} className="mt-4 min-h-11 w-full rounded-xl bg-blue-600 text-xs font-black text-white">{surface==="upload"?"Upload Pricelist Device":"Update Device Pricelist"}</button></div><div className="rounded-3xl border bg-white p-4 shadow-sm dark:bg-slate-950"><p className="text-xs font-black uppercase text-slate-400">Accessories</p><p className="mt-1 text-sm font-bold text-slate-500">Pilih file dan periksa harga sebelum aktivasi.</p><button disabled={busy} onClick={()=>{clearPreview();setError("");setNotice("");setManageSection("acc-upload")}} className="mt-4 min-h-11 w-full rounded-xl border border-blue-200 bg-blue-50 text-xs font-black text-blue-700">{surface==="upload"?"Upload Pricelist ACC":"Update Accessories Pricelist"}</button></div></div><div className="mt-3 grid grid-cols-2 gap-2"><button onClick={()=>setManageSection("changes")} className="min-h-12 rounded-2xl border bg-white text-sm font-black dark:bg-slate-950">Perubahan Harga</button><button onClick={()=>setManageSection("history")} className="min-h-12 rounded-2xl border bg-white text-sm font-black dark:bg-slate-950">Riwayat Upload</button></div></>:manageSection==="acc-upload"?<PromoBoardAccessories mode="upload" onBack={()=>setManageSection("overview")} onBusyChange={setAccessoryBusy}/>:manageSection==="changes"?<><div className="mt-4 flex rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800"><button onClick={()=>setChangeScope("device")} className={`min-h-10 flex-1 rounded-xl text-xs font-black ${changeScope==="device"?"bg-white shadow-sm dark:bg-slate-950":"text-slate-500"}`}>Device</button><button onClick={()=>setChangeScope("accessories")} className={`min-h-10 flex-1 rounded-xl text-xs font-black ${changeScope==="accessories"?"bg-white shadow-sm dark:bg-slate-950":"text-slate-500"}`}>Accessories</button></div>{changeScope==="accessories"?<PromoBoardAccessories mode="changes"/>:<div className="mt-3 space-y-2">{visibleChanges.length?visibleChanges.map(c=><div key={`${c.type}-${c.sapArticle}`} className="rounded-2xl border bg-white p-4 text-sm dark:bg-slate-950"><b>{c.description}</b><p className="mt-1 text-xs text-slate-400">{c.sapArticle}</p><span className="mt-2 inline-block rounded-full bg-slate-100 px-2 py-1 text-[10px] font-black dark:bg-slate-900">{c.type}</span></div>):<div className="rounded-3xl border border-dashed p-8 text-center text-sm text-slate-400">Belum ada data perubahan.</div>}</div>}<button onClick={()=>setManageSection("overview")} className="mt-4 min-h-11 w-full rounded-xl border bg-white text-xs font-black">Kembali ke Manage</button></>:<><div className="mt-4 flex rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800"><button onClick={()=>setHistoryScope("device")} className={`min-h-10 flex-1 rounded-xl text-xs font-black ${historyScope==="device"?"bg-white shadow-sm dark:bg-slate-950":"text-slate-500"}`}>Device</button><button onClick={()=>setHistoryScope("accessories")} className={`min-h-10 flex-1 rounded-xl text-xs font-black ${historyScope==="accessories"?"bg-white shadow-sm dark:bg-slate-950":"text-slate-500"}`}>Accessories</button></div>{historyScope==="accessories"?<PromoBoardAccessories mode="history"/>:<div className="mt-3 space-y-2">{history.length?history.map(h=><div key={h.id||h.fileName} className="rounded-2xl border bg-white p-4 dark:bg-slate-950"><div className="flex justify-between gap-3"><div><b>{fmtDate(h.priceListDate)}</b><p className="mt-1 text-xs text-slate-500">{h.fileName}</p></div><b>{h.totalSku} SKU</b></div></div>):<div className="rounded-3xl border border-dashed p-8 text-center text-sm text-slate-400">Belum ada riwayat.</div>}</div>}<button onClick={()=>setManageSection("overview")} className="mt-4 min-h-11 w-full rounded-xl border bg-white text-xs font-black">Kembali ke Manage</button></>}
    </section>}
    {view==="manage"&&manageSection==="overview"&&preview?<section className="mt-4 rounded-3xl border border-blue-200 bg-white p-4 shadow-sm dark:bg-slate-950"><p className="text-xs font-black uppercase tracking-[.14em] text-blue-600">Preview Pricelist Device</p><h2 className="mt-1 font-black">{preview.fileName}</h2><p className="mt-1 text-xs text-slate-500">{preview.totalSku} SKU • {fmtDate(preview.priceListDate)} • {preview.issues.filter(issue=>issue.severity!=="INFO").length} perlu diperiksa</p>{identicalToActive?<div className="mt-3 rounded-2xl border border-blue-200 bg-blue-50 p-3 text-xs font-bold text-blue-700">Pricelist ini sama dengan data aktif. Tidak ada perubahan yang perlu disimpan.</div>:null}{previewComparison?<div className="mt-3 grid grid-cols-2 gap-2">{[["Harga Turun",previewComparison.counts.PROMO_PRICE_DOWN],["Harga Naik",previewComparison.counts.PROMO_PRICE_UP],["Promo Baru",previewComparison.counts.NEW_PROMO+previewComparison.counts.NEW_PRODUCT],["Promo Berakhir",previewComparison.counts.PROMO_ENDED+previewComparison.counts.REMOVED_PRODUCT]].map(([label,value])=><div key={String(label)} className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-black uppercase text-slate-400">{label}</p><p className="mt-1 text-xl font-black">{value}</p></div>)}</div>:null}{preview.issues.filter(issue=>issue.severity!=="INFO").length?<div className="pb-upload-issues"><h3>{preview.blockingErrors?`${preview.blockingErrors} masalah ditemukan di file`:"Catatan pemeriksaan"}</h3>{preview.issues.filter(issue=>preview.blockingErrors?issue.severity==="BLOCKING":issue.severity!=="INFO").slice(0,showAllIssues?100:5).map((issue,index)=><article key={`${issue.row}-${index}`}><strong>Baris {issue.row} · {issue.sapArticle}</strong><p>{issue.productName}</p><p>{issue.reason}</p>{issue.value?<small>{issue.value}</small>:null}</article>)}{preview.issues.filter(issue=>preview.blockingErrors?issue.severity==="BLOCKING":issue.severity!=="INFO").length>5?<button type="button" onClick={()=>setShowAllIssues(value=>!value)}>{showAllIssues?"Ringkas catatan":"Lihat catatan lainnya"}</button>:null}</div>:null}{correction?<p className="mt-3 rounded-xl bg-blue-50 p-3 text-xs font-bold text-blue-800">{correction.count} SKU: tahun akhir promo dikoreksi mengikuti periode terverifikasi untuk SAP yang sama. Periksa catatan sebelum aktivasi.</p>:null}{previewOnly?<p className="mt-3 text-xs text-slate-500">Versi uji hanya untuk pemeriksaan file. Aktivasi tersedia di dashboard produksi.</p>:null}{partial?<p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-950">{partial.valid} SKU valid bisa diproses. {partial.kept} SKU tetap pakai data lama, {partial.skipped} SKU baru dilewati. SKU lain yang tidak ada di file tidak dihapus.</p>:null}<div className="mt-3 flex gap-2"><button disabled={busy} onClick={clearPreview} className="min-h-11 flex-1 rounded-xl border text-sm font-black">Batal</button><button disabled={busy||previewOnly||Boolean(preview.blockingErrors&&!partial)||identicalToActive} onClick={()=>void activate()} className="min-h-11 flex-1 rounded-xl bg-emerald-600 text-sm font-black text-white disabled:opacity-40">{busy?"Menyimpan…":identicalToActive?"Tidak Ada Perubahan":partial?"Aktifkan yang valid":preview.blockingErrors?"Periksa Data":correction?"Aktifkan dengan koreksi":"Aktifkan"}</button></div></section>:null}
    {busy?<p role="status" className="pb-upload-status">{preview?"Menyimpan pricelist…":"Membaca dan memeriksa pricelist…"} Tunggu hingga selesai.</p>:null}
    {selectedFile&&!preview&&!busy?<div className="pb-retry"><strong>{selectedFile.name}</strong><button type="button" onClick={()=>void previewFile(selectedFile)}>Coba periksa lagi</button></div>:null}
  </div>{showUpdatePicker?<div className="pb-upload-layer fixed inset-0 z-[10030] flex items-end justify-center bg-slate-950/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Upload Pricelist Device" onClick={()=>!busy&&setShowUpdatePicker(false)}><div className="pb-upload-sheet w-full rounded-t-[24px] bg-white p-5 dark:bg-slate-950 sm:max-w-lg sm:rounded-3xl" onClick={e=>e.stopPropagation()}><div className="flex items-center justify-between gap-3"><h3 className="text-xl font-bold">Upload Pricelist Device</h3><button type="button" aria-label="Tutup upload" className="pb-upload-close" disabled={busy} onClick={()=>setShowUpdatePicker(false)}><X size={20}/></button></div><p className="mt-2 text-sm text-slate-500">Pilih Excel, periksa hasilnya, lalu aktifkan harga terbaru.</p><label className="pb-file-label" htmlFor="pb-device-file">Pilih file Excel (.xlsx / .xls)</label><input id="pb-device-file" type="file" accept=".xlsx,.xls" disabled={busy} aria-label="Pilih file pricelist Device" onChange={event=>{const file=event.target.files?.[0];if(file)void previewFile(file)}}/>{error?<p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>:null}<p className="mt-3 text-xs text-slate-500">Maksimal 8 MB. Pricelist aktif tetap digunakan sampai file baru diaktifkan.</p></div></div>:null}{detail?<DetailSheet choice={detail} onClose={()=>setDetail(null)}/>:null}</div>;
}
