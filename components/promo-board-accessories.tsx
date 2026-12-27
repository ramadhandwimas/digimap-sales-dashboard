"use client";
/* eslint-disable react-hooks/set-state-in-effect */
import {useDeferredValue,useEffect,useMemo,useRef,useState} from "react";
import {ArrowDownUp,Check,ChevronDown,Clipboard,Keyboard,ScanBarcode,Search,SlidersHorizontal,Tag,X} from "lucide-react";
import {accessoryManifest,accessorySnapshot,activeAccessory,peekActiveAccessory} from "@/lib/promo-board-accessory-client";
import {clearPromoCache,promoJson} from "@/lib/promo-board-client";
import {createPortal} from "react-dom";
import {createPosFrameGate,createPosKeyboardBuffer,posScanCrop} from "@/lib/accessory-pos-scan";
import posStyles from "./accessory-pos-scan.module.css";
import {barcodeKey,buildAccessoryBarcodeLookup,expandUpce,isRetailBarcode,type AccessoryBarcodeSuggestion} from "@/lib/accessory-barcode-match";
import type {AccessoryComparison,AccessoryParseResult,AccessoryPriceProduct} from "@/lib/promo-board-accessory";

type Product=AccessoryPriceProduct&{brandCode?:string};
type Audit={totalSku:number;totalBrand:number;totalSupplier:number;brandChanged:number;supplierChanged:number;unmappedSupplier:number;duplicateSku:number;masterConflicts:string[];mappingProblems:string[]};
type Stored=Omit<AccessoryParseResult,"products">&{products:Product[];id?:string;uploadedAt?:string;audit?:Audit};
type History={id?:string;uploadedAt?:string;fileName:string;priceListDate:string|null;totalRows:number;totalSku:number;totalBrand:number;totalCategory:number;warnings:string[]};
import type {PartialUpload} from "@/lib/promo-partial-upload";
type PreviewResponse={partial?:PartialUpload;preview?:AccessoryParseResult;comparison?:AccessoryComparison;identicalToActive?:boolean;previewOnly?:boolean;error?:string;message?:string};
type PickerKind="supplier"|"brand"|"category";
type SortKind="name-asc"|"name-desc"|"price-asc"|"price-desc"|"brand";

