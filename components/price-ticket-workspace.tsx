"use client";
import {cashierReturnPath} from "@/lib/cashier-return";
import {useEffect,useMemo,useState,useRef,type FormEvent} from "react";
import {ArrowLeft,CheckSquare2,Download,Eye,FileCheck2,PencilLine,Printer,RefreshCw,Search,ShieldAlert,Square,Trash2,Upload,X} from "lucide-react";
import styles from "@/app/price-ticket/price-ticket.module.css";
import PriceTicketPdfPreview from "@/components/price-ticket-pdf-preview";
import PriceTicketNativePrint,{type TicketPrintJob} from "@/components/price-ticket-native-print";

type Slot={id:string;label:string;oldFullPrice:number;currentFullPrice:number|null;status:"CURRENT"|"CHANGED"|"MISSING"|"CONFLICT";articles:string[]};
type Ticket={id:string;title:string;subtitle:string;previewFile:string;uploaded?:boolean;hasPdf?:boolean;status:"CURRENT"|"CHANGED"|"BLOCKED"|"PENDING"|"UPLOADED";changedCount:number;warningCount:number;slots:Slot[]};
type Payload={recovery?:boolean;preview?:boolean;ok?:boolean;error?:string;source?:{id?:string;fileName:string;priceListDate:string|null;uploadedAt:string};tickets?:Ticket[];canManage?:boolean;archives?:Array<{id:string;title:string}>};
async function readPayload(response:Response):Promise<Payload>{
 const json=response.headers.get("content-type")?.includes("application/json");
 if(!json)throw new Error("Layanan Price Ticket sedang sibuk. Coba muat ulang.");
 const body=await response.json() as Payload;
 if(!response.ok||!body.ok)throw new Error(body.error||"Price Ticket gagal dimuat.");
 return body;
}
const money=(value:number|null)=>value==null?"—":new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);

export function PriceTicketCardArt({ticket,src,manual,priceReady}:{ticket:Ticket;src:string;manual:string;priceReady:boolean}){
 const frame=useRef<HTMLDivElement>(null),[visible,setVisible]=useState(false);
 const showLive=priceReady&&(ticket.uploaded?Boolean(ticket.hasPdf):ticket.status==="CHANGED"||Boolean(manual));
 useEffect(()=>{
  if(!showLive||visible||!frame.current)return;
  if(typeof IntersectionObserver==="undefined"){setVisible(true);return}
  const observer=new IntersectionObserver(([entry])=>{if(entry?.isIntersecting){setVisible(true);observer.disconnect()}},{threshold:0.12});
  observer.observe(frame.current);
  return()=>observer.disconnect();
 },[showLive,visible]);
 // An image of the old master is only safe when every price is unchanged.
 const showOriginal=priceReady&&!ticket.uploaded&&ticket.status==="CURRENT"&&!manual;
 const entered=new Map(manual.split(",").map(item=>{const [key,value]=item.split(":");return [key,Number(value)] as const}));
 const latest=(ticket.status==="CHANGED"||manual)?ticket.slots.flatMap(slot=>{
  const value=entered.get(slot.id)??slot.currentFullPrice;
  return value!=null&&value>0?[{id:slot.id,label:slot.label,value}]:[];
 }):[];
 const summary=<div className={styles.cardPriceSummary}>
  <strong>{ticket.title}</strong>
  {latest.length&&priceReady?<dl>{latest.map(row=><div key={row.id}><dt>{row.label}</dt><dd>{money(row.value)}</dd></div>)}</dl>:<p>{ticket.uploaded?"Dokumen asli":ticket.status==="BLOCKED"?"Perlu cek harga per varian":priceReady?"Lihat harga di Preview":"Harga belum terverifikasi"}</p>}
 </div>;
 // Keep the same top-aligned A6 window for both the original image and updated PDF.
 // The updated card still reads the same PDF as Preview/Print, never old price pixels.
 return <div ref={frame} className={`${styles.ticketFrame} ${styles.cardTicketFrame}`} data-original-frame={!ticket.uploaded?"true":undefined}>
  {showOriginal?<img loading="lazy" src={`/price-tickets/preview/${ticket.previewFile}`} alt={`Price Ticket A6 ${ticket.title}`}/>:showLive&&visible?<PriceTicketPdfPreview key={src} src={src} title={ticket.title} fullPage thumbnailFallback={summary}/>:summary}
 </div>;
}

