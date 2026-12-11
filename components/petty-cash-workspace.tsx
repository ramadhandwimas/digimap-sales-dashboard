"use client";
import dynamic from "next/dynamic";
import type {ReceiptPhoto} from "@/lib/petty-cash-pdf";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,Plus,Printer,Save,Wallet} from "lucide-react";
import {PETTY_CASH_FUND,CASH_CATEGORIES,CASH_LABELS,cashTotals,emptyCashRow,emptyPettyCash,validatePettyCash,type CashRecord,type CashRow,type PettyCash} from "@/lib/petty-cash";
import {addReceiptRow,type ReceiptReading} from "@/lib/petty-cash-ocr";
const PettyCashReceipts=dynamic(()=>import("@/components/petty-cash-receipts"));
const money=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
const dateText=(value:string)=>value?new Date(`${value}T00:00:00Z`).toLocaleDateString("id-ID",{timeZone:"UTC",day:"2-digit",month:"long",year:"numeric"}):"";
function FormInput({label,value,onChange,type="text",numeric=false}:{label:string;value:string;onChange:(value:string)=>void;type?:string;numeric?:boolean}){
 return <label className="pc-field"><span>{label}</span><input type={type} aria-label={label} value={value} inputMode={numeric?"numeric":undefined} maxLength={100} autoComplete="off" onChange={event=>onChange(event.target.value)}/><span className="pc-print-value">{type==="date"?dateText(value):value||"\u00a0"}</span></label>;
}
export default function PettyCashWorkspace({embedded=false}:{embedded?:boolean}){
 const[data,setData]=useState<PettyCash>(emptyPettyCash),[records,setRecords]=useState<CashRecord[]>([]),[id,setId]=useState(""),[revision,setRevision]=useState(""),[dirty,setDirty]=useState(false),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[ready,setReady]=useState(false),[error,setError]=useState(""),[note,setNote]=useState("");
 const[photos,setPhotos]=useState<ReceiptPhoto[]>([]),[photoBusy,setPhotoBusy]=useState(false),[photoUnsaved,setPhotoUnsaved]=useState(false);
 const photoRef=useRef(photos);photoRef.current=photos;
 useEffect(()=>()=>photoRef.current.forEach(photo=>URL.revokeObjectURL(photo.url)),[]);
 const clearPhotos=()=>{photos.forEach(photo=>URL.revokeObjectURL(photo.url));setPhotos([]);setPhotoUnsaved(false)};
 const working=saving||photoBusy;
 const pending=useRef<{fingerprint:string;revision:string}|null>(null);
 useEffect(()=>{const controller=new AbortController();fetch("/api/spv/petty-cash",{cache:"no-store",signal:controller.signal}).then(async response=>{const json=await response.json();if(!response.ok)throw Error(json.error||"Draft gagal dimuat.");setRecords(json.records);setReady(true);setId(crypto.randomUUID())}).catch(error=>{if(error.name!=="AbortError")setError(error.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[]);
 useEffect(()=>{if(!dirty&&!photoUnsaved)return;const prevent=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=""};window.addEventListener("beforeunload",prevent);return()=>window.removeEventListener("beforeunload",prevent)},[dirty,photoUnsaved]);
 const update=(key:keyof Omit<PettyCash,"rows">,value:string)=>{setData(previous=>({...previous,[key]:value}));setDirty(true);setNote("")};
 const updateRow=(index:number,key:keyof CashRow,value:string)=>{setData(previous=>({...previous,rows:previous.rows.map((row,i)=>i===index?{...row,[key]:value}:row)}));setDirty(true);setNote("")};
 const applyReceipt=(reading:ReceiptReading)=>{
  if(working)throw Error("Tunggu proses simpan atau ekspor selesai.");
  const rows=addReceiptRow(data.rows,reading);
  setData({...data,rows});setDirty(true);setNote("Bukti masuk ke tabel. Tekan Simpan Draft setelah semua isian benar.");setError("");
 };
 const canLeave=()=>!working&&((!dirty&&!photoUnsaved)||window.confirm("Ada isian atau foto yang belum disimpan/diunduh. Lanjut dan tinggalkan perubahan ini?"));
 const newDraft=()=>{if(!canLeave())return;clearPhotos();setData(emptyPettyCash());setId(crypto.randomUUID());setRevision("");setDirty(false);setNote("");setError("")};
 const open=(value:string)=>{if(!value||!canLeave())return;const record=records.find(row=>row.id===value);if(!record)return;clearPhotos();setData(record.data);setId(record.id);setRevision(record.revision);setDirty(false);setError("");setNote(`Draft terakhir disimpan oleh ${record.updatedBy}.`)};
 let totals:ReturnType<typeof cashTotals>|null=null,validation="";
 try{totals=cashTotals(data)}catch(error){validation=error instanceof Error?error.message:"Nominal tidak valid."}
 const save=async(asNew=false)=>{
  if(saving||!ready)return;let clean:PettyCash;try{clean=validatePettyCash(data)}catch(error){setError(error instanceof Error?error.message:"Form tidak valid.");return}
  const nextId=asNew?crypto.randomUUID():id,baseRevision=asNew?"":revision,fingerprint=JSON.stringify({id:nextId,baseRevision,data:clean});
  if(pending.current?.fingerprint!==fingerprint)pending.current={fingerprint,revision:crypto.randomUUID()};
  const nextRevision=pending.current.revision;setSaving(true);setNote("");setError("");
  try{const response=await fetch("/api/spv/petty-cash",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:nextId,baseRevision,revision:nextRevision,data:clean})}),json=await response.json();if(!response.ok)throw Error(json.error||"Draft gagal disimpan.");const record=json.record as CashRecord;setRecords(previous=>[record,...previous.filter(row=>row.id!==record.id)]);setData(record.data);setId(record.id);setRevision(record.revision);setDirty(false);pending.current=null;setNote("Draft tersimpan. Bisa dibuka kembali dari daftar draft.")}catch(error){setError(error instanceof Error?error.message:"Penyimpanan belum dapat dikonfirmasi. Coba Simpan Draft lagi.")}finally{setSaving(false)}
 };
 return <main className="pc-workspace">
  {!embedded?<header className="pc-page-header pc-no-print"><a href="/" onClick={event=>{if(!canLeave())event.preventDefault()}}><ArrowLeft size={18}/>Dashboard</a><span>M238 / SPV</span></header>:null}
  <section className="pc-heading pc-no-print"><div className="pc-badge"><Wallet size={20}/></div><div><p>MENU SPV</p><h1>Petty Cash</h1><span>Catat pengeluaran toko dan siapkan replenishment.</span></div></section>
  {loading?<p role="status" className="pc-notice">Memuat daftar draft…</p>:null}
  {error?<p role="alert" className="pc-notice pc-error">{error}</p>:null}
  {note?<p role="status" className="pc-notice pc-success">{note}</p>:null}
  {!loading&&!ready?<button className="pc-button pc-no-print" onClick={()=>window.location.reload()}>Coba lagi</button>:null}
  {ready?<>
   <div className="pc-toolbar pc-no-print"><div><b>Petty Cash Replenishment</b><small>{dirty?"Ada perubahan belum disimpan":revision?"Draft tersimpan":"Form baru · belum ada transaksi"}</small></div><div className="pc-actions"><button disabled={working} onClick={newDraft}><Plus size={17}/>Form kosong</button><button disabled={working} onClick={()=>void save()} className="pc-primary"><Save size={17}/>{saving?"Menyimpan…":"Simpan Draft"}</button><button disabled={working||!!validation} onClick={()=>window.print()}><Printer size={17}/>Cetak Ringkasan</button></div></div>
   <div className="pc-drafts pc-no-print"><label>Buka draft tersimpan<select aria-label="Buka draft tersimpan" value={revision?id:""} disabled={working} onChange={event=>open(event.target.value)}><option value="">Pilih draft…</option>{records.map(record=><option key={record.id} value={record.id}>{record.data.pcrs?`PCRS ${record.data.pcrs}`:"Tanpa nomor PCRS"} · {record.data.date?dateText(record.data.date):"Tanpa tanggal"} · {new Date(record.updatedAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB</option>)}</select></label>{dirty&&revision?<button disabled={working} onClick={()=>void save(true)}>Simpan sebagai draft baru</button>:null}</div>
   <PettyCashReceipts key={id} data={data} photos={photos} onApply={applyReceipt} onChange={next=>{setPhotos(next);setPhotoUnsaved(next.length>0)}} onExported={()=>setPhotoUnsaved(false)} onBusy={setPhotoBusy}/>
   <fieldset className="pc-form" disabled={working}><legend className="pc-sr-only">Form petty cash M238</legend>
    <div className="pc-paper">
     <h2>PETTY CASH REPLENISHMENT SUMMARY</h2>
     <div className="pc-form-header"><dl className="pc-store"><div><dt>Store Name</dt><dd>Digimap</dd></div><div><dt>Store Code</dt><dd>M238</dd></div><div><dt>Location</dt><dd>Pondok Indah Mall 2</dd></div></dl><div className="pc-document-meta"><FormInput label="PCRS No." value={data.pcrs} onChange={value=>update("pcrs",value)}/><FormInput label="Date" type="date" value={data.date} onChange={value=>update("date",value)}/><div className="pc-received"><strong>Received by Cash Management</strong><FormInput label="Received Date" type="date" value={data.receivedDate} onChange={value=>update("receivedDate",value)}/></div></div></div>
     <p className="pc-table-hint pc-no-print">Isi tabel di bawah. Geser ke samping untuk melihat semua kategori biaya. Nominal dalam rupiah, contoh 181.544.</p>
     <div className="pc-table-scroll"><table className="pc-expenses"><colgroup><col className="pc-date-col"/><col className="pc-pcv-col"/><col className="pc-description-col"/>{CASH_CATEGORIES.map(key=><col key={key}/>)}</colgroup><thead><tr><th scope="col">Date</th><th scope="col">PCV No.</th><th scope="col">Description</th>{CASH_CATEGORIES.map(key=><th scope="col" key={key}>{CASH_LABELS[key]}</th>)}</tr></thead><tbody>{data.rows.map((row,index)=><tr key={index}>{(["date","pcv","description",...CASH_CATEGORIES] as (keyof CashRow)[]).map(key=><td key={key}><input aria-label={`${key==="date"?"Tanggal":key==="pcv"?"PCV No.":key==="description"?"Deskripsi":CASH_LABELS[key]} baris ${index+1}`} type={key==="date"?"date":"text"} inputMode={CASH_CATEGORIES.includes(key as typeof CASH_CATEGORIES[number])?"numeric":undefined} className={CASH_CATEGORIES.includes(key as typeof CASH_CATEGORIES[number])?"pc-amount":""} value={row[key]} maxLength={key==="description"?250:100} onChange={event=>updateRow(index,key,event.target.value)}/><span className="pc-print-value">{key==="date"?dateText(row[key]):row[key]||"\u00a0"}</span></td>)}</tr>)}</tbody><tfoot><tr><th colSpan={3} scope="row">Total per kategori</th>{CASH_CATEGORIES.map(key=><td key={key}>{totals?money(totals.categories[key]):"—"}</td>)}</tr></tfoot></table></div>
     <div className="pc-row-tools pc-no-print"><span>{data.rows.length} baris · kosongkan isian untuk mengoreksi</span><button type="button" disabled={data.rows.length>=100} onClick={()=>{setData(previous=>({...previous,rows:[...previous.rows,emptyCashRow()]}));setDirty(true)}}><Plus size={16}/>Tambah baris</button></div>
     {validation?<p role="alert" className="pc-error pc-no-print">{validation}</p>:null}
     <div className="pc-bottom"><section className="pc-summary"><dl><div><dt>Grand Total</dt><dd>{totals?money(totals.grandTotal):"—"}</dd></div><div><dt>Payment (Round)</dt><dd>{totals?money(totals.payment):"—"}</dd></div></dl><FormInput label="Payment jika dibulatkan (opsional)" value={data.payment} numeric onChange={value=>update("payment",value)}/><dl><div><dt>Petty Cash Fund (Modal)</dt><dd>{money(PETTY_CASH_FUND)}</dd></div><div><dt>PC in Proses</dt><dd aria-label="PC in Proses kosong">&nbsp;</dd></div></dl><dl><div className="pc-balance"><dt>Sisa Saldo</dt><dd>{totals?money(totals.balance):"—"}</dd></div></dl><p className="pc-formula pc-no-print">Modal tetap Rp500.000. Sisa saldo = modal − payment. PC in Proses dikosongkan. Payment otomatis mengikuti total jika kolom pembulatan kosong.</p><div className="pc-distribution"><b>Distribution:</b><p>1. Original: Attached to PCRS</p><p>2. Copy: file</p></div></section>
      <section className="pc-signatures" aria-label="Kolom persetujuan"><div><h3>Cash Management Dept</h3><div className="pc-signature-grid pc-finance"><section><b>Checked &amp; Code</b><span className="pc-signature-space"/><small>Finance Department</small></section><section><b>Approved</b><span className="pc-signature-space"/><small>Finance Department</small></section></div></div><div><h3>Requestor</h3><div className="pc-signature-grid"><section><b>Prepared by</b><span className="pc-signature-space"/><FormInput label="PIC" value={data.preparedBy} onChange={value=>update("preparedBy",value)}/></section><section><b>Approved by</b><span className="pc-signature-space"/><FormInput label="OIC" value={data.approvedBy} onChange={value=>update("approvedBy",value)}/></section><section><b>Approved by</b><span className="pc-signature-space"/><FormInput label="RH" value={data.rh} onChange={value=>update("rh",value)}/></section></div></div></section>
     </div>
    </div>
   </fieldset>
   <p className="pc-footer pc-no-print">Draft disimpan saat menekan Simpan Draft. Kolom persetujuan tetap kosong sampai diproses oleh pihak terkait.</p>
  </>:null}
 </main>;
}
