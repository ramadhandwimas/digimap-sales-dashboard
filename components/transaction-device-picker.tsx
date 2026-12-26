"use client";
import {useMemo,useState} from "react";
import {Plus,RefreshCw} from "lucide-react";
import {pickerView,lobLabel,variantLabels,type VariantField} from "@/lib/transaction-device-picker";
import {rupiah,stockLimit,stockLabel,type QueueProduct} from "@/lib/transaction-queue";
import styles from "./transaction-queue.module.css";

export default function TransactionDevicePicker({products,onAdd,onStockRefresh,stockUpdated}:{products:QueueProduct[];onAdd:(p:QueueProduct)=>void;onStockRefresh:()=>void;stockUpdated:string}){
 const[lob,setLob]=useState(""),[model,setModel]=useState(""),[fields,setFields]=useState<Partial<Record<VariantField,string>>>({}),[skuId,setSkuId]=useState("");
 const view=useMemo(()=>pickerView(products,{lob,model,fields,skuId}),[products,lob,model,fields,skuId]);
 if(!view.lobs.length)return <p className={styles.hint}>Device belum ditemukan. Coba ubah pencarian atau scan kode SAP.</p>;
 const selectField=(key:VariantField,value:string)=>{const fieldIndex=view.fields.findIndex(f=>f.key===key);const prior=Object.fromEntries(view.fields.slice(0,fieldIndex).map(f=>[f.key,f.value]));setFields({...prior,[key]:value});setSkuId("")};
 const choices=view.fields.filter(f=>f.options.length>1);
 const fixed=view.fields.filter(f=>f.options.length===1);
 const selected=view.selected;
 const selectedStock=selected?(selected.soh!=null&&selected.availableStock!=null&&selected.soh===selected.availableStock&&selected.availableStock>0&&!selected.stockPendingCheck?selected.availableStock+" tersedia":stockLabel(selected)):"";
 const canAdd=Boolean(selected&&selected.price!==null&&stockLimit(selected)>0);
 return <section className={`${styles.devicePicker} ${styles.devicePickerCompact}`} aria-label="Pilih unit seperti Pricelist">
  <div className={styles.deviceStockToolbar}><span>{stockUpdated?"SOH "+stockUpdated:"SOH belum terverifikasi"}</span><button type="button" onClick={onStockRefresh} aria-label="Perbarui stok"><RefreshCw size={14}/> Perbarui</button></div>
  <div className={styles.chips} aria-label="Kategori device">{view.lobs.map(l=><button type="button" key={l} aria-pressed={view.lob===l} onClick={()=>{setLob(l);setModel("");setFields({});setSkuId("")}}>{lobLabel(l)}</button>)}</div>
  {view.models.length>1?<label className={styles.deviceModel}>Model<select aria-label="Model device" value={view.model} onChange={e=>{setModel(e.target.value);setFields({});setSkuId("")}}>{view.models.map(m=><option key={m} value={m}>{m}</option>)}</select></label>:<h3 className={styles.deviceModelTitle}>{view.model}</h3>}
  <div className={styles.deviceConfiguration}>
   {choices.map(f=><fieldset key={f.key} className={styles.compactVariantGroup}><legend>{variantLabels[f.key]}</legend><div className={styles.compactVariantChips}>{f.options.map(value=>{
    const stock=f.stock[value];const hint=stock.available?stock.available+" tersedia"+(stock.unknown?"+":""):stock.unknown?"SOH belum terbaca":stock.pending?"Perlu cek POS":"Stok 0";
    return <button type="button" key={value} aria-pressed={value===f.value} aria-label={variantLabels[f.key]+" "+value+" · "+hint} disabled={!stock.canChoose} onClick={()=>selectField(f.key,value)}>{value}{!stock.canChoose?<small>{stock.unknown?"Cek SOH":stock.pending?"Cek POS":"Habis"}</small>:null}</button>
   })}</div></fieldset>)}
   {fixed.length>0?<div className={styles.fixedDeviceSpecs} aria-label="Spesifikasi terpilih">{fixed.map(f=><span key={f.key} title={variantLabels[f.key]}>{f.value}</span>)}</div>:null}
   {view.candidates.length>1&&<label className={styles.deviceModel}>Artikel<select aria-label="Artikel device" value={selected?.id??""} onChange={e=>setSkuId(e.target.value)}><option value="">Pilih SAP / varian</option>{view.candidates.map(p=><option key={p.id} value={p.id} disabled={stockLimit(p)===0}>{p.sku} · {p.name} · {stockLabel(p)} · {p.price===null?"Cek harga":rupiah(p.price)}</option>)}</select></label>}
  </div>
  {selected?<div className={styles.deviceSelected} aria-label="Detail device terpilih"><div className={styles.deviceSelectedInfo}><small>SKU {selected.sku}</small>{selectedStock?<b className={styles.deviceStockStatus} data-available={stockLimit(selected)>0}>{selectedStock}</b>:null}</div><strong>{selected.price===null?"Cek harga":rupiah(selected.price)}</strong></div>:<p className={styles.hint}>Pilih artikel yang tepat terlebih dahulu.</p>}
  <button type="button" className={styles.primaryWide} disabled={!canAdd} onClick={()=>selected&&onAdd(selected)}><Plus size={18}/> Tambah ke Keranjang</button>
 </section>
}
