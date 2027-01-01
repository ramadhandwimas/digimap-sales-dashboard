"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ChevronRight,UserRoundPlus,Users,Check,RefreshCw} from "lucide-react";
type Staff={row:number;id:string;name:string;position:string;share:number;locked:boolean};
type Draft={row:number;id:string;name:string;position:string};
type Model={members:Staff[];emptyRows:number[];roles:{position:string;share:number}[];revision:string;shareTotal:number;today:string;preview:boolean;history:{date:string;actor:string;operation:string}[]};
const pct=(v:number)=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:2}).format(v*100)+"%";
const field="m238-roster-field";
const draftFrom=(value:Model)=>value.members.filter(x=>!x.locked).map(({row,id,name,position})=>({row,id,name,position}));
const label=(p:Draft|Staff)=>p.name||"Staff baru";
export function StaffRosterEntry({onOpen,desktop=false}:{onOpen:()=>void;desktop?:boolean}){
 const[allowed,setAllowed]=useState(false);
 useEffect(()=>{const controller=new AbortController();fetch("/api/spv/staff-roster?access=1",{cache:"no-store",signal:controller.signal}).then(r=>setAllowed(r.ok)).catch(()=>{});return()=>controller.abort()},[]);
 if(!allowed)return null;
 return desktop?<button type="button" className="flex w-full items-center gap-3 rounded-xl border p-4 text-left" onClick={onOpen}><Users size={20}/><span className="flex-1"><b>Kelola Staff</b><small className="block text-slate-500">NIK, nama, posisi dan mutasi</small></span><ChevronRight size={18}/></button>:<section className="m238-settings-group"><h2>Data Tim</h2><div className="m238-settings-list"><button type="button" onClick={onOpen}><span className="m238-settings-icon"><Users size={19}/></span><span className="m238-settings-copy"><strong>Kelola Staff</strong><small>NIK, nama, posisi dan mutasi</small></span><ChevronRight size={18}/></button></div></section>
}
export default function StaffRosterSettings({onBusyChange,onChanged}:{onBusyChange?:(busy:boolean)=>void;onChanged?:()=>void|Promise<void>}){
 const [model,setModel]=useState<Model|null>(null),[draft,setDraft]=useState<Draft[]>([]),[effectiveDate,setEffectiveDate]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState(""),[error,setError]=useState(""),[edit,setEdit]=useState<{value:Draft;kind:"edit"|"replace"|"add";old?:Staff}|null>(null),[review,setReview]=useState(false);
 const active=useRef(false);
 const load=async()=>{setLoading(true);setError("");setNotice("");setReview(false);setEdit(null);try{const r=await fetch("/api/spv/staff-roster",{cache:"no-store"}),d=await r.json();if(!r.ok)throw Error(d.error||"Roster belum tersedia.");setModel(d);setDraft(draftFrom(d));setEffectiveDate(d.today)}catch(e){setError(e instanceof Error?e.message:"Roster belum tersedia.")}finally{setLoading(false)}};
 useEffect(()=>{void load()},[]);
 const base=model?draftFrom(model):[],dirty=JSON.stringify([...draft].sort((a,b)=>a.row-b.row))!==JSON.stringify(base);
 const share=(p:Draft)=>model?.roles.find(r=>r.position===p.position)?.share??0,total=draft.reduce((a,p)=>a+share(p),0),validTotal=Math.abs(total-1)<1e-7;
 const changed:{before:Draft|null;after:Draft|null}[]=[...base.flatMap<{before:Draft|null;after:Draft|null}>(p=>{const after=draft.find(x=>x.row===p.row);return !after?[{before:p,after:null}]:JSON.stringify(p)!==JSON.stringify(after)?[{before:p,after}]:[]}),...draft.filter(p=>!base.some(x=>x.row===p.row)).map(after=>({before:null,after}))];
 const occupied=new Set([...draft.map(x=>x.row),...(model?.members.filter(x=>x.locked).map(x=>x.row)||[])]),free=model?[...model.emptyRows,...base.map(x=>x.row)].sort((a,b)=>a-b).find(row=>!occupied.has(row)):undefined;
 const startEdit=(p:Draft,kind:"edit"|"replace")=>{setError("");setNotice("");setReview(false);setEdit({kind,value:kind==="replace"?{...p,id:"",name:""}:{...p},old:model?.members.find(x=>x.row===p.row)})};
 const applyEdit=()=>{if(!edit)return;const p={...edit.value,id:edit.value.id.trim(),name:edit.value.name.trim()};if(!/^\d{6,10}$/.test(p.id)||!p.name||p.name.length>100||!model?.roles.some(r=>r.position===p.position)){setError("Lengkapi NIK 6–10 digit, nama dan posisi.");return}if(edit.kind==="replace"&&p.id===edit.old?.id){setError("Masukkan NIK staff pengganti yang berbeda.");return}if(draft.some(x=>x.row!==p.row&&x.id===p.id)||model?.members.some(x=>x.locked&&x.id===p.id)){setError("NIK sudah terdaftar.");return}setDraft(d=>[...d.filter(x=>x.row!==p.row),p].sort((a,b)=>a.row-b.row));setEdit(null);setReview(false);setError("")};
 const save=async()=>{if(active.current||!model||!review||!dirty||!validTotal)return;active.current=true;setBusy(true);onBusyChange?.(true);setError("");setNotice("");try{
  const r=await fetch("/api/spv/staff-roster",{method:"POST",headers:{"content-type":"application/json"},cache:"no-store",body:JSON.stringify({revision:model.revision,staff:draft,effectiveDate,confirm:true,integrationTest:model.preview})}),d=await r.json();
  if(!r.ok||!d.ok)throw Error(d.error||"Penyimpanan gagal.");
  if(d.preview){setNotice(d.message);setReview(false);return}
  if(!d.verified)throw Error("Penyimpanan belum terverifikasi. Muat ulang sebelum mencoba lagi.");
  setReview(false);await load();setNotice(d.message);window.dispatchEvent(new Event("m238:data-activity"));try{await onChanged?.()}catch{}
 }catch(e){setError(e instanceof Error?e.message:"Penyimpanan belum terverifikasi.");setReview(false)}finally{active.current=false;setBusy(false);onBusyChange?.(false)}};
 if(loading&&!model)return <p role="status" className="m238-roster-status">Memuat staff dari Config…</p>;
 if(!model)return <div className="m238-roster"><p role="alert">{error}</p><button className="m238-roster-secondary" onClick={load}>Muat ulang</button></div>;
 return <section className="m238-roster" aria-label="Kelola Staff">
  {model.preview&&<p role="status" className="m238-roster-preview">Preview · tes simpan menguji koneksi Sheets; data asli dikembalikan secara atomik.</p>}
  <div className="m238-roster-overview"><div><span>Staff dikelola</span><strong>{draft.length}</strong></div><div><span>Bobot target</span><strong className={validTotal?"m238-roster-good":"m238-roster-warn"}>{pct(total)}</strong></div></div>
  <p className="m238-roster-help">Untuk mutasi, pilih staff lama lalu masukkan NIK dan nama penggantinya. Penjualan lama tidak dipindahkan ke NIK baru.</p>
  <label className="m238-roster-label">Berlaku untuk laporan mulai<input className={field} type="date" min={model.today} value={effectiveDate} onChange={e=>{setEffectiveDate(e.target.value);setReview(false)}} disabled={busy||review}/></label>
  <p className="m238-roster-help">Setelah simpan, roster Config dan login baru langsung diperbarui. Tanggal di atas menentukan roster untuk periode laporan.</p>
  {error&&<p role="alert" className="m238-roster-error">{error}</p>}{notice&&<p role="status" className="m238-roster-notice"><Check size={17}/>{notice}</p>}
  {!edit&&!review&&<><div className="m238-roster-list">
   {draft.map(p=><article key={p.row} className="m238-roster-person"><div className="m238-roster-person-top"><div className="m238-roster-avatar">{label(p).split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}</div><div className="m238-roster-person-copy"><strong>{label(p)}</strong><small>{p.id} · {p.position}</small></div><b>{pct(share(p))}</b></div><div className="m238-roster-actions"><button disabled={busy||review||!!edit} onClick={()=>startEdit(p,"edit")}>Edit data</button><button disabled={busy||review||!!edit} onClick={()=>startEdit(p,"replace")}>Mutasi / Ganti</button><button disabled={busy||review||!!edit} className="m238-roster-warn" onClick={()=>{setDraft(d=>d.filter(x=>x.row!==p.row));setReview(false);setNotice("");setError("")}}>Keluar</button></div></article>)}
  </div>
  <button type="button" className="m238-roster-secondary" disabled={free===undefined||busy||review||!!edit} onClick={()=>{if(free!==undefined){setError("");setEdit({kind:"add",value:{row:free,id:"",name:"",position:model.roles[0]?.position||""}})}}}><UserRoundPlus size={18}/> Tambah Staff</button></>}
  {edit&&<div className="m238-roster-edit" role="group" aria-label="Form staff"><h3>{edit.kind==="replace"?"Staff Pengganti":edit.kind==="add"?"Tambah Staff":"Edit Data Staff"}</h3>{edit.kind==="replace"&&<p className="m238-roster-help">Menggantikan {edit.old?.name||"staff lama"}. NIK lama tetap tercatat pada penjualan dan riwayat.</p>}
  <label className="m238-roster-label">NIK<input className={field} inputMode="numeric" value={edit.value.id} readOnly={edit.kind==="edit"} onChange={e=>setEdit({...edit,value:{...edit.value,id:e.target.value}})}/></label>
  <label className="m238-roster-label">Nama lengkap<input className={field} value={edit.value.name} onChange={e=>setEdit({...edit,value:{...edit.value,name:e.target.value}})}/></label>
  <label className="m238-roster-label">Posisi<select className={field} value={edit.value.position} onChange={e=>setEdit({...edit,value:{...edit.value,position:e.target.value}})}>{model.roles.map(r=><option value={r.position} key={r.position}>{r.position} · {pct(r.share)}</option>)}</select></label>
  <div className="m238-roster-pair"><button className="m238-roster-secondary" onClick={()=>{setEdit(null);setError("")}}>Batal</button><button className="m238-roster-primary" onClick={applyEdit}>Terapkan ke draft</button></div></div>}
  <details className="m238-roster-protected"><summary>Data yang dilindungi · {model.members.filter(x=>x.locked).length}</summary>{model.members.filter(x=>x.locked).map(p=><div key={p.id}><strong>{p.name}</strong><small>{p.position}</small></div>)}</details>
  {dirty&&!validTotal&&<p role="alert" className="m238-roster-error">Bobot draft belum 100%. Seimbangkan posisi sebelum menyimpan.</p>}
  {review&&<section className="m238-roster-edit" aria-label="Konfirmasi perubahan"><h3>Tinjau perubahan</h3><p className="m238-roster-help">Berlaku {effectiveDate} · {changed.length} perubahan. Tidak mengubah transaksi lama.</p>{changed.map((c,i)=><div className="m238-roster-change" key={i}><small>{c.before?"Sebelum":"Staff baru"}</small><b>{c.before?c.before.name+" · "+c.before.id:"—"}</b><small>Sesudah</small><b>{c.after?c.after.name+" · "+c.after.id:"Mutasi keluar"}</b></div>)}<div className="m238-roster-pair"><button className="m238-roster-secondary" disabled={busy} onClick={()=>setReview(false)}>Kembali</button><button className="m238-roster-primary" disabled={busy} onClick={save}>{busy?"Memverifikasi…":model.preview?"Tes simpan":"Konfirmasi Simpan"}</button></div></section>}
  {!review&&<button className="m238-roster-primary" disabled={!dirty||!validTotal||!effectiveDate||busy||!!edit||loading} onClick={()=>{setReview(true);setError("");setNotice("")}}>Tinjau & Simpan</button>}
  <button className="m238-roster-secondary" disabled={busy||loading||!!edit||review} onClick={()=>{if(!dirty||window.confirm("Buang perubahan draft dan muat ulang Config?"))void load()}}><RefreshCw size={16}/> Muat ulang Config</button>
  {model.history.length>0&&<details className="m238-roster-protected"><summary>Riwayat mutasi terakhir</summary>{model.history.map(h=><div key={h.operation}><strong>{h.date}</strong><small>{h.actor}</small></div>)}</details>}
 </section>
}
export function DesktopStaffRosterSettings(){const[open,setOpen]=useState(false),[busy,setBusy]=useState(false);return open?<div className="space-y-3"><button className="m238-roster-secondary" disabled={busy} onClick={()=>setOpen(false)}><ArrowLeft size={16}/>Kembali ke Settings</button><StaffRosterSettings onBusyChange={setBusy}/></div>:<StaffRosterEntry desktop onOpen={()=>setOpen(true)}/>}

