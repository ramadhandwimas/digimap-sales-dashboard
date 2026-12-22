"use client";
import {useEffect,useMemo,useState} from "react";
import {Download,RefreshCw,Share2} from "lucide-react";
import {prepareWeeklyPresentation,shareWeeklyPresentation} from "@/lib/weekly-presentation-client";
import type {WeeklyPresentationData} from "@/lib/weekly-presentation";
import {fetchPresentationCompare,matchesPresentationWeeks,type PresentationCompare} from "@/lib/presentation-compare-client";
import {presentationCompareUrl,presentationDefaultWeeks,presentationMonthWeeks,presentationWeekId,type PresentationWeek} from "@/lib/presentation-selection";
type Report=PresentationCompare;
const monthText=(period:string)=>new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(`${period}-01T00:00:00Z`));
const money=(amount:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(amount);
export default function SpvPresentation(){
 const[weeks,setWeeks]=useState<PresentationWeek[]>([]),[period,setPeriod]=useState(""),[previousId,setPreviousId]=useState(""),[currentId,setCurrentId]=useState(""),[report,setReport]=useState<Report|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[revision,setRevision]=useState(0),[weeksAttempt,setWeeksAttempt]=useState(0),[notes,setNotes]=useState({issues:"",actionPlan:"",support:""});
 const[initialReport,setInitialReport]=useState<Report|null>(null);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError("");fetchPresentationCompare("/api/weekly-stable",controller.signal).then(j=>{if(controller.signal.aborted)return;const list=j.availableWeekEntries;setInitialReport(j);setWeeks(list);setPeriod(list.at(-1)?.firstDate.slice(0,7)||"")}).catch(e=>{if(!controller.signal.aborted&&e.name!=="AbortError")setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[weeksAttempt]);
 useEffect(()=>{const selection=presentationDefaultWeeks(weeks,period);setPreviousId(selection?presentationWeekId(selection.previous):"");setCurrentId(selection?presentationWeekId(selection.current):"")},[weeks,period]);
 const months=useMemo(()=>[...new Set(weeks.map(w=>w.firstDate.slice(0,7)))].sort().reverse(),[weeks]);
 const currentWeeks=useMemo(()=>presentationMonthWeeks(weeks,period),[weeks,period]);
 const previous=weeks.find(w=>presentationWeekId(w)===previousId),current=weeks.find(w=>presentationWeekId(w)===currentId),url=previous&&current&&previousId!==currentId?presentationCompareUrl(previous,current):"";
 useEffect(()=>{
  setReport(null);if(!url||!previous||!current)return;
  setError("");
  if(revision===0&&initialReport&&matchesPresentationWeeks(initialReport,previous,current)){setReport(initialReport);setLoading(false);return}
  const controller=new AbortController();setLoading(true);
  fetchPresentationCompare(url,controller.signal).then(j=>{
   if(controller.signal.aborted)return;
   if(!matchesPresentationWeeks(j,previous,current))throw new Error("Data yang diterima tidak cocok dengan minggu pilihan. Perbarui daftar week lalu pilih ulang.");
   setReport(j);
  }).catch(e=>{if(!controller.signal.aborted&&e.name!=="AbortError")setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[url,revision,initialReport,previous,current]);
 const[prepared,setPrepared]=useState<{key:string;file:File;url:string}|null>(null),[preparing,setPreparing]=useState(false),[notice,setNotice]=useState("");
 const exportKey=report?JSON.stringify({report,notes,period}):"",ready=prepared?.key===exportKey?prepared:null;
 useEffect(()=>{
  setPrepared(null);setNotice("");if(!report)return;
  const controller=new AbortController();let objectUrl="";setPreparing(true);
  const timer=setTimeout(()=>{prepareWeeklyPresentation({...report,notes,presentationMonth:period},`M238-${period}-${report.labelA}-vs-${report.labelB}`,"m238",controller.signal).then(file=>{if(controller.signal.aborted)return;objectUrl=URL.createObjectURL(file);setPrepared({key:exportKey,file,url:objectUrl});setError("")}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"PPT gagal dibuat.")}).finally(()=>{if(!controller.signal.aborted)setPreparing(false)})},600);
  return()=>{clearTimeout(timer);controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl)};
 // exportKey captures the exact report, notes and period used by this file.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[exportKey]);
 const share=async()=>{if(!ready||busy)return;setBusy(true);setError("");setNotice("");try{const result=await shareWeeklyPresentation(ready.file);if(result==="unsupported")setNotice("Browser ini belum mendukung share file. Download PPT, lalu lampirkan sebagai Dokumen di WhatsApp.");else if(result==="shared")setNotice("File PPT dibagikan melalui menu share.")}catch(e){setError(e instanceof Error?e.message:"Share file gagal dibuka. Coba Download PPT lalu lampirkan ke WhatsApp.")}finally{setBusy(false)}};
 const total=(side:WeeklyPresentationData["a"])=>Object.values(side.scheme).reduce((s,r)=>s+r.amount,0);
 return <div className="spv-panel"><div className="spv-panel-heading"><div><h2>Presentasi M238</h2><p>Review Sales &amp; Action Plan</p></div><button type="button" className="spv-icon-button" disabled={!url||loading||busy} onClick={()=>setRevision(v=>v+1)} aria-label="Perbarui compare"><RefreshCw size={18}/></button></div><div className="spv-filters"><label>Bulan laporan<select value={period} disabled={busy||!months.length} onChange={e=>setPeriod(e.target.value)}>{!months.length?<option value="">Belum ada bulan</option>:months.map(m=><option key={m} value={m}>{monthText(m)}</option>)}</select></label><label>Week pembanding<select value={previousId} disabled={busy} onChange={e=>setPreviousId(e.target.value)}><option value="">Pilih week pembanding</option>{weeks.filter(w=>presentationWeekId(w)!==currentId).map(w=><option key={presentationWeekId(w)} value={presentationWeekId(w)}>{w.label} / {w.year} ({w.firstDate})</option>)}</select></label><label>Week laporan<select value={currentId} disabled={busy} onChange={e=>setCurrentId(e.target.value)}><option value="">Pilih week laporan</option>{currentWeeks.map(w=><option key={presentationWeekId(w)} value={presentationWeekId(w)}>{w.label} / {w.year} ({w.firstDate})</option>)}</select></label></div>{error?<div className="spv-error" role="alert"><span>{error}</span><button type="button" onClick={()=>{setError("");if(url)setRevision(v=>v+1);else setWeeksAttempt(v=>v+1)}} disabled={loading||busy}>Coba lagi</button></div>:null}{loading?<p role="status">Memuat data presentasi…</p>:report?<div className="spv-comparison"><div><span>{report.labelA}</span><strong>{money(total(report.a))}</strong><small>{report.periodA.start} s.d. {report.periodA.end}</small></div><div><span>{report.labelB}</span><strong>{money(total(report.b))}</strong><small>{report.periodB.start} s.d. {report.periodB.end}</small></div></div>:<p>{url?"Data presentasi belum berhasil dimuat. Tekan Coba lagi atau perbarui compare.":"Pilih dua week berbeda untuk membuat presentasi."}</p>}<details className="spv-notes"><summary>Issue, Action Plan &amp; Support</summary><p>Isian ini masuk ke slide terkait. Jika kosong, PPT menggunakan feedback yang tersedia dan menandai action plan sebagai usulan.</p>{([["issues","Issue"],["actionPlan","Action Plan"],["support","Support"]] as const).map(([key,label])=><label key={key}>{label}<textarea rows={3} maxLength={3000} value={notes[key]} onChange={e=>setNotes(value=>({...value,[key]:e.target.value}))} placeholder={key==="actionPlan"?"Plan | Do | Action (satu baris per rencana)":`Isi ${label.toLowerCase()} untuk periode ini`}/></label>)}</details><div className="spv-file-actions">{ready&&!loading&&!busy?<a className="spv-download" href={ready.url} download={ready.file.name} onClick={()=>setNotice("Jika muncul pratinjau di iPhone, pilih Bagikan → Simpan ke File untuk menyimpan PPT.")}><Download size={19}/>Download PPT</a>:<button type="button" className="spv-download" disabled><Download size={19}/>Download PPT</button>}<button type="button" className="spv-download spv-share" disabled={!ready||loading||busy} onClick={()=>void share()}><Share2 size={19}/>{busy?"Membuka menu share…":"Share WhatsApp"}</button></div>{report&&(preparing||(!ready&&!error))?<p role="status">Menyiapkan file PPT…</p>:null}{notice?<p role="status">{notice}</p>:null}<p className="spv-help">Share WhatsApp membuka menu bagikan. Pilih WhatsApp lalu kontak atau grup tujuan.</p><p className="spv-help">Menggunakan template presentasi asli M238. Angka memakai data periode terpilih dan memperhitungkan exchange.</p></div>;
}
