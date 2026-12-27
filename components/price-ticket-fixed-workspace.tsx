"use client";
import {useEffect,useMemo,useState,useRef} from "react";
import {ArrowLeft,CheckSquare2,Square,Download,Eye,FileCheck2,Printer,RefreshCw,Search,X,Pencil,FilePenLine} from "lucide-react";
import {cashierReturnPath} from "@/lib/cashier-return";
import PriceTicketPdfPreview from "@/components/price-ticket-pdf-preview";
import PriceTicketNativePrint,{type TicketPrintJob} from "@/components/price-ticket-native-print";
import PriceTicketWorkspace,{PriceTicketCardArt} from "@/components/price-ticket-workspace";
import PriceTicketMasterManager from "@/components/price-ticket-master-manager";
import styles from "@/app/price-ticket/price-ticket.module.css";
type Field={id:string;officialPrice:number|null;currentPrice:number|null;fingerprint:string;manual:boolean;stale:boolean;stalePrice:number|null;reason:string|null};
type Slot={id:string;label:string;oldFullPrice:number;currentFullPrice:number|null;status:"CURRENT"|"CHANGED"|"MISSING"|"CONFLICT";articles:string[]};
type Ticket={id:string;title:string;subtitle:string;previewFile:string;status:"PENDING"|"CURRENT"|"CHANGED"|"BLOCKED";changedCount:number;warningCount:number;slots:Slot[];fields:Field[];revision:string;version:string};
type Payload={ok?:boolean;tickets?:Ticket[];source?:{fileName:string;uploadedAt:string};canEdit?:boolean;isSpv?:boolean;warning?:string|null;error?:string;ticket?:Ticket;message?:string};
type Correction={fieldId:string;revision:string;fingerprint:string;action:"SET"|"RESET";price:number;reason:string};
const money=(n:number|null)=>n===null?"—":new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
async function payload(res:Response){const data=await res.json() as Payload;if(!res.ok||!data.ok)throw Error(data.error||"Price Ticket belum tersedia.");return data;}
const positive=(v:number)=>Number.isSafeInteger(v)&&v>0&&v<=999_999_999_999;
export default function FixedPriceTicketWorkspace({demo=false}:{demo?:boolean}={}){
 const root=demo?"/api/price-ticket-preview/fixed":"/api/price-ticket-fixed";
 const [archived,setArchived]=useState<string[]>([]),[replace,setReplace]=useState<{id:string;title:string}|null>(null);
 const [legacy,setLegacy]=useState(false),[back,setBack]=useState(demo?"/workspace-preview":"/");
 const [data,setData]=useState<Payload>({}),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState(""),[selectedId,setSelectedId]=useState(""),[selectedIds,setSelectedIds]=useState<Set<string>>(new Set());
 const [local,setLocal]=useState<Record<string,Record<string,number>>>({}),[drafts,setDrafts]=useState<Record<string,string>>({}),[resets,setResets]=useState<Set<string>>(new Set()),[reason,setReason]=useState(""),[editing,setEditing]=useState(false),[review,setReview]=useState<{inputs:Correction[];before:Record<string,number>;url:string}|null>(null),[busy,setBusy]=useState(false),[editorError,setEditorError]=useState(""),[message,setMessage]=useState(""),[printJob,setPrintJob]=useState<TicketPrintJob|null>(null),[wordBusy,setWordBusy]=useState("");
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>setBack(cashierReturnPath(window.location.search,demo?"/workspace-preview":"/")),[demo]);
 useEffect(()=>()=>{if(review)URL.revokeObjectURL(review.url)},[review]);
 const clearEditor=()=>{setDrafts({});setResets(new Set());setReason("");setReview(null);setEditorError("");};
 const load=async()=>{
  controller.current?.abort();const active=new AbortController();controller.current=active;
  setLoading(true);setError("");setSelectedId("");setEditing(false);setSelectedIds(new Set());clearEditor();setLocal({});
  try{const list=await payload(await fetch(root,{cache:"no-store",signal:active.signal}));if(active.signal.aborted)return;setData(list);
   const synced=await payload(await fetch(root+"/sync",{cache:"no-store",signal:active.signal}));if(!active.signal.aborted)setData(synced);
  }catch(e){if(!active.signal.aborted)setError(e instanceof Error?e.message:"Harga resmi belum dimuat.")}
  finally{if(!active.signal.aborted)setLoading(false)}
 };
 useEffect(()=>{void load();return()=>controller.current?.abort()},[]);
 const all=useMemo(()=>(data.tickets||[]).filter(t=>!archived.includes(t.id)),[data.tickets,archived]);
 const visible=all.filter(t=>!query.trim()||`${t.title} ${t.subtitle}`.toLowerCase().includes(query.trim().toLowerCase())),selected=all.find(t=>t.id===selectedId);
 const edited=(ticket:Ticket)=>demo?local[ticket.id]||{}:{};
 const effective=(ticket:Ticket)=>{
  const changes=edited(ticket);if(!Object.keys(changes).length)return ticket;
  const slots=ticket.slots.map(s=>Object.hasOwn(changes,s.id)?{...s,currentFullPrice:changes[s.id],status:changes[s.id]===s.oldFullPrice?"CURRENT" as const:"CHANGED" as const}:s),warningCount=slots.filter(s=>s.status==="MISSING"||s.status==="CONFLICT").length,changedCount=slots.filter(s=>s.status==="CHANGED").length;
  return{...ticket,slots,warningCount,changedCount,status:warningCount?"BLOCKED" as const:changedCount?"CHANGED" as const:"CURRENT" as const};
 };
 const currentFieldPrice=(ticket:Ticket,field:Field)=>edited(ticket)[field.id]??field.currentPrice;

 const canOutput=(ticket:Ticket)=>!loading&&!!ticket.version&&["CURRENT","CHANGED"].includes(effective(ticket).status);
 const paramsFor=(ticket:Ticket)=>{const p=new URLSearchParams({v:ticket.version});if(demo&&Object.keys(local).length)p.set("demoPrices",JSON.stringify(local));return p};
 const output=(ticket:Ticket,type:"pdf"|"docx")=>`${root}/${ticket.id}/${type}?${paramsFor(ticket)}`;
 const open=(ticket:Ticket,edit=false)=>{setSelectedId(ticket.id);clearEditor();setEditing(edit);setMessage("");};
 const toggle=(t:Ticket)=>{if(canOutput(t)){setSelectedIds(old=>{const next=new Set(old);if(next.has(t.id))next.delete(t.id);else next.add(t.id);return next})}};
 const startPrint=(src:string,title:string,word?:string)=>setPrintJob({src,title,word,trigger:document.activeElement instanceof HTMLElement?document.activeElement:null});
 const print=(t:Ticket)=>startPrint(output(t,"pdf"),t.title,output(t,"docx"));
 const chosen=all.filter(t=>selectedIds.has(t.id)&&canOutput(t));
 const batch=()=>{const versions=Object.fromEntries(chosen.map(t=>[t.id,t.version])),p=new URLSearchParams({ids:chosen.map(t=>t.id).join(","),versions:JSON.stringify(versions)});if(demo&&Object.keys(local).length)p.set("demoPrices",JSON.stringify(local));startPrint(root+"/batch?"+p,`Price Ticket · ${chosen.length} pilihan`)};
 const download=async(t:Ticket)=>{setWordBusy(t.id);setError("");try{const res=await fetch(output(t,"docx"),{cache:"no-store"});if(!res.ok||!res.headers.get("content-type")?.includes("wordprocessingml")){const b=await res.json().catch(()=>null);throw Error(b?.error||"Word belum bisa dibuat.")}const blob=await res.blob(),sig=new Uint8Array(await blob.slice(0,4).arrayBuffer());if(sig.join(",")!=="80,75,3,4")throw Error("File Word belum valid.");const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=t.id+(demo?"-contoh":"-master-tetap")+".docx";document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);
 }catch(e){setError(e instanceof Error?e.message:"Word belum bisa dibuat.")}finally{setWordBusy("")}};
 const updateDraft=(field:Field,value:string,reset=false)=>{setDrafts(old=>({...old,[field.id]:value}));setResets(old=>{const next=new Set(old);if(reset)next.add(field.id);else next.delete(field.id);return next});setReview(null);setEditorError("");};
 const changedFields=selected?.fields.filter(f=>Object.hasOwn(drafts,f.id)&&(resets.has(f.id)||drafts[f.id]!==String(currentFieldPrice(selected,f)??"")))||[];
 const reviewCorrection=async()=>{
  if(!selected||!data.canEdit||!changedFields.length)return;
  if(!reason.trim()||reason.trim().length>240){setEditorError("Isi alasan koreksi (maks. 240 karakter).");return;}
  const before:Record<string,number>={},inputs:Correction[]=[];
  try{for(const field of changedFields){const current=currentFieldPrice(selected,field),price=Number(drafts[field.id]);if(current===null||field.officialPrice===null||!positive(price))throw Error("Isi nominal Rupiah positif untuk semua konfigurasi yang diubah.");before[field.id]=current;inputs.push({fieldId:field.id,revision:selected.revision,fingerprint:field.fingerprint,action:resets.has(field.id)||price===field.officialPrice?"RESET":"SET",price,reason:reason.trim()});}}catch(e){setEditorError(e instanceof Error?e.message:"Nominal tidak valid.");return;}
  setBusy(true);setEditorError("");setReview(null);
  try{const p=paramsFor(selected);p.set("changes",JSON.stringify(inputs.map(({reason,...input})=>input)));const r=await fetch(root+"/"+selected.id+"/candidate-batch?"+p,{cache:"no-store"});if(!r.ok||!r.headers.get("content-type")?.includes("application/pdf")){const b=await r.json().catch(()=>null);throw Error(b?.error||"PDF koreksi belum dapat diverifikasi.")}const blob=await r.blob();if(await blob.slice(0,4).text()!=="%PDF")throw Error("PDF koreksi belum valid.");setReview({inputs,before,url:URL.createObjectURL(blob)});
  }catch(e){setEditorError(e instanceof Error?e.message:"Pratinjau koreksi gagal.")}finally{setBusy(false)}
 };
 const confirm=async()=>{
  if(!selected||!review||!data.canEdit||busy)return;
  setBusy(true);setEditorError("");
  try{
   if(demo){setLocal(previous=>{const next={...previous,[selected.id]:{...previous[selected.id]}};for(const input of review.inputs){if(input.action==="RESET")delete next[selected.id][input.fieldId];else next[selected.id][input.fieldId]=input.price;}return next;});setMessage("Simulasi koreksi diterapkan di preview ini saja; tidak tersimpan ke data toko.");clearEditor();return;}
   const result=await payload(await fetch(root+"/"+selected.id+"/override",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({version:selected.version,reason:review.inputs[0].reason,changes:review.inputs})}));
   if(!result.ticket)throw Error("Simpan belum terverifikasi. Muat ulang.");setData(previous=>({...previous,tickets:previous.tickets?.map(t=>t.id===selected.id?result.ticket!:t)}));setMessage(result.message||"Koreksi terverifikasi tersimpan.");clearEditor();
  }catch(e){setEditorError(e instanceof Error?e.message:"Koreksi belum tersimpan.");setReview(null)}
  finally{setBusy(false)}
 };
 if(legacy)return <><button className="m-3 min-h-11 rounded-xl border bg-white px-4 font-bold text-blue-600" onClick={()=>setLegacy(false)}>← Master tetap</button><PriceTicketWorkspace uploadedOnly/></>;
 return <main className={styles.shell}>
  <header className={styles.header}><a className={styles.back} href={back} aria-label="Kembali"><ArrowLeft size={20}/>Kembali</a><div><p>Digimap PIM 2</p><h1>Price Ticket</h1><span>{all.length} Master tetap · sinkron Pricelist Device</span></div><button aria-label="Muat ulang" disabled={loading||busy} onClick={()=>void load()}><RefreshCw className={loading?styles.spin:""} size={20}/></button></header>
  {demo&&<p role="status" className={styles.notice}>PREVIEW · angka contoh, bukan harga jual toko. Koreksi hanya simulasi di halaman ini.</p>}
  <section className={styles.source}><FileCheck2 size={22}/><div><strong>{data.source?.fileName||"Pricelist Device"}</strong><span>{data.source?"Harga resmi tersinkronisasi":"Menunggu harga resmi"}</span></div>{!demo&&<button className="ml-auto rounded-lg border px-2 py-2 text-xs font-bold" onClick={()=>setLegacy(true)}>Katalog unggahan lama</button>}</section>
  {data.warning&&<p role="status" className={styles.notice}>{data.warning}</p>}
  {message&&!selected&&<p role="status" className={styles.notice}>{message}</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  <PriceTicketMasterManager root={root} demo={demo} replace={replace} onClose={()=>setReplace(null)} onArchive={setArchived} onRefresh={()=>void load()}/>
  <label className={styles.search}><Search size={20}/><input aria-label="Cari master Price Ticket" placeholder="Cari master Price Ticket" value={query} onChange={e=>setQuery(e.target.value)}/></label>
  <section className={styles.batch}><div><strong>Print multiple</strong><span>{chosen.length} master dipilih · Actual Size</span></div><button disabled={loading||!visible.some(canOutput)} onClick={()=>setSelectedIds(new Set(visible.filter(canOutput).map(t=>t.id)))}>Pilih semua</button><button disabled={!chosen.length} onClick={()=>setSelectedIds(new Set())}>Batal</button><button className={styles.batchPrint} disabled={!chosen.length} onClick={batch}><Printer size={18}/>Print pilihan ({chosen.length})</button></section>
  {loading&&!all.length?<div className={styles.loading}>Memuat 19 master tetap…</div>:<section className={styles.grid}>{visible.map(ticket=>{const t=effective(ticket);return <article key={t.id} className={styles.card} data-selected={selectedIds.has(t.id)}>
   <div className={styles.preview}><PriceTicketCardArt ticket={t} src={output(ticket,"pdf")} manual={Object.entries(edited(ticket)).map(([k,v])=>k+":"+v).join(",")} priceReady={canOutput(ticket)}/><button className={styles.pick} disabled={!canOutput(ticket)} aria-label={"Pilih "+t.title} onClick={()=>toggle(ticket)}>{selectedIds.has(t.id)?<CheckSquare2/>:<Square/>}</button><span data-status={t.status}>Master tetap</span><b className={styles.cardA6}>A6 Landscape</b></div>
   <div className={styles.cardBody}><h2>{t.title}</h2><p>{t.subtitle}</p><small>{t.status==="PENDING"?"Harga belum dimuat":t.status==="BLOCKED"?"Harga SKU belum terverifikasi; file ditahan":t.fields.some(f=>f.manual)||Object.keys(edited(ticket)).length?"Ada koreksi manual":t.fields.some(f=>f.stale)?"Koreksi lama tidak aktif; tinjau revisi baru":t.status==="CHANGED"?"Harga Pricelist terbaru":"Harga sesuai Pricelist"}</small><div className={styles.actions}><button onClick={()=>open(ticket)}><Eye size={17}/>Preview</button><button disabled={!canOutput(ticket)||!!wordBusy} onClick={()=>void download(ticket)}><Download size={17}/>Word</button><button disabled={!canOutput(ticket)} onClick={()=>print(ticket)}><Printer size={17}/>Print</button></div>{(demo||data.isSpv)&&<div className={styles.manageActions}><button disabled={!data.canEdit||!canOutput(ticket)} onClick={()=>open(ticket,true)}><Pencil size={16}/>Edit harga manual</button><button onClick={()=>setReplace({id:ticket.id,title:ticket.title})}><FilePenLine size={16}/>Ganti file</button></div>}</div>
  </article>})}</section>}
  {selected&&<div className={styles.modal} role="dialog" aria-modal="true" aria-label={"Preview "+selected.title}><section className={styles.modalCard}><header><div><strong>{selected.title}</strong><span>Master tetap · format asli · Actual Size 100%</span></div><button aria-label="Tutup" disabled={busy} onClick={()=>{setSelectedId("");clearEditor()}}><X size={22}/></button></header>
  {!editing&&<div className={styles.modalPreview}>{canOutput(selected)?<PriceTicketPdfPreview key={output(selected,"pdf")} src={output(selected,"pdf")} title={selected.title}/>:<p>Harga resmi belum aman untuk diterbitkan. Word dan Print ditahan.</p>}<b className={styles.a6Badge}>A6 Landscape</b></div>}
  <section className={styles.changes}><h3>{editing?"Edit harga per kapasitas":"Harga per konfigurasi"}</h3>
  {!editing&&<>{selected.fields.map(f=><div key={f.id} className={styles.archiveRow}><span>{selected.slots.find(s=>s.id===f.id)?.label}<br/><small>Pricelist {money(f.officialPrice)}</small></span><b>{money(currentFieldPrice(selected,f))}{f.manual||Object.hasOwn(edited(selected),f.id)?" · Manual":""}</b></div>)}{data.canEdit&&canOutput(selected)&&<button className={styles.applyPrice} onClick={()=>setEditing(true)}><Pencil size={16}/>Edit harga manual</button>}</>}
  {editing&&data.canEdit&&canOutput(selected)?<div id="manual-price-editor" className={styles.inlineEditor}><p className="text-xs text-slate-500">Ubah kapasitas yang perlu saja. Semua perubahan dan cicilan terkait ditinjau sekaligus. Koreksi lama tidak mengikuti revisi Pricelist baru.</p>
   {selected.fields.map(f=>{const label=selected.slots.find(s=>s.id===f.id)?.label||f.id,current=currentFieldPrice(selected,f),changed=changedFields.some(c=>c.id===f.id),canReset=f.manual||f.stale||Object.hasOwn(edited(selected),f.id)||changed;return <div key={f.id} className={styles.inlinePriceRow} data-changed={changed}><div><strong>{label}</strong><small>Pricelist {money(f.officialPrice)}</small>{f.manual||Object.hasOwn(edited(selected),f.id)?<small>Harga aktif {money(current)} · Manual</small>:null}{f.stale&&<small>Koreksi lama tidak aktif{f.stalePrice!==null?" · "+money(f.stalePrice):""}</small>}</div><label><span>Rp</span><input aria-label={"Harga Rupiah "+label} inputMode="numeric" value={drafts[f.id]??String(current??"")} disabled={busy||f.officialPrice===null} onChange={e=>updateDraft(f,e.target.value.replace(/\D/g,""))}/></label>{canReset&&<button type="button" disabled={busy||f.officialPrice===null} onClick={()=>updateDraft(f,String(f.officialPrice),true)}>Reset {label}</button>}{f.officialPrice===null&&<small>Harga belum terverifikasi</small>}</div>})}
   <label className="grid gap-1">Alasan koreksi<textarea aria-label="Alasan koreksi" maxLength={240} className="min-h-16 rounded-lg border p-2" value={reason} disabled={busy} onChange={e=>{setReason(e.target.value);setReview(null)}}/></label>
   <button className={styles.applyPrice} disabled={busy||!reason.trim()||!changedFields.length} onClick={()=>void reviewCorrection()}>{busy?"Memeriksa…":"Tinjau perubahan ("+changedFields.length+")"}</button>
   {review&&<div className="rounded-xl border border-blue-200 bg-blue-50 p-3"><strong>Sebelum → Sesudah</strong>{review.inputs.map(input=><p key={input.fieldId}><b>{selected.slots.find(s=>s.id===input.fieldId)?.label}</b><br/>{money(review.before[input.fieldId])} → {money(input.price)}</p>)}<p className="text-xs">PDF pratinjau hasil koreksi · belum tersimpan</p><div className={styles.fixedCandidate}><PriceTicketPdfPreview key={review.url} src={review.url} title="Koreksi belum tersimpan"/></div><button className={styles.applyPrice} disabled={busy} onClick={()=>void confirm()}>{busy?"Memverifikasi simpan…":demo?"Konfirmasi simulasi koreksi":"Konfirmasi & Simpan Koreksi"}</button><button className="mt-2 min-h-11 w-full rounded-lg border bg-white" disabled={busy} onClick={()=>setReview(null)}>Batal koreksi</button></div>}
   </div>:editing?<p className={styles.editHint}>{data.warning||"Koreksi manual hanya dapat dilakukan SPV pada penyimpanan privat aktif dan harga terverifikasi."}</p>:null}
   {editorError&&<p role="alert" className={styles.editorError}>{editorError}</p>}{message&&<p role="status" className={styles.notice}>{message}</p>}
  </section><footer><button disabled={!canOutput(selected)||busy||!!review||!!changedFields.length||!!wordBusy} onClick={()=>void download(selected)}><Download size={18}/>Word Format Asli</button><button disabled={!canOutput(selected)||busy||!!review||!!changedFields.length} onClick={()=>print(selected)}><Printer size={18}/>Print Langsung</button></footer></section></div>}
  {printJob&&<PriceTicketNativePrint job={printJob} onClose={()=>setPrintJob(null)}/>}
 </main>
}
