"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowDown,ArrowUp,Download,FileText,ImagePlus,Share2,Trash2} from "lucide-react";
import {exportPettyCashPdf,type ReceiptPhoto} from "@/lib/petty-cash-pdf";
import {MAX_RECEIPT_PAGES,prepareReceiptFile} from "@/lib/petty-cash-import";
import {CASH_CATEGORIES,CASH_LABELS,type PettyCash} from "@/lib/petty-cash";
import {readReceiptText,receiptIsSummary,type ReceiptReading} from "@/lib/petty-cash-ocr";
type Review={value:ReceiptReading;applied?:boolean;error?:string};
import {pettyCashFilename,sharePettyCashFile} from "@/lib/petty-cash-share";
export default function PettyCashReceipts({data,photos,onChange,onExported,onBusy,onApply}:{data:PettyCash;photos:ReceiptPhoto[];onChange:(photos:ReceiptPhoto[])=>void;onExported:()=>void;onBusy:(busy:boolean)=>void;onApply:(reading:ReceiptReading)=>void}){
 const[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[error,setError]=useState(""),[result,setResult]=useState<{blob:Blob;file:File;url:string;name:string}|null>(null);
 const[reviews,setReviews]=useState<Record<string,Review>>({}),[scanStatus,setScanStatus]=useState("");
 const scan=useRef<AbortController|null>(null);
 useEffect(()=>()=>scan.current?.abort(),[]);
 const scanPhotos=async(entries:{photo:ReceiptPhoto;text?:string}[])=>{
  if(!entries.length)return;
  scan.current?.abort();
  const controller=new AbortController();scan.current=controller;
  let reader:ReturnType<typeof import("@/lib/petty-cash-ocr-browser").openReceiptReader>|undefined, readerFailed=false;
  try{
   for(const [i,{photo,text}] of entries.entries()){
    if(controller.signal.aborted)break;
    let value=readReceiptText(text||"");
    if(!value.summary&&!value.multiple&&(!value.date||!value.amount||!value.description)){
     const state=`Membaca bukti ${i+1}/${entries.length}`;
     setScanStatus(state+"…");
     try{
      if(readerFailed)throw Error("Pembaca tidak tersedia");
      if(!reader){
       const {openReceiptReader}=await import("@/lib/petty-cash-ocr-browser");
       if(controller.signal.aborted)break;
       reader=openReceiptReader(n=>setScanStatus(`${state} · ${n}%`),controller.signal);
      }
      const scanned=await reader.read(photo.blob);
      if(scanned.summary||scanned.multiple||receiptIsSummary(text||""))value=scanned;
      else value={date:value.date||scanned.date,pcv:value.pcv||scanned.pcv,description:value.description||scanned.description,amount:value.amount||scanned.amount,category:value.category||scanned.category,note:scanned.note};
     }catch{readerFailed=true;value={...value,note:"Bukti belum terbaca. Isian tetap bisa dilengkapi manual."};}
    }
    if(!controller.signal.aborted)setReviews(previous=>({...previous,[photo.id]:{value}}));
   }
  }finally{reader?.close();if(!controller.signal.aborted){scan.current=null;setScanStatus("")}}
 };
 const correct=(id:string,key:keyof ReceiptReading,value:string)=>setReviews(previous=>({...previous,[id]:{...previous[id],error:"",value:{...previous[id].value,[key]:value}}}));
 const apply=(photo:ReceiptPhoto)=>{
  const review=reviews[photo.id];if(!review||review.applied||review.value.summary||review.value.multiple||busy)return;
  try{
   onApply(review.value);
   change(photos.map(item=>item.id===photo.id?{...item,pcv:review.value.pcv.trim()}:item));
   setReviews(previous=>({...previous,[photo.id]:{...review,applied:true,error:""}}));
  }catch(error){setReviews(previous=>({...previous,[photo.id]:{...review,error:error instanceof Error?error.message:"Baris belum masuk."}}));}
 };
 const resultRef=useRef(result);resultRef.current=result;
 useEffect(()=>{setResult(previous=>{if(previous)URL.revokeObjectURL(previous.url);return null});setStatus("")},[data,photos]);
 useEffect(()=>()=>{if(resultRef.current)URL.revokeObjectURL(resultRef.current.url)},[]);
 const lock=(value:boolean)=>{setBusy(value);onBusy(value)};
 const clearResult=()=>{if(resultRef.current)URL.revokeObjectURL(resultRef.current.url);setResult(null)};
 const change=(next:ReceiptPhoto[])=>{clearResult();onChange(next)};
 const upload=async(files:File[])=>{
  if(!files.length||busy||scan.current)return;if(photos.length+files.length>MAX_RECEIPT_PAGES){setError("Maksimal 24 halaman bukti dalam satu PDF. Kurangi file yang dipilih.");return}
  lock(true);setError("");clearResult();const added:ReceiptPhoto[]=[],scannable:{photo:ReceiptPhoto;text?:string}[]=[],failed:string[]=[];
  try{for(let i=0;i<files.length;i++){setStatus(`Menyiapkan file ${i+1}/${files.length}…`);try{const pages=await prepareReceiptFile(files[i],MAX_RECEIPT_PAGES-photos.length-added.length,setStatus);for(const page of pages){const photo={id:crypto.randomUUID(),name:page.name,pcv:String(photos.length+added.length+1),blob:page.blob,url:URL.createObjectURL(page.blob)};added.push(photo);scannable.push({photo,text:page.text})}}catch(error){failed.push(error instanceof Error?error.message:"Bukti gagal dibaca.")}}
   onChange([...photos,...added]);setStatus(`${photos.length+added.length} halaman bukti siap dilampirkan.`);if(failed.length)setError(failed.join(" "));void scanPhotos(scannable);
  }finally{lock(false)}
 };
 const sharePdf=async()=>{
  if(!result||busy)return;lock(true);setError("");
  try{const outcome=await sharePettyCashFile(result.file);if(outcome==="shared"){onExported();setStatus("PDF telah dibagikan. Untuk menyimpan di iPhone, pilih Simpan ke File pada menu berbagi.")}else if(outcome==="unsupported")setError("Browser ini belum mendukung berbagi file. Tekan Unduh PDF, atau buka dashboard di Safari melalui ikon kompas lalu pilih Bagikan / Simpan PDF.")}
  catch{setError("Menu berbagi belum dapat dibuka. PDF tetap tersedia. Coba Bagikan / Simpan PDF lagi, atau buka dashboard di Safari.")}
  finally{lock(false)}
 };
 const createPdf=async()=>{
  if(busy)return;lock(true);setError("");clearResult();
  try{const blob=await exportPettyCashPdf(data,photos,setStatus),name=pettyCashFilename(data.date),file={blob,file:new File([blob],name,{type:"application/pdf"}),url:URL.createObjectURL(blob),name};setResult(file);setStatus(`PDF gabungan siap · ${(blob.size/1_000_000).toFixed(2)} MB · ${photos.length} halaman bukti. Pilih Bagikan / Simpan PDF atau Unduh PDF di bawah.`)}catch(error){setStatus("");setError(error instanceof Error?error.message:"PDF belum dapat dibuat.")}finally{lock(false)}
 };
 return <section className="pc-receipts pc-no-print" aria-label="Bukti pembelian">
  <div className="pc-receipt-head"><div><h2>Bukti Pembelian</h2><p>Upload foto atau PDF, lalu gabungkan ringkasan dan semua bukti menjadi satu PDF maksimal 2 MB.</p></div><span>{photos.length}/24 halaman</span></div>
  <p className="pc-receipt-note">Foto dibaca di perangkat untuk mengusulkan isian. Koreksi hasilnya, lalu masukkan ke tabel. Isian manual tetap bisa dipakai.</p>
  <label className={`pc-photo-upload ${(busy||!!scanStatus)?"pc-disabled":""}`}><ImagePlus size={22}/><strong>Tambah foto / PDF bukti</strong><span>Foto atau PDF beberapa halaman · bisa pilih beberapa file sekaligus</span><input type="file" accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" multiple disabled={busy||!!scanStatus} aria-label="Upload foto atau PDF bukti pembelian" onChange={event=>{const files=Array.from(event.target.files||[]);event.target.value="";void upload(files)}}/></label>
  {photos.length?<ol className="pc-photo-list">{photos.map((photo,index)=>{const review=reviews[photo.id];return <li key={photo.id} className="pc-photo-item"><div className="pc-photo-top"><a href={photo.url} target="_blank" rel="noopener noreferrer" aria-label={`Lihat bukti pembelian ${index+1}`}><img src={photo.url} alt={`Bukti pembelian ${index+1}`}/></a><div className="pc-photo-meta"><strong>{photo.name}</strong><label>PCV No.<input value={photo.pcv} aria-label={`PCV foto ${index+1}`} disabled={busy} maxLength={30} onChange={event=>change(photos.map(item=>item.id===photo.id?{...item,pcv:event.target.value}:item))}/></label><small>Halaman bukti {index+1}</small></div><div className="pc-photo-actions"><button aria-label={`Pindahkan foto ${index+1} ke atas`} disabled={busy||index===0} onClick={()=>{const next=[...photos];[next[index-1],next[index]]=[next[index],next[index-1]];change(next)}}><ArrowUp size={15}/></button><button aria-label={`Pindahkan foto ${index+1} ke bawah`} disabled={busy||index===photos.length-1} onClick={()=>{const next=[...photos];[next[index+1],next[index]]=[next[index],next[index+1]];change(next)}}><ArrowDown size={15}/></button><button aria-label={`Hapus foto ${index+1}`} disabled={busy} onClick={()=>{URL.revokeObjectURL(photo.url);change(photos.filter(item=>item.id!==photo.id))}}><Trash2 size={15}/></button></div></div>
   {review&&!review.value.summary&&!review.value.multiple&&!review.applied?<details className="pc-ocr-review" open={!scanStatus&&photos.length===1}>
    <summary>Cek isian dari bukti</summary>
    <p>{review.value.note}</p>
    <div className="pc-ocr-fields">
     <label>Tanggal transaksi<input type="date" aria-label={`Tanggal bukti ${index+1}`} value={review.value.date} disabled={busy} onChange={e=>correct(photo.id,"date",e.target.value)}/></label>
     <label>PCV No.<input aria-label={`PCV hasil baca bukti ${index+1}`} placeholder="Isi nomor PCV" maxLength={30} value={review.value.pcv} disabled={busy} onChange={e=>correct(photo.id,"pcv",e.target.value)}/></label>
     <label className="pc-ocr-description">Deskripsi<input aria-label={`Deskripsi bukti ${index+1}`} maxLength={250} value={review.value.description} disabled={busy} onChange={e=>correct(photo.id,"description",e.target.value)}/></label>
     <label>Nominal (Rp)<input aria-label={`Nominal bukti ${index+1}`} inputMode="numeric" maxLength={15} value={review.value.amount} disabled={busy} onChange={e=>correct(photo.id,"amount",e.target.value)}/></label>
     <label>Kategori<select aria-label={`Kategori bukti ${index+1}`} value={review.value.category} disabled={busy} onChange={e=>correct(photo.id,"category",e.target.value)}><option value="">Pilih kategori</option>{CASH_CATEGORIES.map(key=><option key={key} value={key}>{CASH_LABELS[key]}</option>)}</select></label>
    </div>
    {review.error?<p role="alert" className="pc-error">{review.error}</p>:null}
    <button type="button" disabled={busy} onClick={()=>apply(photo)}>Masukkan ke Tabel</button>
   </details>:review?.value.summary||review?.value.multiple?<p className="pc-receipt-note">{review.value.note}</p>:review?.applied?<p className="pc-receipt-status">Masuk ke tabel. Koreksi lanjutan bisa langsung di tabel.</p>:null}
  </li>})}</ol>:null}
  {scanStatus?<p className="pc-receipt-status" role="status">{scanStatus} <button type="button" onClick={()=>{const job=scan.current;scan.current=null;job?.abort();setScanStatus("")}}>Hentikan baca</button></p>:null}
  <div className="pc-receipt-download"><button type="button" disabled={busy} onClick={()=>void createPdf()}><FileText size={18}/>{busy?"Memproses…":result?"Buat Ulang PDF Gabungan":"Buat PDF Gabungan · Maks. 2 MB"}</button></div>
  {result?<div className="pc-pdf-ready"><div><strong>PDF siap disimpan</strong><span>{result.name} · {(result.blob.size/1_000_000).toFixed(2)} MB</span></div><div className="pc-pdf-ready-actions"><button type="button" className="pc-primary" disabled={busy} onClick={()=>void sharePdf()}><Share2 size={18}/>Bagikan / Simpan PDF</button><a className="pc-pdf-download" href={result.url} download={result.name} target="_blank" rel="noopener noreferrer" onClick={event=>{if(busy){event.preventDefault();return}setStatus("Jika PDF terbuka sebagai preview, tekan ikon bagikan lalu pilih Simpan ke File. Kembali ke halaman ini untuk memakai Bagikan / Simpan PDF.")}}><Download size={18}/>Unduh PDF</a></div><p>Di iPhone: tekan Bagikan / Simpan PDF, lalu pilih <b>Simpan ke File</b> atau WhatsApp. PDF tidak dibuka otomatis agar halaman ini tetap tersedia.</p></div>:null}
  {status?<p className="pc-receipt-status" role="status">{status}</p>:null}{error?<p className="pc-notice pc-error" role="alert">{error}</p>:null}
  <p className="pc-receipt-note">Foto dan PDF diproses di perangkat dan tidak ikut Simpan Draft. Simpan PDF gabungan sebelum meninggalkan halaman.</p>
 </section>;
}