export default function PriceTicketWorkspace({demo=false,uploadedOnly=false}:{demo?:boolean;uploadedOnly?:boolean}={}){
 const normalApiRoot=demo?"/api/price-ticket-preview":"/api/price-ticket";
 const recoveryApiRoot=demo?"/api/price-ticket-preview/recovery":"/api/price-ticket-recovery";
 const [recovery,setRecovery]=useState(false);
 const apiRoot=recovery?recoveryApiRoot:normalApiRoot;
 const [backPath,setBackPath]=useState(demo?"/workspace-preview":"/");
 useEffect(()=>setBackPath(cashierReturnPath(window.location.search,demo?"/workspace-preview":"/")),[demo]);
 const[data,setData]=useState<Payload>({}),[loading,setLoading]=useState(true),[query,setQuery]=useState(""),[selected,setSelected]=useState<Ticket|null>(null),[selectedIds,setSelectedIds]=useState<Set<string>>(new Set()),[error,setError]=useState("");
 const[draftPrices,setDraftPrices]=useState<Record<string,string>>({}),[appliedByTicket,setAppliedByTicket]=useState<Record<string,string>>({}),[editorError,setEditorError]=useState("");
 const[sync,setSync]=useState<Payload>({}),[syncState,setSyncState]=useState<"loading"|"ready"|"error">("loading");
 const[upload,setUpload]=useState<{id?:string;title?:string}|null>(null),[remove,setRemove]=useState<Ticket|null>(null),[manageBusy,setManageBusy]=useState(false),[message,setMessage]=useState(""),[manageError,setManageError]=useState("");
 const [wordBusy,setWordBusy]=useState(""),[wordError,setWordError]=useState<{id:string;message:string}|null>(null);
 const priceSourceId=useRef<string|null>(null);
 const controller=useRef<AbortController|null>(null);
 const[readyFile,setReadyFile]=useState<string>(""),[readyError,setReadyError]=useState(""),[readyBusy,setReadyBusy]=useState(false),[pdfRevision,setPdfRevision]=useState(0);
 useEffect(()=>()=>{if(readyFile)URL.revokeObjectURL(readyFile)},[readyFile]);
 const[printJob,setPrintJob]=useState<TicketPrintJob|null>(null);
 const load=async(root=apiRoot)=>{
  controller.current?.abort();const active=new AbortController();controller.current=active;
  setLoading(true);setError("");setSyncState("loading");
  const options:RequestInit={cache:"no-store",signal:active.signal};
  const priceJob=fetch(root+"/sync",options).then(readPayload).then(body=>{if(!active.signal.aborted){
    if(priceSourceId.current&&body.source?.id&&priceSourceId.current!==body.source.id){
     setAppliedByTicket({});setSelected(null);setMessage("Pricelist terbaru dimuat. Harga manual dari file sebelumnya tidak ikut dipakai.");
    }
    priceSourceId.current=body.source?.id||null;setSync(body);setSyncState("ready")
   }}).catch(()=>{if(!active.signal.aborted){setSync({});setSyncState("error")}});
  try{
   const body=await readPayload(await fetch(root,options));
   if(!active.signal.aborted)setData(body);
  }catch(e){if(!active.signal.aborted)setError(e instanceof Error?e.message:"Price Ticket gagal dimuat.")}
  finally{if(!active.signal.aborted)setLoading(false)}
  await priceJob;
 };
 const switchRecovery=(value:boolean)=>{
  setRecovery(value);setData({});setSync({});setSelected(null);setSelectedIds(new Set());setAppliedByTicket({});setUpload(null);setRemove(null);setPrintJob(null);setReadyFile("");setMessage("");setManageError("");setWordError(null);priceSourceId.current=null;
  void load(value?recoveryApiRoot:normalApiRoot);
 };
 useEffect(()=>{if(demo&&new URLSearchParams(window.location.search).get("recovery")==="1")switchRecovery(true);else void load();return()=>controller.current?.abort()},[]);
 const allTickets=useMemo(()=>{
  const prices=new Map((syncState==="ready"?sync.tickets||[]:[]).map(t=>[t.id,t]));
  return(data.tickets||[]).filter(t=>!uploadedOnly||t.uploaded).map(t=>{const price=prices.get(t.id);return !t.uploaded&&price?{...t,...price}:t});
 },[data.tickets,sync.tickets,syncState,uploadedOnly]);
 const tickets=useMemo(()=>{const needle=query.trim().toLowerCase();return allTickets.filter(item=>!needle||`${item.title} ${item.subtitle}`.toLowerCase().includes(needle))},[allTickets,query]);
 const saveFiles=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();if(demo||recovery||!upload||manageBusy)return;
  const form=new FormData(event.currentTarget);if(upload.id)form.set("replaceId",upload.id);
  setManageBusy(true);setManageError("");setMessage("");
  try{
   const result=await readPayload(await fetch("/api/price-ticket/templates",{method:"POST",body:form}));
   setData(current=>({...current,...result}));setSelectedIds(new Set());setSelected(null);
   setMessage(upload.id?"Template baru aktif. Template lama tersimpan di Arsip.":"Template baru ditambahkan.");
   setUpload(null);
  }catch(e){setManageError(e instanceof Error?e.message:"Upload template gagal.")}
  finally{setManageBusy(false)}
 };
 const archive=async(id:string,archived:boolean)=>{
  if(demo||recovery||manageBusy)return;
  setManageBusy(true);setManageError("");setMessage("");
  try{
   const result=await readPayload(await fetch("/api/price-ticket/templates",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,archived})}));
   setData(current=>({...current,...result}));setSelectedIds(new Set());setSelected(null);
   setMessage(archived?"Template dipindahkan ke Arsip.":"Template kembali ke daftar aktif.");setRemove(null);
  }catch(e){setManageError(e instanceof Error?e.message:"Perubahan belum tersimpan.")}
  finally{setManageBusy(false)}
 };
 const queryFor=(ticket:Ticket)=>appliedByTicket[ticket.id]||"";
 const pdf=(ticket:Ticket,prices=queryFor(ticket),download=false)=>{const params=new URLSearchParams();if(prices)params.set("prices",prices);if(download)params.set("download","1");if(pdfRevision)params.set("r",String(pdfRevision));const suffix=params.toString();return `${apiRoot}/${ticket.id}/pdf${suffix?`?${suffix}`:""}`};
 const docx=(ticket:Ticket,prices=queryFor(ticket))=>`${apiRoot}/${ticket.id}/docx${prices?`?prices=${encodeURIComponent(prices)}`:""}`;
 const download=async(ticket:Ticket)=>{
  if(wordBusy)return;
  setWordBusy(ticket.id);setWordError(null);
  try{
   const response=await fetch(docx(ticket),{cache:"no-store"});
   const contentType=response.headers.get("content-type")||"";
   if(!response.ok||!contentType.startsWith("application/vnd.openxmlformats-officedocument.wordprocessingml.document")){
    const data=contentType.includes("application/json")?await response.json().catch(()=>null):null;
    throw new Error(response.status===401||response.redirected?"Sesi login berakhir. Masuk lagi sebelum unduh Word.":data?.error||"Unduhan Word belum berhasil. Coba lagi.");
   }
   const blob=await response.blob();
   const signature=new Uint8Array(await blob.slice(0,4).arrayBuffer());
   if(signature.join(",")!=="80,75,3,4")throw new Error("File Word yang diterima tidak valid. Tidak ada file yang diunduh.");
   const disposition=response.headers.get("content-disposition")||"";
   const encoded=/filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
   let filename=`${ticket.id}.docx`;
   if(encoded)try{const name=decodeURIComponent(encoded);if(/\.docx$/i.test(name))filename=name}catch{}
   const url=URL.createObjectURL(blob),anchor=document.createElement("a");
   anchor.href=url;anchor.download=filename;document.body.append(anchor);anchor.click();anchor.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
  }catch(e){setWordError({id:ticket.id,message:e instanceof Error?e.message:"Unduhan Word belum berhasil."})}
  finally{setWordBusy("")}
 };
 const startPrint=(src:string,title:string,word?:string)=>setPrintJob({src,title,word,trigger:document.activeElement instanceof HTMLElement?document.activeElement:null});
 const print=(ticket:Ticket)=>startPrint(pdf(ticket),ticket.title,docx(ticket));
 const canDownload=(ticket:Ticket)=>recovery?syncState==="ready"&&!ticket.uploaded&&(ticket.status==="CURRENT"||ticket.status==="CHANGED"):ticket.uploaded||ticket.status==="CURRENT"||ticket.status==="CHANGED"||Boolean(appliedByTicket[ticket.id]);
 const isPrintable=(ticket:Ticket)=>ticket.uploaded?Boolean(ticket.hasPdf):canDownload(ticket);
 const printable=tickets.filter(isPrintable),chosen=allTickets.filter(item=>isPrintable(item)&&selectedIds.has(item.id));
 const toggle=(ticket:Ticket)=>{if(!isPrintable(ticket))return;setSelectedIds(current=>{const next=new Set(current);if(next.has(ticket.id))next.delete(ticket.id);else next.add(ticket.id);return next})};
 const selectAll=()=>setSelectedIds(new Set(printable.map(item=>item.id)));
 const printMultiple=()=>{if(!chosen.length)return;const prices=Object.fromEntries(chosen.flatMap(ticket=>appliedByTicket[ticket.id]?[[ticket.id,appliedByTicket[ticket.id]]]:[])),params=new URLSearchParams({ids:chosen.map(item=>item.id).join(",")});if(Object.keys(prices).length)params.set("prices",JSON.stringify(prices));startPrint(`${apiRoot}/batch?${params}`,`Price Ticket · ${chosen.length} pilihan`)};
 const openTicket=(ticket:Ticket)=>{setReadyFile("");setReadyError("");setSelected(ticket);setEditorError("");setDraftPrices(Object.fromEntries(ticket.slots.map(slot=>[slot.id,slot.currentFullPrice?String(slot.currentFullPrice):""])))};
 const applyManual=()=>{if(!selected)return;const pairs:string[]=[];for(const slot of selected.slots){const price=Number(draftPrices[slot.id]);if(!Number.isSafeInteger(price)||price<=0){setEditorError(`Isi harga ${slot.label} terlebih dahulu.`);return}pairs.push(`${slot.id}:${price}`)}setEditorError("");setAppliedByTicket(current=>({...current,[selected.id]:pairs.join(",")}))};
 const resetManual=()=>{if(!selected)return;setEditorError("");setAppliedByTicket(current=>{const next={...current};delete next[selected.id];return next});setDraftPrices(Object.fromEntries(selected.slots.map(slot=>[slot.id,slot.currentFullPrice?String(slot.currentFullPrice):""])))};
 const saveReadyPdf=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();if(demo||recovery||!selected||readyBusy)return;
  const formNode=event.currentTarget,form=new FormData(formNode),ticket=selected;
  setReadyBusy(true);setReadyError("");setMessage("");
  try{
   await readPayload(await fetch(`/api/price-ticket/${ticket.id}/ready-pdf`,{method:"POST",body:form}));
   formNode.reset();setReadyFile("");setPdfRevision(n=>n+1);setReadyError("PDF siap cetak tersimpan untuk versi harga ini.");
  }catch(error){setReadyError(error instanceof Error?error.message:"PDF belum tersimpan.")}
  finally{setReadyBusy(false)}
 };
 return <main className={styles.shell}>
  <header className={styles.header}><a href={backPath} className={styles.back} aria-label={backPath.includes("section=kasir")?"Kembali ke Kasir":"Kembali ke dashboard"}><ArrowLeft size={20}/> {backPath.includes("section=kasir")?"Kasir":"Dashboard"}</a><div><p>Digimap PIM 2</p><h1>Price Ticket</h1><span>Master DOCX asli · sinkron harga otomatis</span></div><button type="button" onClick={()=>void load()} disabled={loading} aria-label="Muat ulang"><RefreshCw size={20} className={loading?styles.spin:""}/></button></header>
  {!uploadedOnly&&recovery?<section className={styles.rules}><strong>Master bawaan / pemulihan · baca saja</strong><p>19 master asli dari repository, bukan katalog unggahan aktif. Status arsip dan template pengganti belum terverifikasi. Upload, arsip, dan simpan PDF dinonaktifkan. Harga wajib terverifikasi; jika SKU hilang atau konflik, Word dan Print ditahan.</p><button type="button" className={styles.applyPrice} onClick={()=>switchRecovery(false)}>Kembali ke katalog aktif</button></section>:!uploadedOnly&&!loading&&(error||demo||data.preview)?<section className={styles.rules}><strong>Katalog master bawaan</strong><p>Gunakan hanya untuk pemulihan terpisah saat katalog aktif gagal dimuat. Template unggahan dan arsip tidak termasuk.</p><button type="button" className={styles.applyPrice} onClick={()=>switchRecovery(true)}>Buka master bawaan / pemulihan</button></section>:null}
  {data.preview?<p className={styles.notice} role="status">PREVIEW · master bawaan asli untuk uji format. Nominal adalah contoh, bukan harga jual aktif; perubahan hanya lokal dan tidak dapat disimpan.</p>:null}
  <section className={styles.source}><FileCheck2 size={22}/><div><strong>{sync.source?.fileName||"Pricelist Device existing"}</strong><span>{data.preview?"Harga contoh dari file master, bukan data toko":sync.source?.uploadedAt?`Upload aktif ${new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(sync.source.uploadedAt))} WIB`:syncState==="error"?"Harga otomatis belum dimuat. Template tetap tersedia.":"Menunggu sumber harga aktif"}</span></div></section>
  <section className={styles.rules}><strong>Original Format Preservation</strong><p>Sistem hanya mengganti nominal yang berubah. Nama produk, spesifikasi, susunan, font, tabel, disclaimer, dan ukuran cetak tidak disentuh.</p></section>
  {!recovery&&data.canManage?<section className={styles.manage} aria-label="Kelola template Price Ticket">
    <button type="button" className={styles.upload} onClick={()=>{setManageError("");setUpload({});}}><Upload size={17}/> Upload Price Ticket</button>
    {!!data.archives?.filter(item=>!uploadedOnly||item.id.startsWith("upload-")).length&&<details><summary>Arsip ({data.archives.length})</summary>{data.archives.filter(item=>!uploadedOnly||item.id.startsWith("upload-")).map(item=><div className={styles.archiveRow} key={item.id}><span>{item.title}</span><button type="button" disabled={manageBusy} onClick={()=>void archive(item.id,false)}>Pulihkan</button></div>)}</details>}
  </section>:null}
  {message?<p className={styles.notice} role="status">{message}</p>:null}
  {manageError&&!upload&&!remove?<div className={styles.error} role="alert">{manageError}</div>:null}
  <label className={styles.search}><Search size={20}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Cari master Price Ticket…"/></label>
  {!loading&&!error?<section className={styles.batch}><div><strong>Print multiple</strong><span>{selectedIds.size?`${selectedIds.size} Price Ticket dipilih`:"Pilih beberapa Price Ticket untuk dijadikan satu file cetak"}</span></div><button type="button" onClick={selectAll} disabled={!printable.length}><CheckSquare2 size={17}/>Pilih semua</button>{selectedIds.size?<button type="button" onClick={()=>setSelectedIds(new Set())}><X size={17}/>Batal</button>:null}<button type="button" className={styles.batchPrint} onClick={printMultiple} disabled={!chosen.length}><Printer size={18}/>Print pilihan ({chosen.length})</button></section>:null}
  {error?<div className={styles.error}><ShieldAlert size={21}/><span>{error}</span></div>:null}
  {loading&&!allTickets.length?<div className={styles.loading}>Memuat daftar template…</div>:<section className={styles.grid}>{tickets.map(ticket=><article className={styles.card} key={ticket.id} data-selected={selectedIds.has(ticket.id)}>
    <div className={styles.preview}><PriceTicketCardArt ticket={ticket} src={pdf(ticket)} manual={queryFor(ticket)} priceReady={Boolean(ticket.uploaded)||syncState==="ready"}/><button type="button" className={styles.pick} disabled={!isPrintable(ticket)} onClick={()=>toggle(ticket)} aria-label={`${selectedIds.has(ticket.id)?"Batalkan":"Pilih"} ${ticket.title}`}>{selectedIds.has(ticket.id)?<CheckSquare2/>:<Square/>}</button><span data-status={ticket.status}>{ticket.uploaded?"File asli":ticket.status==="PENDING"?(syncState==="error"?"Belum sinkron":"Cek harga…"):ticket.status==="BLOCKED"?(recovery?"Harga belum aman":"Perlu harga manual"):ticket.status==="CHANGED"?`${ticket.changedCount} harga berubah`:data.preview?"Harga contoh":"Harga sesuai"}</span>{!ticket.uploaded?<b className={styles.cardA6}>{ticket.status==="BLOCKED"?"Cek harga":"A6 Landscape"}</b>:null}</div>
    <div className={styles.cardBody}><h2>{ticket.title}</h2><p>{ticket.subtitle}</p>{ticket.uploaded?<small>{ticket.hasPdf?"PDF asli siap dipratinjau. Harga mengikuti isi file.":"File Word asli. Belum ada PDF untuk preview atau print dari dashboard."}</small>:ticket.status==="PENDING"?<small>{recovery?"Harga belum terverifikasi. Word dan Print ditahan.":"Harga belum terverifikasi. Masukkan nominal manual bila perlu."}</small>:ticket.warningCount?<small>{ticket.warningCount} konfigurasi belum aman untuk diterbitkan.</small>:<small>{ticket.changedCount?"Nominal baru siap diterapkan pada posisi asli.":"Tidak ada nominal yang perlu diubah."}</small>}
      <div className={styles.actions}><button type="button" onClick={()=>openTicket(ticket)}><Eye size={17}/>Preview</button><button type="button" disabled={!canDownload(ticket)||Boolean(wordBusy)} onClick={()=>void download(ticket)}><Download size={17}/>{wordBusy===ticket.id?"Mengunduh…":"Word"}</button><button type="button" disabled={!isPrintable(ticket)} onClick={()=>print(ticket)}><Printer size={17}/>Print</button></div>
      {wordError?.id===ticket.id&&!selected?<p className={styles.editorError} role="alert">{wordError.message}</p>:null}
      {!recovery&&data.canManage?<div className={styles.manageActions}><button type="button" onClick={()=>{setManageError("");setUpload({id:ticket.id,title:ticket.title})}}><Upload size={16}/> Ganti</button><button type="button" onClick={()=>{setManageError("");setRemove(ticket)}}><Trash2 size={16}/> Hapus dari daftar</button></div>:null}
    </div>
  </article>)}</section>}
  {upload?<div className={styles.modal} role="dialog" aria-modal="true" aria-label={upload.id?"Ganti Price Ticket":"Upload Price Ticket"}><section className={styles.modalCard}>
    <header><strong>{upload.id?`Ganti ${upload.title}`:"Upload Price Ticket"}</strong><button type="button" onClick={()=>{setUpload(null);setManageError("")}} disabled={manageBusy} aria-label="Tutup"><X size={22}/></button></header>
    <form className={styles.manageForm} onSubmit={saveFiles}>
      <label>Nama template<input name="title" defaultValue={upload.title||""} placeholder="Opsional, pakai nama file jika kosong" maxLength={100}/></label>
      <label>Master Word (.docx)<input type="file" name="docx" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required/></label>
      <label>PDF dari file Word yang sama (opsional)<input type="file" name="pdf" accept=".pdf,application/pdf"/></label>
      <p>Maks. 768 KB per file. File disimpan apa adanya. Tambahkan PDF untuk Preview dan Print. Harga template unggahan mengikuti file, belum disinkronkan otomatis.</p>
      {upload.id?<p>Template lama baru masuk Arsip setelah file pengganti berhasil disimpan.</p>:null}
      {manageError?<p role="alert" className={styles.editorError}>{manageError}</p>:null}
      <button className={styles.upload} type="submit" disabled={manageBusy}>{manageBusy?"Menyimpan…":upload.id?"Simpan pengganti":"Simpan template"}</button>
    </form>
  </section></div>:null}
  {remove?<div className={styles.modal} role="alertdialog" aria-modal="true" aria-label="Hapus template"><section className={styles.modalCard}>
    <header><strong>Hapus dari daftar?</strong><button type="button" onClick={()=>{setRemove(null);setManageError("")}} disabled={manageBusy} aria-label="Batal"><X size={22}/></button></header>
    <div className={styles.manageForm}><p><strong>{remove.title}</strong> akan masuk Arsip dan tidak bisa dicetak dari daftar aktif. SPV bisa memulihkannya.</p>
      {manageError?<p className={styles.editorError} role="alert">{manageError}</p>:null}
      <button className={styles.danger} type="button" onClick={()=>void archive(remove.id,true)} disabled={manageBusy}>{manageBusy?"Menyimpan…":"Ya, pindahkan ke Arsip"}</button>
    </div></section></div>:null}
  {selected?<div className={styles.modal} role="dialog" aria-modal="true" aria-label={`Preview ${selected.title}`}><div className={styles.modalCard}><header><div><strong>{selected.title}</strong><span>Detail dan spesifikasi Price Ticket · print tetap 100% Actual Size</span></div><button type="button" aria-label="Tutup" onClick={()=>setSelected(null)}><X size={22}/></button></header>
    <div className={styles.modalPreview}>{isPrintable(selected)?<PriceTicketPdfPreview src={pdf(selected)} title={selected.title} fullPage={selected.uploaded}/>:selected.uploaded?<div><p>PDF belum dilampirkan. Unduh Word asli untuk membuka atau mencetak.</p></div>:recovery?<div className={styles.previewBlocked}><p>Harga belum aman. Preview, Word, dan Print ditahan sampai Pricelist terverifikasi.</p></div>:<div className={styles.previewBlocked}><div className={styles.ticketFrame}><img src={`/price-tickets/preview/${selected.previewFile}`} alt={selected.title}/></div><p>Lengkapi harga manual yang belum ditemukan agar preview dan print dapat diterbitkan.</p></div>}{!selected.uploaded?<span className={styles.a6Badge}>A6 Landscape · 14,8 × 10,5 cm</span>:null}</div>
    {!selected.uploaded&&!recovery?<section className={styles.changes}><div className={styles.changeTitle}><div><PencilLine size={19}/><h3>Edit harga manual</h3></div>{appliedByTicket[selected.id]?<button type="button" onClick={resetManual}>Kembali ke Pricelist</button>:null}</div><p className={styles.editHint}>Nominal hanya mengganti angka pada posisi Word asli. Font, garis, ukuran, dan susunan tidak dibuat ulang.</p>{selected.slots.map(slot=><label className={styles.priceRow} key={slot.id} data-state={slot.status}><span><b>{slot.label}</b><small>{slot.status==="MISSING"?"SKU tidak ditemukan — isi manual":slot.status==="CONFLICT"?"Harga konflik — pastikan manual":slot.status==="CHANGED"?`${money(slot.oldFullPrice)} → harga Pricelist`:data.preview?"Harga contoh master":"Harga Pricelist"}</small></span><span><i>Rp</i><input inputMode="numeric" value={draftPrices[slot.id]||""} placeholder="Masukkan harga" onChange={event=>setDraftPrices(current=>({...current,[slot.id]:event.target.value.replace(/\D/g,"")}))}/></span></label>)}{editorError?<p className={styles.editorError}>{editorError}</p>:null}<button type="button" className={styles.applyPrice} onClick={applyManual}><RefreshCw size={17}/>Terapkan ke preview</button></section>:null}
    {!recovery&&data.canManage&&!selected.uploaded&&selected.status==="CHANGED"&&!appliedByTicket[selected.id]?<form className={styles.changes} onSubmit={saveReadyPdf}>
      <h3>PDF siap cetak · SPV</h3>
      <p>Unduh Word terbaru di bawah, ekspor ke PDF tanpa mengganti nama file, lalu lampirkan di sini. PDF ini tidak mengganti master Word.</p>
      <label>File PDF <input type="file" name="pdf" accept=".pdf,application/pdf" required disabled={readyBusy} onChange={event=>{const file=event.target.files?.[0];setReadyFile(file&&file.size<=768*1024?URL.createObjectURL(file):"");setReadyError(file&&file.size>768*1024?"Maksimal 768 KB per PDF.":"");}}/></label>
      {readyFile?<><PriceTicketPdfPreview src={readyFile} title="File yang dipilih" fullPage/><label><input type="checkbox" name="checked" value="yes" required/> Saya sudah cocokkan nominal dengan Word terbaru dan cek garis potong.</label></>:null}
      {readyError?<p role="status">{readyError}</p>:null}
      <button className={styles.applyPrice} type="submit" disabled={readyBusy||!readyFile}>{readyBusy?"Menyimpan…":"Simpan PDF siap cetak"}</button>
    </form>:null}
    {wordError?.id===selected.id?<p className={styles.editorError} role="alert">{wordError.message}</p>:null}
    <footer><button type="button" disabled={!canDownload(selected)||Boolean(wordBusy)} onClick={()=>void download(selected)}><Download size={18}/>{wordBusy===selected.id?"Mengunduh…":"Word Format Asli"}</button><button type="button" disabled={!isPrintable(selected)} onClick={()=>print(selected)}><Printer size={18}/>Print Langsung</button></footer>
  </div></div>:null}
  {printJob?<PriceTicketNativePrint job={printJob} onClose={()=>setPrintJob(null)}/>:null}
 </main>
}
