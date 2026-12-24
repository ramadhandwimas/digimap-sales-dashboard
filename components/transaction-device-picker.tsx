"use client";
import {useMemo,useState} from "react";
import {Plus} from "lucide-react";
import {pickerView,lobLabel,variantLabels,type VariantField} from "@/lib/transaction-device-picker";
import {rupiah,type QueueProduct} from "@/lib/transaction-queue";
import styles from "./transaction-queue.module.css";
export default function TransactionDevicePicker({products,onAdd}:{products:QueueProduct[];onAdd:(p:QueueProduct)=>void}){
 const[lob,setLob]=useState(""),[model,setModel]=useState(""),[fields,setFields]=useState<Partial<Record<VariantField,string>>>({}),[skuId,setSkuId]=useState("");
 const view=useMemo(()=>pickerView(products,{lob,model,fields,skuId}),[products,lob,model,fields,skuId]);
 if(!view.lobs.length)return <p className={styles.hint}>Device belum ditemukan. Coba ubah pencarian atau scan kode SAP.</p>;
 const selectField=(key:VariantField,value:string)=>{const fieldIndex=view.fields.findIndex(f=>f.key===key);const prior=Object.fromEntries(view.fields.slice(0,fieldIndex).map(f=>[f.key,f.value]));setFields({...prior,[key]:value});setSkuId("")};
 return <section className={styles.devicePicker} aria-label="Pilih unit seperti Pricelist">
  <div className={styles.pickerTitle}><small>PILIH DEVICE</small><h3>Pilih model & varian</h3></div>
  <div className={styles.chips}>{view.lobs.map(l=><button key={l} aria-pressed={view.lob===l} onClick={()=>{setLob(l);setModel("");setFields({});setSkuId("")}}>{lobLabel(l)}</button>)}</div>
  <label>Model<select aria-label="Model device" value={view.model} onChange={e=>{setModel(e.target.value);setFields({});setSkuId("")}}>{view.models.map(m=><option key={m} value={m}>{m}</option>)}</select></label>
  <div className={styles.variantCard}><small>{lobLabel(view.lob).toUpperCase()}</small><h3>{view.model}</h3>
   {view.fields.map(f=><div key={f.key} className={styles.variantGroup}><label>{variantLabels[f.key]}</label><div className={styles.variantChips}>{f.options.map(value=><button key={value} aria-pressed={value===f.value} aria-label={variantLabels[f.key]+" "+value} onClick={()=>selectField(f.key,value)}>{value}</button>)}</div></div>)}
   {view.candidates.length>1&&<label>Pilih artikel yang tepat<select aria-label="Artikel device" value={view.selected?.id??""} onChange={e=>setSkuId(e.target.value)}><option value="">Pilih SAP / varian</option>{view.candidates.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name} · {p.price===null?"Cek harga":rupiah(p.price)}</option>)}</select></label>}
   {view.selected?<div className={styles.variantPrice}><span><small>SAP ARTICLE</small><b>{view.selected.sku}</b><span>{view.selected.name}</span></span><span><small>HARGA DEVICE</small><strong>{view.selected.price===null?"Cek harga":rupiah(view.selected.price)}</strong></span></div>:<p className={styles.hint}>Pilih artikel sebelum menambahkan, karena varian/harganya mungkin berbeda.</p>}
   <button className={styles.primaryWide} disabled={!view.selected||view.selected.price===null} onClick={()=>view.selected&&onAdd(view.selected)}><Plus size={18}/> Tambah ke Keranjang</button>
  </div>
 </section>
}