const money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const norm=(v:unknown)=>String(v??"").trim().toLowerCase();
const dateLabel=(v:string|null|undefined)=>{if(!v)return"-";const d=new Date(`${v}T00:00:00+07:00`);return Number.isNaN(d.getTime())?v:new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric"}).format(d)};
const priceMeta=(p:Product)=>{const candidates=[p.referenceSrp,p.currentSrpCash].filter(v=>Number.isFinite(v)&&v>0);const normal=candidates.length?Math.max(...candidates):p.activePrice;const promo=p.activePrice>0&&p.activePrice===p.repricingCash&&normal>0&&p.repricingCash<normal?p.repricingCash:0;const active=p.activePrice||0;const saving=promo?normal-promo:0;const discount=promo&&normal?Math.round((saving/normal)*100):0;return{normal,promo,active,saving,discount,hasPromo:Boolean(promo&&saving>0)}};
const changeLabel=(type:string)=>({NEW_SKU:"PRODUK BARU",REMOVED_SKU:"PRODUK DIHAPUS",PRICE_DOWN:"HARGA TURUN",PRICE_UP:"HARGA NAIK",REMARKS_CHANGED:"REMARKS BERUBAH",BR_ZOUT_CHANGED:"BR / ZOUT BERUBAH"}[type]||type);

function CopyButton({value}:{value:string}){const[ok,setOk]=useState(false);return <button className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0b63f6] px-4 text-xs font-black text-white" onClick={async()=>{try{await navigator.clipboard.writeText(value);setOk(true);setTimeout(()=>setOk(false),1200)}catch{setOk(false)}}}>{ok?<Check className="size-4"/>:<Clipboard className="size-4"/>}{ok?"Tersalin":"Copy SAP"}</button>}
function Detail({item,onClose}:{item:Product;onClose:()=>void}){const pm=priceMeta(item);useEffect(()=>{const before=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=before}},[]);return <div className="fixed inset-0 z-[10060] flex items-end justify-center bg-slate-950/45 backdrop-blur-[2px]" onClick={onClose}><div className="max-h-[88dvh] w-full overflow-y-auto rounded-t-[30px] bg-white px-5 pb-[calc(28px+env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:max-w-lg sm:rounded-[30px]" onClick={e=>e.stopPropagation()}><div className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-[#dfe6ef]"/><div className="flex justify-between gap-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-[11px] font-black uppercase tracking-[.12em] text-[#0b63f6]">{item.brand}</p>{pm.hasPromo?<span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-black text-emerald-700">-{pm.discount}% PROMO</span>:null}</div><h3 className="mt-1 text-lg font-black leading-snug text-[#172238]">{item.sapDescription}</h3>{pm.hasPromo?<div className="mt-4"><p className="text-xs font-bold text-[#8a98aa] line-through">{money.format(pm.normal)}</p><p className="text-[28px] font-black tracking-[-.03em] text-[#0b63f6]">{money.format(pm.promo)}</p><p className="mt-1 text-xs font-black text-emerald-600">Hemat {money.format(pm.saving)} ({pm.discount}%)</p></div>:<p className="mt-4 text-[28px] font-black tracking-[-.03em] text-[#172238]">{pm.active?money.format(pm.active):"-"}</p>}</div><button onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f1f5f9]"><X className="size-5"/></button></div><div className="mt-5 border-t border-[#e7edf4] pt-4"><p className="text-[10px] font-black uppercase tracking-[.12em] text-[#63748b]">SAP Article</p><div className="mt-1 flex items-center justify-between gap-3"><p className="break-all text-sm font-black text-[#172238]">{item.sapArticle}</p><CopyButton value={item.sapArticle}/></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-[#f6f8fb] p-3"><p className="text-[10px] font-black uppercase text-[#63748b]">Category</p><p className="mt-1 text-sm font-bold">{item.category||"-"}</p></div><div className="rounded-2xl bg-[#f6f8fb] p-3"><p className="text-[10px] font-black uppercase text-[#63748b]">Supplier</p><p className="mt-1 text-sm font-bold">{item.supplier||"Supplier belum ter-mapping"}</p></div></div>{pm.hasPromo&&item.remarks?<div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3"><p className="text-[10px] font-black uppercase text-emerald-700">Promo / Remarks</p><p className="mt-1 text-xs font-semibold leading-5 text-emerald-900">{item.remarks}</p>{item.brZout?<p className="mt-2 text-[11px] font-bold text-emerald-700">BR / ZOUT: {item.brZout}</p>:null}</div>:null}</div></div></div>}

function BarcodeLinkSheet({barcode,query,products,saving,error,onQuery,onChoose,onCancel}:{barcode:string;query:string;products:Product[];saving:boolean;error:string;onQuery:(value:string)=>void;onChoose:(product:Product)=>void;onCancel:()=>void}){
 return <div className="absolute inset-0 z-40 flex items-end bg-black/50" onClick={onCancel}><div className="flex max-h-[78dvh] w-full flex-col rounded-t-[30px] bg-white px-4 pb-[calc(18px+env(safe-area-inset-bottom))] pt-3 text-slate-950 shadow-2xl" onClick={event=>event.stopPropagation()}><div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-200"/><div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-black uppercase tracking-[.1em] text-blue-600">UPC TERBACA</p><h3 className="mt-1 break-all text-lg font-black">{barcode}</h3><p className="mt-1 text-xs font-semibold leading-5 text-slate-500">Belum ada kecocokan pasti. Cocokkan nama, varian, dan SAP dengan kemasan. Memilih produk akan menyimpan pasangan barcode–SAP.</p>{error?<p role="alert" className="mt-1 text-xs font-semibold text-rose-700">{error}</p>:null}</div><button onClick={onCancel} className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-100"><X className="size-5"/></button></div><div className="relative mt-4"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"/><input autoFocus value={query} onChange={event=>onQuery(event.target.value)} placeholder="Cari nama, brand, atau SAP Article" className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm font-bold outline-none focus:border-blue-500"/></div><div className="mt-2 min-h-0 flex-1 overflow-y-auto">{products.length?products.map(product=><button disabled={saving} key={product.sapArticle} onClick={()=>onChoose(product)} className="flex min-h-[72px] w-full items-center justify-between gap-3 border-b border-slate-100 py-3 text-left disabled:opacity-50"><span className="min-w-0"><b className="block text-sm leading-5">{product.sapDescription}</b><span className="mt-1 block break-all text-[11px] font-semibold text-slate-500">{product.brand} · SAP {product.sapArticle}</span></span><b className="shrink-0 text-xs text-blue-600">{priceMeta(product).active?money.format(priceMeta(product).active):"—"}</b></button>):<p className="py-8 text-center text-sm font-bold text-slate-500">Ketik minimal 2 karakter nama atau SAP Article untuk cari produk.</p>}</div></div></div>
}

function BarcodeScanner({products,aliases,sourceDate,initialAudio,onLearn,onFound,onClose}:{sourceDate:string|null;initialAudio:AudioContext|null;products:Product[];aliases:Record<string,string>;onLearn:(barcode:string,product:Product)=>Promise<void>;onFound:(product:Product)=>void;onClose:()=>void}){
 const lookup=useMemo(()=>buildAccessoryBarcodeLookup(products,aliases),[products,aliases]),lookupRef=useRef(lookup);
 useEffect(()=>{lookupRef.current=lookup},[lookup]);
 const videoRef=useRef<HTMLVideoElement>(null),cameraRef=useRef<HTMLDivElement>(null),shellRef=useRef<HTMLDivElement>(null);
 const streamRef=useRef<MediaStream|null>(null),audioRef=useRef<AudioContext|null>(initialAudio),gateRef=useRef(createPosFrameGate()),wedgeRef=useRef(createPosKeyboardBuffer());
 const pausedRef=useRef(false),sayRef=useRef<(raw:string)=>void>(()=>{});
 const[status,setStatus]=useState("Menyiapkan kamera…"),[ready,setReady]=useState(false),[cameraAttempt,setCameraAttempt]=useState(0),[torchAvailable,setTorchAvailable]=useState(false),[torch,setTorch]=useState(false);
 const[linkCode,setLinkCode]=useState(""),[linkQuery,setLinkQuery]=useState(""),[savingLink,setSavingLink]=useState(false),[linkError,setLinkError]=useState("");
 const[manual,setManual]=useState(""),[manualOpen,setManualOpen]=useState(false);
 const[result,setResult]=useState<{code:string;item?:Product;ambiguous?:boolean;suggestions?:AccessoryBarcodeSuggestion<Product>[]}|null>(null),[history,setHistory]=useState<Array<{code:string;item:Product}>>([]);
 useEffect(()=>{pausedRef.current=manualOpen||Boolean(linkCode);wedgeRef.current.reset()},[manualOpen,linkCode]);
 const primeAudio=()=>{try{const context=audioRef.current??new AudioContext();audioRef.current=context;void context.resume().catch(()=>{});}catch{/* Use visual feedback when browser audio is unavailable. */}};
 const confirm=(item:Product,code:string)=>{
  setResult({code,item});setHistory(previous=>[{code,item},...previous].slice(0,4));navigator.vibrate?.(40);
  try{const audio=audioRef.current;if(audio?.state==="running"){const oscillator=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;oscillator.frequency.value=950;gain.gain.setValueAtTime(.07,now);gain.gain.exponentialRampToValueAtTime(.001,now+.09);oscillator.connect(gain);gain.connect(audio.destination);oscillator.start(now);oscillator.stop(now+.10)}}catch{/* visual feedback remains */}
 };
 const look=(raw:string)=>{
  const code=barcodeKey(raw);if(!code)return;
  const {product,ambiguous,suggestions}=lookupRef.current(code);
  if(product){confirm(product,code);return}
  setResult({code,ambiguous,suggestions});
 };
 useEffect(()=>{sayRef.current=look;});
 // If a code was read while the shared barcode map was still loading,
 // retry that same result as soon as its mapping arrives.
 useEffect(()=>{
  if(!result||result.item||manualOpen||linkCode)return;
  const match=lookup(result.code);
  if(match.product)confirm(match.product,result.code);
  else setResult({code:result.code,ambiguous:match.ambiguous,suggestions:match.suggestions});
 },[lookup]);

 useEffect(()=>{
  const before=document.body.style.overflow,previousFocus=document.activeElement;
  document.body.style.overflow="hidden";shellRef.current?.focus();
  const key=(event:KeyboardEvent)=>{
   if(event.key==="Escape"&&!pausedRef.current){onClose();return}
   if(pausedRef.current||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.repeat)return;
   const target=event.target;if(target instanceof HTMLElement&&target.closest("input,textarea,[contenteditable=true],select"))return;
   const code=wedgeRef.current.push(event.key,performance.now());
   if(code){event.preventDefault();sayRef.current(code);}
  };
  window.addEventListener("keydown",key,true);
  return()=>{document.body.style.overflow=before;window.removeEventListener("keydown",key,true);if(previousFocus instanceof HTMLElement)previousFocus.focus();void audioRef.current?.close().catch(()=>{});audioRef.current=null;};
 },[]);
 useEffect(()=>{
  let cancelled=false,timer:number|undefined;
  const off=()=>{if(timer!==undefined)window.clearTimeout(timer);streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;};
  setStatus("Menyiapkan kamera…");setReady(false);setTorchAvailable(false);setTorch(false);
  const start=async()=>{
   try{
    if(!navigator.mediaDevices?.getUserMedia)throw new Error("Kamera tidak didukung di browser ini.");
    const video=videoRef.current;if(!video)return;video.playsInline=true;video.setAttribute("webkit-playsinline","");video.muted=true;
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}}});
    if(cancelled){stream.getTracks().forEach(track=>track.stop());return}
    streamRef.current=stream;video.srcObject=stream;await video.play();
    const track=stream.getVideoTracks()[0], cap=track?.getCapabilities?.() as (MediaTrackCapabilities & {torch?:boolean;focusMode?:string[]})|undefined;
    if(cap?.focusMode?.includes("continuous"))void track.applyConstraints({advanced:[{focusMode:"continuous"} as MediaTrackConstraintSet]}).catch(()=>{});
    const[{BrowserMultiFormatOneDReader},{BarcodeFormat,DecodeHintType}]=await Promise.all([import("@zxing/browser"),import("@zxing/library")]);
    if(cancelled)return;
    const hints=new Map();hints.set(DecodeHintType.POSSIBLE_FORMATS,[BarcodeFormat.EAN_13,BarcodeFormat.EAN_8,BarcodeFormat.UPC_A,BarcodeFormat.UPC_E,BarcodeFormat.CODE_128,BarcodeFormat.CODE_39]);hints.set(DecodeHintType.TRY_HARDER,true);
    const reader=new BrowserMultiFormatOneDReader(hints),canvas=document.createElement("canvas"),context=canvas.getContext("2d",{willReadFrequently:true});
    if(!context)throw new Error("Pembaca kamera tidak tersedia.");
    setTorchAvailable(Boolean(cap?.torch));setReady(true);setStatus("Posisikan satu barcode melintang di garis.");
    const frame=()=>{
     if(cancelled)return;
     if(!pausedRef.current&&!document.hidden&&video.readyState>=2){
      const camera=cameraRef.current;
      const crop=camera&&posScanCrop(video.videoWidth,video.videoHeight,camera.clientWidth,camera.clientHeight);
      if(crop){
       const ratio=Math.min(1,960/crop.width),width=Math.ceil(crop.width*ratio),height=Math.ceil(crop.height*ratio);
       if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
       try{
        context.drawImage(video,crop.x,crop.y,crop.width,crop.height,0,0,width,height);
        const scan=reader.decodeFromCanvas(canvas);
        const code=barcodeKey(scan.getBarcodeFormat()===BarcodeFormat.UPC_E?expandUpce(scan.getText()):scan.getText());
        if(gateRef.current.accept(code,performance.now()))sayRef.current(code);
       }catch{/* A frame without a readable barcode is normal. */}
      }
     }
     timer=window.setTimeout(frame,120);
    };frame();
   }catch(error){if(!cancelled){off();setStatus(error instanceof Error&&/permission|denied|notallowed/i.test(error.message)?"Akses kamera ditolak. Izinkan di browser atau ketik kode.":"Kamera belum bisa dibuka. Coba kamera lagi atau ketik kode.");}}
  };void start();
  return()=>{cancelled=true;off();};
 },[cameraAttempt]);
 const changeTorch=async()=>{const track=streamRef.current?.getVideoTracks()[0];if(!track)return;try{await track.applyConstraints({advanced:[{torch:!torch} as MediaTrackConstraintSet]});setTorch(!torch)}catch{setStatus("Lampu kamera tidak bisa diaktifkan di browser ini.")}};
 const submit=(event:React.FormEvent)=>{
  event.preventDefault();if(!manual.trim())return;look(manual);setManual("");setManualOpen(false);
 };
 const cancelLink=()=>{setLinkCode("");setLinkQuery("");setLinkError("");};
 const learn=async(item:Product)=>{
  if(!isRetailBarcode(linkCode)||savingLink)return;
  setSavingLink(true);setLinkError("");
  try{await onLearn(linkCode,item);confirm(item,linkCode);cancelLink();}
  catch(error){setLinkError(error instanceof Error?error.message:"Barcode belum tersimpan.")}
  finally{setSavingLink(false);}
 };
 const linkProducts=useMemo(()=>{const query=norm(linkQuery);return query.length<2?[]:products.filter(p=>[p.sapArticle,p.articleMapemall,p.brand,p.sapDescription].some(v=>norm(v).includes(query))).slice(0,45)},[products,linkQuery]);
 const current=result?.item,pm=current?priceMeta(current):null;
 return createPortal(<div className={posStyles.overlay} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section ref={shellRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Scan harga aksesori" className={posStyles.shell} onPointerDown={primeAudio} onKeyDown={primeAudio}>
   <header className={posStyles.header}><div><p className="text-[10px] font-black uppercase tracking-[.13em] text-blue-700">Pricelist Accessories</p><h2 className="text-xl font-black">Scan Harga</h2></div><button onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full bg-white" aria-label="Tutup scanner"><X className="size-5"/></button></header>
   <div ref={cameraRef} className={posStyles.camera}>
    <video ref={videoRef} muted autoPlay playsInline aria-label="Kamera pemindai barcode" className={posStyles.video}/>
    <div className={posStyles.guide} data-matched={Boolean(current)} aria-hidden="true"/><span className={posStyles.badge}>{ready?"KAMERA AKTIF":"SCANNER"}</span>
   </div>
   <div className={posStyles.layoutRow}><p role="status" className="text-xs font-bold text-slate-600">{status}</p>{torchAvailable?<button className="rounded-lg bg-white px-3 py-2 text-xs font-bold" onClick={()=>void changeTorch()} aria-pressed={torch}>{torch?"Matikan lampu":"Lampu"}</button>:null}</div>
   <div className={posStyles.result} aria-live="polite">
    {!result?<><p className="text-sm font-black">Siap mencari harga</p><p className="mt-1 text-xs text-slate-600">Scan produk pertama. Hasil muncul otomatis di sini.</p></>:current&&pm?<><div className={posStyles.layoutRow}><span className="text-[10px] font-black uppercase text-emerald-700">✓ Terbaca • {result.code}</span><span className="text-[10px] font-bold text-slate-600">{sourceDate?dateLabel(sourceDate):"Tanggal harga tidak tersedia"}</span></div><p className="mt-1 text-sm font-black">{current.sapDescription}</p><p className="mt-1 text-[11px] font-semibold text-slate-600">SAP {current.sapArticle} · {current.brand}</p><div className={posStyles.layoutRow}><p className="mt-1 text-xl font-black text-blue-700">{pm.active?money.format(pm.active):"Harga belum tersedia"}</p><button onClick={()=>onFound(current)} className="min-h-10 rounded-xl bg-slate-100 px-3 text-xs font-bold">Detail</button></div><p className="mt-1 text-[11px] text-slate-600">Angkat barang ini, lalu arahkan barcode barang berikutnya.</p></>:<><p className="text-sm font-black text-amber-800">{result.ambiguous?"Kode cocok ke beberapa produk":"Kode belum ditemukan"}</p><p className="mt-1 text-xs font-semibold text-slate-600">{result.code} · Coba label SAP atau kode model kemasan. Untuk UPC baru, hubungkan sekali ke artikel yang sesuai.</p>{result.suggestions?.length?<div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2"><p className="px-1 text-xs font-black text-amber-900">{result.ambiguous?"Pilihan produk":"Produk dengan kode mirip"}</p><p className="px-1 text-[11px] text-slate-700">Cocokkan nama, warna, dan SAP di kemasan. Ini saran, bukan hasil scan pasti.</p>{result.suggestions.map(({product,reason},i)=><div key={product.sapArticle+"-"+i} className="mt-1 rounded-lg bg-white px-2 py-1.5"><button type="button" onClick={()=>onFound(product)} className="block min-h-11 w-full text-left"><strong className="block text-xs">{product.sapDescription}</strong><span className="block break-all text-[11px] text-slate-700">{product.brand} · SAP {product.sapArticle}</span><span className="block text-[10px] font-bold text-blue-700">{reason} · Cek detail</span></button>{!result.ambiguous&&isRetailBarcode(result.code)?<button type="button" onClick={()=>{setLinkQuery(product.sapArticle);setLinkCode(result.code)}} className="mt-1 min-h-9 rounded-lg bg-blue-50 px-2 text-xs font-bold text-blue-700">Cocokkan &amp; simpan barcode</button>:null}</div>)}</div>:null}{!result.ambiguous&&isRetailBarcode(result.code)?<button onClick={()=>setLinkCode(result.code)} className="mt-2 min-h-10 rounded-lg bg-slate-100 px-3 text-xs font-bold">Hubungkan ke produk</button>:null}</>}
   </div>
   <div className={posStyles.layoutRow}><button aria-expanded={manualOpen} onClick={()=>setManualOpen(!manualOpen)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 text-xs font-bold"><Keyboard className="size-4"/>Ketik kode</button>{!ready?<button onClick={()=>setCameraAttempt(a=>a+1)} className="min-h-11 rounded-xl bg-white px-3 text-xs font-bold">Coba kamera</button>:null}</div>
   {manualOpen?<form onSubmit={submit} className={posStyles.manual}><input autoFocus value={manual} onChange={e=>setManual(e.target.value)} autoCapitalize="characters" autoComplete="off" placeholder="Barcode, SAP, atau kode model" aria-label="Kode barcode atau SAP" className="min-h-11 rounded-xl border border-slate-300 bg-white px-3"/><button type="submit" className="min-h-11 rounded-xl bg-blue-700 px-3 text-xs font-black text-white">Cari</button></form>:null}
   {history.length>1?<details className="rounded-xl bg-white px-3 py-2 text-xs"><summary className="cursor-pointer font-bold">Hasil scan terakhir</summary><ul className="mt-2 space-y-1">{history.slice(1).map(({item},i)=><li key={item.sapArticle+"-"+i}>{item.sapDescription} · {priceMeta(item).active?money.format(priceMeta(item).active):"Harga belum tersedia"}</li>)}</ul></details>:null}
   {linkCode?<BarcodeLinkSheet barcode={linkCode} query={linkQuery} products={linkProducts} saving={savingLink} error={linkError} onQuery={setLinkQuery} onChoose={p=>void learn(p)} onCancel={cancelLink}/>:null}
  </section></div>,document.body);
}

export default function PromoBoardAccessories({mode="catalog",enabled=true,onBack,scanToolbar,onBusyChange,demoSnapshot}:{onBusyChange?:(busy:boolean)=>void;scanToolbar?:HTMLDivElement|null;enabled?:boolean;mode?:"catalog"|"changes"|"history"|"upload";onBack?:()=>void;demoSnapshot?:AccessoryParseResult}){
 const uploadLock=useRef(false);const [uploadNotice,setUploadNotice]=useState("");const[active,setActive]=useState<Stored|null>(()=>demoSnapshot??(mode==="catalog"?peekActiveAccessory()??null:null)),[history,setHistory]=useState<History[]>([]),[comparison,setComparison]=useState<AccessoryComparison|null>(null),[loading,setLoading]=useState(()=>!demoSnapshot&&(mode!=="catalog"||peekActiveAccessory()===undefined)),[error,setError]=useState("");const[partial,setPartial]=useState<PartialUpload|null>(null);
  const[preview,setPreview]=useState<AccessoryParseResult|null>(null),[selectedFile,setSelectedFile]=useState<File|null>(null),[identical,setIdentical]=useState(false),[previewOnly,setPreviewOnly]=useState(false),[busy,setBusy]=useState(false);const[query,setQuery]=useState(""),[supplier,setSupplier]=useState(""),[brand,setBrand]=useState(""),[category,setCategory]=useState(""),[quickCategory,setQuickCategory]=useState(""),[sort,setSort]=useState<SortKind>("name-asc"),[filterOpen,setFilterOpen]=useState(false),[sortOpen,setSortOpen]=useState(false),[scannerOpen,setScannerOpen]=useState(false),[picker,setPicker]=useState<PickerKind|null>(null),[pickerQuery,setPickerQuery]=useState(""),[visible,setVisible]=useState(24),[detail,setDetail]=useState<Product|null>(null);const deferredQuery=useDeferredValue(query.trim());
 useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false)},[busy,onBusyChange]);
 const scannerAudioRef=useRef<AudioContext|null>(null);
 const openScanner=()=>{void loadBarcodeAliases();try{
  const Audio=window.AudioContext??(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  scannerAudioRef.current=Audio?new Audio():null;void scannerAudioRef.current?.resume().catch(()=>{});
 }catch{scannerAudioRef.current=null}setScannerOpen(true)};
 const[barcodeAliases,setBarcodeAliases]=useState<Record<string,string>>({});
 const load=async(retry=false)=>{
  if(demoSnapshot||mode==="upload")return;
  if(retry)clearPromoCache();
  setLoading(mode!=="catalog"||peekActiveAccessory()===undefined);setError("");
  try{
   if(mode==="catalog"){setActive(await activeAccessory());return}
   const manifest=await accessoryManifest();setHistory(manifest.history);
   if(mode==="history")return;
   if(!manifest.active){setActive(null);setComparison(null);return}
   const [current,previous]=await Promise.all([accessorySnapshot(manifest.active),mode==="changes"&&manifest.history[0]?accessorySnapshot(manifest.history[0],"previous"):null]);
   setActive(current);

 if(mode==="changes"){const {compareAccessoryPriceLists}=await import("@/lib/promo-board-accessory");setComparison(compareAccessoryPriceLists(previous,current));}
  }catch(e){setActive(null);setComparison(null);setError(e instanceof Error?e.message:"Pricelist belum dapat dimuat.")}finally{setLoading(false)}
 };
 useEffect(()=>{if(enabled)void load()},[mode,enabled]);
 const loadBarcodeAliases=async()=>{try{const json=await promoJson<{map?:Record<string,string>}>("/api/accessory-barcode-map");setBarcodeAliases(current=>({...json.map,...current}));}catch{/* Exact catalog codes remain usable. */}};
 useEffect(()=>{if(!enabled||mode!=="catalog"||!active)return;const timer=window.setTimeout(()=>{void loadBarcodeAliases()},350);return()=>window.clearTimeout(timer)},[mode,active,enabled]);
 const learnBarcode=async(barcode:string,product:Product)=>{const response=await fetch("/api/accessory-barcode-map",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({barcode,sapArticle:product.sapArticle})}),json=await response.json() as {error?:string};if(!response.ok)throw new Error(json.error||"Mapping UPC belum berhasil disimpan.");setBarcodeAliases(current=>({...current,[barcodeKey(barcode)]:product.sapArticle}))};
 const clearUpload=()=>{setPartial(null);setPreview(null);setSelectedFile(null);setIdentical(false);setPreviewOnly(false);setError("")};
 const status=async(r:Response,mode:"preview"|"activate"):Promise<PreviewResponse>=>{
  return r.json().catch(()=>({error:r.status===413?"File terlalu besar. Maksimal 8 MB.":r.status===401?"Sesi login berakhir. Silakan login kembali.":mode==="activate"?"Status aktivasi belum terkonfirmasi. Cek pricelist aktif sebelum mencoba lagi.":"Server belum berhasil memeriksa file. Coba periksa lagi."}));
 };
 const upload=async(file:File)=>{
  if(uploadLock.current)return;
  uploadLock.current=true;clearUpload();setBusy(true);setUploadNotice("");setSelectedFile(file);
  try{
   if(file.size>8*1024*1024)throw new Error("File terlalu besar. Maksimal 8 MB.");
   const form=new FormData();form.append("file",file);form.append("mode","preview");
   const r=await fetch("/api/promo-board-accessories",{method:"POST",body:form,cache:"no-store"}),j=await status(r,"preview");
   if(!r.ok||!j.preview)throw new Error(j.error||"Pricelist ACC gagal dianalisa.");
   setPreview(j.preview);setPartial(j.partial??null);setIdentical(Boolean(j.identicalToActive));setPreviewOnly(Boolean(j.previewOnly));
  }catch(e){setError(e instanceof Error?e.message:"Pricelist ACC gagal dianalisa.")}
  finally{uploadLock.current=false;setBusy(false)}
 };
 const activate=async()=>{
  if(uploadLock.current||!selectedFile||!preview||(preview.blockingErrors&&!partial)||identical||previewOnly)return;
  uploadLock.current=true;setBusy(true);setError("");
  try{
   const form=new FormData();form.append("file",selectedFile);form.append("mode","activate");if(partial){form.append("partial","valid-only");form.append("baseId",partial.baseId);}
   const r=await fetch("/api/promo-board-accessories",{method:"POST",body:form,cache:"no-store"}),j=await status(r,"activate");
   if(!r.ok){if(j.preview)setPreview(j.preview);if(r.status===409)setPartial(null);throw new Error(j.error||"Aktivasi pricelist belum berhasil.")}
   clearUpload();clearPromoCache();setUploadNotice(j.message||"Pricelist Accessories berhasil diaktifkan.");
  }catch(e){setError(e instanceof Error?e.message:"Aktivasi gagal.")}
  finally{uploadLock.current=false;setBusy(false)}
 };
 const products=useMemo(()=>(active?.products||[]) as Product[],[active]);const quickCategories=useMemo(()=>[...new Set(products.map(p=>p.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b)).slice(0,18),[products]);const suppliers=useMemo(()=>[...new Set(products.map(p=>p.supplier).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),[products]);const brands=useMemo(()=>[...new Set(products.filter(p=>!supplier||p.supplier===supplier).map(p=>p.brand).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),[products,supplier]);const categories=useMemo(()=>[...new Set(products.filter(p=>(!supplier||p.supplier===supplier)&&(!brand||p.brand===brand)).map(p=>p.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),[products,supplier,brand]);
 const filtered=useMemo(()=>{const q=norm(deferredQuery);const out=products.filter(p=>(!supplier||p.supplier===supplier)&&(!brand||p.brand===brand)&&(!category||p.category===category)&&(!quickCategory||p.category===quickCategory)&&(!q||[p.sapArticle,p.articleMapemall,p.sapDescription,p.brand,p.brandCode,p.category].some(v=>norm(v).includes(q))));return [...out].sort((a,b)=>{if(q){const ae=norm(a.sapArticle)===q,be=norm(b.sapArticle)===q;if(ae!==be)return ae?-1:1}if(sort==="name-desc")return b.sapDescription.localeCompare(a.sapDescription);if(sort==="price-asc")return a.activePrice-b.activePrice;if(sort==="price-desc")return b.activePrice-a.activePrice;if(sort==="brand")return a.brand.localeCompare(b.brand);return a.sapDescription.localeCompare(b.sapDescription)})},[products,supplier,brand,category,quickCategory,deferredQuery,sort]);useEffect(()=>setVisible(24),[deferredQuery,supplier,brand,category,quickCategory,sort]);
 const filterCount=[supplier,brand,category,quickCategory].filter(Boolean).length;const reset=()=>{setSupplier("");setBrand("");setCategory("");setQuickCategory("")};const pickerItems=picker==="supplier"?suppliers:picker==="brand"?brands:categories;const pickerValue=picker==="supplier"?supplier:picker==="brand"?brand:category;const pickerLabel=picker==="supplier"?"Supplier":picker==="brand"?"Brand":"Kategori";const shownPickerItems=pickerItems.filter(x=>norm(x).includes(norm(pickerQuery)));const choose=(value:string)=>{if(picker==="supplier"){setSupplier(value);setBrand("");setCategory("")}else if(picker==="brand"){setBrand(value);setCategory("")}else setCategory(value);setPicker(null);setPickerQuery("")};
   if(mode==="upload")return <section className="pb-acc-upload mt-4 space-y-3 rounded-3xl border bg-white p-4 text-sm dark:bg-slate-950" aria-label="Update Pricelist Accessories">
  <button type="button" disabled={busy} onClick={onBack} className="min-h-10 rounded-xl border px-3 font-bold">Kembali ke Kelola Pricelist</button>
  <div><h2 className="text-lg font-black">Update Pricelist Accessories</h2><p className="text-slate-500">Pilih file Excel. Pricelist lama tetap aktif sampai update berhasil.</p></div>
  <label className="pb-file-label" htmlFor="promo-acc-file-input">File Pricelist Accessories (.xlsx / .xls)</label>
  <input id="promo-acc-file-input" aria-label="Pilih file pricelist Accessories" type="file" accept=".xlsx,.xls" disabled={busy} className="pb-file-input w-full" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void upload(f)}}/>
  {busy?<p role="status">{preview?"Menyimpan pricelist…":"Memeriksa file Accessories…"}</p>:null}
  {uploadNotice?<p role="status" className="rounded-xl bg-emerald-100 p-3 text-emerald-900">{uploadNotice}</p>:null}
  {error?<p role="alert" className="rounded-xl bg-rose-100 p-3 text-rose-900">{error}</p>:null}
  {selectedFile&&!preview&&!busy?<button type="button" className="min-h-11 px-3 underline" onClick={()=>void upload(selectedFile)}>Coba periksa file lagi</button>:null}
  {preview?<div className="space-y-3 rounded-xl border p-3">
   <p><b>{preview.fileName}</b><br/>{preview.totalSku} SKU · {dateLabel(preview.priceListDate)}</p>
   {preview.blockingErrors?<div className="pb-upload-issues"><h3>{preview.blockingErrors} masalah ditemukan di file</h3>{preview.issues.filter(i=>i.severity==="BLOCKING").map((i,n)=><article key={n}><strong>Baris {i.row} · {i.sapArticle}</strong><p>{i.reason}</p></article>)}</div>:null}
   {partial?<p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-950">{partial.valid} SKU valid bisa diproses. {partial.kept} SKU tetap pakai data lama, {partial.skipped} SKU baru dilewati. SKU lain yang tidak ada di file tidak dihapus.</p>:null}
   {previewOnly?<p>Versi uji hanya untuk pemeriksaan file. Aktivasi tersedia di dashboard produksi.</p>:null}
   {identical?<p>File sama dengan pricelist aktif.</p>:null}
   <div className="flex gap-2"><button type="button" disabled={busy} className="min-h-11 flex-1 rounded-xl border" onClick={clearUpload}>Batal</button><button type="button" disabled={busy||previewOnly||identical||Boolean(preview.blockingErrors&&!partial)} className="min-h-11 flex-1 rounded-xl bg-[#0b63f6] text-white disabled:opacity-40" onClick={()=>void activate()}>{partial?"Aktifkan yang valid":"Aktifkan"}</button></div>
  </div>:null}
 </section>;
 if(mode==="changes")return <section className="mt-4 space-y-2">{error?<button onClick={()=>void load(true)} className="p-4 text-sm text-rose-700">{error} Coba lagi</button>:loading?<p className="p-6 text-center text-sm text-[#63748b]">Memuat perubahan Accessories...</p>:comparison?.changes.length?comparison.changes.slice(0,200).map((c,i)=>{const diff=Math.abs(c.afterPrice-c.beforePrice),pct=c.beforePrice>0?Math.round(diff/c.beforePrice*100):0;return <div key={`${c.type}-${c.sapArticle}-${i}`} className="rounded-2xl border border-[#dfe6ef] bg-white p-4 text-sm"><div className="flex items-start justify-between gap-3"><div><span className="text-[10px] font-black tracking-[.12em] text-[#0b63f6]">{changeLabel(c.type)}</span><b className="mt-1 block">{c.description}</b><p className="mt-1 text-xs text-[#63748b]">SAP {c.sapArticle}</p></div>{(c.type==="PRICE_DOWN"||c.type==="PRICE_UP")?<span className={`rounded-full px-2 py-1 text-[10px] font-black ${c.type==="PRICE_DOWN"?"bg-emerald-50 text-emerald-700":"bg-amber-50 text-amber-700"}`}>{c.type==="PRICE_DOWN"?"↓":"↑"} {money.format(diff)}{pct?` • ${pct}%`:""}</span>:null}</div>{(c.type==="PRICE_DOWN"||c.type==="PRICE_UP")?<p className="mt-3 font-black">{money.format(c.beforePrice)} → {money.format(c.afterPrice)}</p>:c.beforeText!==undefined||c.afterText!==undefined?<p className="mt-3 text-xs text-[#63748b]">{c.beforeText||"—"} → {c.afterText||"—"}</p>:null}</div>}) :<div className="rounded-3xl border border-dashed p-8 text-center text-sm text-[#63748b]">Belum ada perubahan Accessories.</div>}</section>;
 if(mode==="history")return <section className="mt-4 space-y-2">{history.length?history.map(h=><div key={h.id||h.fileName} className="rounded-2xl border border-[#dfe6ef] bg-white p-4"><div className="flex justify-between gap-3"><div><b>{dateLabel(h.priceListDate)}</b><p className="text-xs text-[#63748b]">{h.fileName}</p></div><b>{h.totalSku} SKU</b></div></div>):<div className="rounded-3xl border border-dashed p-8 text-center text-sm text-[#63748b]">Belum ada riwayat Accessories.</div>}</section>;
 const embedded=scanToolbar!==undefined;
 const scanButton=<button type="button" disabled={!enabled||loading||!products.length} onClick={openScanner} aria-label="Scan barcode aksesoris" data-pb-scan className={embedded?"flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-[#0b63f6] text-xs font-black text-white shadow-sm disabled:opacity-45":"grid size-12 place-items-center rounded-xl bg-[#0b63f6] text-white shadow-sm disabled:opacity-45"}><ScanBarcode aria-hidden="true" className={embedded?"size-4":"size-5"}/>{embedded?<span>Scan</span>:null}</button>;
 return <section className="pb-accessory-catalog -mx-4 mt-0 bg-[#eef3f9] pb-[calc(120px+env(safe-area-inset-bottom))] text-[#172238]">
  {error?<div className="mx-4 mb-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700">{error} <button onClick={()=>void load(true)} className="underline">Coba Lagi</button></div>:null}
  {scanToolbar?createPortal(scanButton,scanToolbar):null}
  <div className={`border-b border-[#dfe6ef] bg-white px-4 py-3 ${embedded?"":"sticky top-0 z-20"}`}>{active?.priceListDate?<div className="mb-2 flex items-center justify-between"><p className="text-[10px] font-black uppercase tracking-[.12em] text-[#0b63f6]">Accessories</p><p className="text-[10px] font-bold text-[#63748b]">Pricelist • Update {dateLabel(active.priceListDate)}</p></div>:null}<div className={embedded?"":"grid grid-cols-[minmax(0,1fr)_48px] gap-2"}><div className="relative"><Search className="absolute left-3 top-1/2 size-[17px] -translate-y-1/2 text-[#63748b]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari produk, brand, SAP..." className="h-12 w-full rounded-xl border border-[#dfe6ef] bg-[#f6f8fb] pl-10 pr-10 text-sm font-semibold outline-none focus:border-[#0b63f6]"/>{query?<button onClick={()=>setQuery("")} className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center"><X className="size-4"/></button>:null}</div>{!embedded?scanButton:null}</div><div className="pb-accessory-controls mt-2 flex gap-2" role="group" aria-label="Kontrol katalog Accessories">
   <button type="button" data-pb-catalog-action data-active={filterCount>0} aria-expanded={filterOpen} onClick={()=>setFilterOpen(true)} className="rounded-xl border border-[#dfe6ef] bg-[#f1f5fb] px-3 py-2 text-xs font-bold">
    <SlidersHorizontal aria-hidden="true"/><span>Filter</span>{filterCount>0?<span className="pb-filter-count">{filterCount}</span>:null}
   </button>
   <button type="button" data-pb-catalog-action data-active={Boolean(supplier)} aria-expanded={picker==="supplier"&&!filterOpen} aria-label={`Supplier: ${supplier||"Semua"}`} title={supplier||"Semua Supplier"} onClick={()=>{setPickerQuery("");setPicker("supplier")}} className="rounded-xl border border-[#dfe6ef] bg-[#f1f5fb] px-3 py-2 text-xs font-bold">
    <span>{supplier||"Supplier"}</span><ChevronDown aria-hidden="true"/>
   </button>
   <button type="button" data-pb-catalog-action data-active={sort!=="name-asc"} aria-expanded={sortOpen} onClick={()=>setSortOpen(true)} className="rounded-xl border border-[#dfe6ef] bg-[#f1f5fb] px-3 py-2 text-xs font-bold">
    <ArrowDownUp aria-hidden="true"/><span>Urutkan</span>
   </button>
  </div><div className="mt-3 flex gap-2 overflow-x-auto pb-1"><button type="button" data-pb-choice aria-pressed={!quickCategory} onClick={()=>setQuickCategory("")} className={`shrink-0 rounded-full px-3 py-2 text-xs font-black ${!quickCategory?"bg-[#172238] text-white":"bg-[#f1f5f9] text-[#63748b]"}`}>All</button>{quickCategories.map(c=><button key={c} type="button" data-pb-choice aria-pressed={quickCategory===c} onClick={()=>{setQuickCategory(c);setCategory("")}} className={`shrink-0 rounded-full px-3 py-2 text-xs font-black ${quickCategory===c?"bg-[#172238] text-white":"bg-[#f1f5f9] text-[#63748b]"}`}>{c}</button>)}</div></div>
  <div className="bg-white px-4 pb-5 pt-3"><div className="mb-2 flex justify-between"><p className="text-xs font-black text-[#63748b]">{active?`${filtered.length.toLocaleString("id-ID")} produk`:error?"Pricelist belum berhasil dimuat":"Belum ada pricelist aktif"}</p>{active?.priceListDate?<p className="text-[10px] font-bold text-[#63748b]">Update {dateLabel(active.priceListDate)}</p>:null}</div>
  {loading?<div className="space-y-2.5">{[1,2,3,4].map(i=><div key={i} className="h-28 animate-pulse rounded-[20px] border border-[#e2e9f1] bg-[#f6f8fb]"/>)}</div>:!active?<div className="rounded-2xl border border-dashed p-8 text-center">{error?"Scan tersedia setelah pricelist berhasil dimuat.":"Belum ada pricelist aktif."}</div>:filtered.length?<div className="space-y-2.5">{filtered.slice(0,visible).map((p,i)=>{const pm=priceMeta(p);return <button key={`${p.sapArticle}-${i}`} type="button" data-pb-accessory-card onClick={()=>setDetail(p)} className="block w-full rounded-[20px] border border-[#e2e9f1] bg-white px-4 py-3.5 text-left shadow-[0_5px_18px_rgba(15,35,65,.05)]"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-[10px] font-black uppercase tracking-[.12em] text-[#0b63f6]">{p.brand||"-"}</p>{pm.hasPromo?<span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-black text-emerald-700"><Tag className="size-3"/>-{pm.discount}%</span>:null}</div><h3 className="mt-1.5 text-[14px] font-black leading-snug text-[#172238]">{p.sapDescription}</h3></div><div data-pb-accessory-price className="shrink-0 text-right">{pm.hasPromo?<><p className="text-[10px] font-bold text-[#8a98aa] line-through">{money.format(pm.normal)}</p><p className="mt-0.5 whitespace-nowrap text-[16px] font-black text-[#0b63f6]">{money.format(pm.promo)}</p></>:<p className="whitespace-nowrap text-[16px] font-black">{pm.active?money.format(pm.active):"-"}</p>}</div></div>{pm.hasPromo?<p className="mt-2 text-[11px] font-black text-emerald-600">Hemat {money.format(pm.saving)}</p>:null}<div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#eef2f6] pt-2.5"><p className="min-w-0 truncate text-[11px] font-bold text-[#63748b]">SAP {p.sapArticle}</p>{p.category?<span className="shrink-0 rounded-full bg-[#f1f5f9] px-2.5 py-1 text-[10px] font-black text-[#63748b]">{p.category}</span>:null}</div></button>})}</div>:<div className="rounded-2xl border border-dashed p-8 text-center"><p className="font-black">Produk tidak ditemukan.</p><button onClick={()=>{setQuery("");reset()}} className="mt-3 rounded-xl bg-[#0b63f6] px-4 py-2 text-xs font-black text-white">Reset Filter</button></div>}
  {visible<filtered.length?<button onClick={()=>setVisible(v=>v+60)} className="mt-3 min-h-11 w-full rounded-xl border border-[#dfe6ef] bg-white text-sm font-black">Tampilkan 60 lagi</button>:null}</div>
  {filterOpen?<div role="dialog" aria-modal="true" aria-label="Filter Pricelist" aria-hidden={picker?true:undefined} className="fixed inset-0 z-[10050] flex items-end bg-slate-950/40" onClick={()=>setFilterOpen(false)}>
   <div className="pb-acc-sheet pb-acc-sheet-bottom" onClick={e=>e.stopPropagation()}>
    <div className="pb-acc-sheet-head"><div><h3>Filter Pricelist</h3><p>Pilih supplier, brand, atau kategori.</p></div><button type="button" className="pb-acc-close" aria-label="Tutup filter" onClick={()=>setFilterOpen(false)}><X aria-hidden="true"/></button></div>
    <div className="pb-acc-fields">{[["Supplier",supplier,"Semua Supplier","supplier"],["Brand",brand,"Semua Brand","brand"],["Kategori",category,"Semua Kategori","category"]].map(([label,value,empty,kind])=><div key={kind}><p>{label}</p><button type="button" className="pb-acc-option" data-selected={Boolean(value)} onClick={()=>{setPickerQuery("");setPicker(kind as PickerKind)}}><span>{value||empty}</span><ChevronDown aria-hidden="true"/></button></div>)}</div>
    <div className="pb-acc-sheet-actions"><button type="button" onClick={reset}>Reset</button><button type="button" data-primary onClick={()=>setFilterOpen(false)}>Tampilkan {filtered.length.toLocaleString("id-ID")}</button></div>
   </div>
  </div>:null}
  {picker?<div role="dialog" aria-modal="true" aria-label={`Pilih ${pickerLabel}`} className="fixed inset-0 z-[10070] flex items-end bg-slate-950/40" onClick={()=>setPicker(null)}>
   <div className="pb-acc-sheet pb-acc-picker" onClick={e=>e.stopPropagation()}>
    <div className="pb-acc-sheet-head"><h3>Pilih {pickerLabel}</h3><button type="button" className="pb-acc-close" aria-label={`Tutup pilihan ${pickerLabel}`} onClick={()=>setPicker(null)}><X aria-hidden="true"/></button></div>
    <div className="pb-acc-search"><Search aria-hidden="true"/><input value={pickerQuery} onChange={e=>setPickerQuery(e.target.value)} aria-label={`Cari ${pickerLabel.toLowerCase()}`} placeholder={`Cari ${pickerLabel.toLowerCase()}...`}/></div>
    <div className="pb-acc-options pb-acc-options-scroll">
     <button type="button" className="pb-acc-option" aria-pressed={!pickerValue} data-selected={!pickerValue} onClick={()=>choose("")}><span>Semua {pickerLabel}</span>{!pickerValue?<Check aria-hidden="true"/>:null}</button>
     {shownPickerItems.map(x=><button type="button" key={x} className="pb-acc-option" aria-pressed={pickerValue===x} data-selected={pickerValue===x} onClick={()=>choose(x)}><span>{x}</span>{pickerValue===x?<Check aria-hidden="true"/>:null}</button>)}
     {pickerQuery&&!shownPickerItems.length?<p role="status">Tidak ada hasil yang cocok.</p>:null}
    </div>
   </div>
  </div>:null}
  {sortOpen?<div role="dialog" aria-modal="true" aria-label="Urutkan Accessories" className="fixed inset-0 z-[10050] flex items-end bg-slate-950/40" onClick={()=>setSortOpen(false)}>
   <div className="pb-acc-sheet pb-acc-sheet-bottom" onClick={e=>e.stopPropagation()}>
    <div className="pb-acc-sheet-head"><h3>Urutkan</h3><button type="button" className="pb-acc-close" aria-label="Tutup urutan" onClick={()=>setSortOpen(false)}><X aria-hidden="true"/></button></div>
    <div className="pb-acc-options">{[["name-asc","Nama A–Z"],["name-desc","Nama Z–A"],["price-asc","Harga Terendah"],["price-desc","Harga Tertinggi"],["brand","Brand"]].map(([v,l])=><button type="button" key={v} className="pb-acc-option" aria-pressed={sort===v} data-selected={sort===v} onClick={()=>{setSort(v as SortKind);setSortOpen(false)}}><span>{l}</span>{sort===v?<Check aria-hidden="true"/>:null}</button>)}</div>
   </div>
  </div>:null}
  {scannerOpen?<BarcodeScanner products={products} aliases={barcodeAliases} sourceDate={active?.priceListDate??null} initialAudio={scannerAudioRef.current} onLearn={learnBarcode} onFound={product=>{setScannerOpen(false);setDetail(product)}} onClose={()=>setScannerOpen(false)}/>:null}
  {detail?<Detail item={detail} onClose={()=>setDetail(null)}/>:null}
 </section>
}
