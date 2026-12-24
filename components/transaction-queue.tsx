"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowLeft,Barcode,Check,ChevronRight,Clock,Minus,Plus,RefreshCw,ShoppingCart,Trash2,X} from "lucide-react";
import {addLine,categories,maskMember,rupiah,totalLines,validateDraft,transition,type QueueActor,type QueueCategory,type QueueLine,type QueueOrder,type QueueProduct,type QueueStatus} from "@/lib/transaction-queue";
import {createQueueLookup} from "@/lib/transaction-queue-match";
import {demoCatalog} from "@/lib/transaction-queue-demo";
import styles from "./transaction-queue.module.css";
const sampleActor:QueueActor={id:"demo-sales",name:"Sales Demo",cashier:false};
const sampleCashier:QueueActor={id:"demo-cashier",name:"Kasir Demo",cashier:true};
const statusText:Record<QueueStatus,string>={waiting:"Menunggu kasir",checking:"Sedang dicek",completed:"Selesai di kasir",cancelled:"Dibatalkan"};
const demoStaff=[{id:"S001",name:"Sales Demo"},{id:"S002",name:"Sales Demo 2"}];
const DEMO_KEY="m238-transaction-queue-demo-v1";
const time=(s:string)=>new Date(s).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"});
function uid(){return typeof crypto.randomUUID==="function"?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("")}
async function api(url:string,body?:unknown){const res=await fetch(url,{cache:"no-store",...(body?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{})});const data=await res.json();if(!res.ok)throw Error(data.error||"Belum berhasil.");return data}
function Camera({onCode,onClose,title="Scan barang"}:{onCode:(value:string)=>void;onClose:()=>void;title?:string}){
 const video=useRef<HTMLVideoElement>(null),[error,setError]=useState("Menyalakan kamera...");
 const callbacks=useRef({onCode,onClose});callbacks.current={onCode,onClose};
 useEffect(()=>{let stopped=false,done=false,controls:{stop:()=>void}|null=null;
 const stop=()=>{stopped=true;controls?.stop();const stream=video.current?.srcObject;if(stream instanceof MediaStream)stream.getTracks().forEach(t=>t.stop())};
 void (async()=>{try{const {BrowserMultiFormatReader}=await import("@zxing/browser");if(stopped||!video.current)return;
 const reader=new BrowserMultiFormatReader();controls=await reader.decodeFromConstraints({audio:false,video:{facingMode:{ideal:"environment"}}},video.current,(result)=>{if(result&&!done&&!stopped){done=true;stop();callbacks.current.onCode(result.getText());callbacks.current.onClose()}});
 if(stopped)controls.stop();else setError("Arahkan barcode UPC/EAN ke dalam kamera.");
 }catch{if(!stopped)setError("Kamera tidak tersedia. Pakai kolom kode atau scanner USB/Bluetooth.")}})();return stop},[]);
 return <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={title}><section className={styles.camera}><header><h2>{title}</h2><button aria-label="Tutup kamera" onClick={onClose}><X/></button></header><video ref={video} muted playsInline/><p>{error}</p><button onClick={onClose}>Kembali ke keranjang</button></section></div>
}
function QueueQR({id}:{id:string}){
 const [qr,setQR]=useState<{path:string;size:number}|null>(null);
 useEffect(()=>{let active=true;void import("@zxing/library").then(({QRCodeWriter,BarcodeFormat})=>{const matrix=new QRCodeWriter().encode("M238Q:"+id,BarcodeFormat.QR_CODE,0,0,new Map());let path="";for(let y=0;y<matrix.getHeight();y++)for(let x=0;x<matrix.getWidth();x++)if(matrix.get(x,y))path+="M"+x+" "+y+"h1v1h-1z";if(active)setQR({path,size:matrix.getWidth()})}).catch(()=>{});return()=>{active=false}},[id]);
 return qr?<svg role="img" aria-label="QR antrean M238" className={styles.qr} viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges"><rect width={qr.size} height={qr.size} fill="white"/><path d={qr.path} fill="#142039"/></svg>:null;
}
export default function TransactionQueue({demo=false}:{demo?:boolean}){
 const[actor,setActor]=useState<QueueActor|null>(demo?sampleActor:null),[products,setProducts]=useState<QueueProduct[]>(demo?demoCatalog:[]),[aliases,setAliases]=useState<Record<string,string>>({}),[staff,setStaff]=useState(demo?demoStaff:[]),[loading,setLoading]=useState(!demo),[catalogDate,setCatalogDate]=useState("");
 const[tab,setTab]=useState<"cart"|"queue">("cart"),[category,setCategory]=useState<QueueCategory|"Semua">("Semua"),[query,setQuery]=useState(""),[scan,setScan]=useState(""),[camera,setCamera]=useState<"product"|"queue"|null>(null),[suggestions,setSuggestions]=useState<QueueProduct[]>([]),[notice,setNotice]=useState(""),[error,setError]=useState(""),[manual,setManual]=useState<QueueProduct|null>(null),[manualPrice,setManualPrice]=useState("");
 const[lines,setLines]=useState<QueueLine[]>([]),[salesName,setSalesName]=useState(demo?demoStaff[0].name:""),[salesCode,setSalesCode]=useState(demo?"S001":""),[member,setMember]=useState(""),[nonMember,setNonMember]=useState(true),[orders,setOrders]=useState<QueueOrder[]>([]),[busy,setBusy]=useState(false),[selected,setSelected]=useState<string|null>(null),[checked,setChecked]=useState<string[]>([]),[filter,setFilter]=useState<"active"|"done">("active"),[queueCode,setQueueCode]=useState("");
 const idRef=useRef<string|null>(null),lock=useRef(false);
 const readDemo=()=>{try{const x=JSON.parse(localStorage.getItem(DEMO_KEY)||"[]");return Array.isArray(x)?x as QueueOrder[]:[]}catch{return []}};
 const saveDemo=(next:QueueOrder[])=>{localStorage.setItem(DEMO_KEY,JSON.stringify(next));setOrders(next)};
 const load=async()=>{if(demo){setOrders(readDemo());return}try{const r=await api("/api/transaction-queue");setOrders(r.orders);setActor(r.actor)}catch(e){setError((e as Error).message)}};
 useEffect(()=>{if(demo){void load();return}let active=true;api("/api/transaction-queue/catalog").then(r=>{if(!active)return;setProducts(r.products);setAliases(r.aliases);setStaff(r.staff);setCatalogDate(r.updatedAt);setActor(r.actor);setSalesName(r.staff.find((s:{name:string})=>s.name===r.actor.name)?.name||"");setLoading(false)}).catch(e=>{if(active){setError(e.message);setLoading(false)}});return()=>{active=false}},[demo]);
 useEffect(()=>{if(tab!=="queue")return;void load();const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void load()},15000);return()=>window.clearInterval(timer)},[tab,demo]);
 const find=useMemo(()=>createQueueLookup(products,aliases),[products,aliases]);
 const results=useMemo(()=>products.filter(p=>(category==="Semua"||category===p.category)&&(!query||[p.name,p.sku,p.brand].some(value=>value.toLowerCase().includes(query.toLowerCase())))).slice(0,30),[products,category,query]);
 const add=(product:QueueProduct,price?:number)=>{
  if(product.price===null&&price===undefined){setManual(product);setManualPrice("");return}
  try{setLines(addLine(lines,product,price));setNotice(product.name+" masuk keranjang.");setError("");setSuggestions([]);setScan("");setManual(null)}catch(e){setError((e as Error).message)}
 };
 const readCode=(code:string)=>{if(!code.trim())return;const match=find(code);setScan(code);setSuggestions(match.suggestions);if(match.product){add(match.product);return}setNotice("");setError(match.ambiguous?"Barcode punya beberapa varian. Pilih barang yang sesuai.":"Belum ditemukan. Cek saran atau cari nama/SAP.");setQuery("");};
 const editQty=(id:string,delta:number)=>setLines(prev=>prev.map(l=>l.product.id===id?{...l,qty:Math.min(99,l.qty+delta)}:l).filter(l=>l.qty>0));
 const submit=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError("");try{
  if(!nonMember&&!member.trim())throw Error("Isi nomor member MAP atau pilih non-member.");
  if(demo&&!nonMember&&member!=="DEMO1234")throw Error("Untuk preview gunakan DEMO1234, jangan nomor member customer asli.");
  const draft=validateDraft({salesName,salesCode,member:nonMember?"":member,lines});if(!idRef.current)idRef.current=uid();
  let order:QueueOrder;
  if(demo){const existing=readDemo(),now=new Date().toISOString();order={...draft,id:idRef.current,number:"A-"+String(existing.length+1).padStart(3,"0"),createdAt:now,updatedAt:now,createdBy:sampleActor.id,status:"waiting",revision:1};saveDemo([...existing,order])}
  else{const r=await api("/api/transaction-queue",{action:"create",id:idRef.current,salesName,salesCode,member:draft.member,lines:lines.map(l=>({id:l.product.id,qty:l.qty,unitPrice:l.unitPrice}))});order=r.order}
  setLines([]);setMember("");setNonMember(true);setNotice("Antrean "+order.number+" berhasil dibuat.");setSelected(order.id);setChecked([]);setTab("queue");idRef.current=null;await load();
 }catch(e){setError((e as Error).message)}finally{lock.current=false;setBusy(false)}};
 const change=async(order:QueueOrder,status:QueueStatus)=>{if(!actor||lock.current)return;lock.current=true;setBusy(true);setError("");try{
  if(status==="completed"&&checked.length!==order.lines.length)throw Error("Centang seluruh barang sebelum menyelesaikan.");
  if(demo){const current=readDemo();const next=current.map(o=>o.id===order.id?transition(o,actor,status,order.revision,new Date().toISOString()):o);saveDemo(next)}
  else await api("/api/transaction-queue",{action:"status",id:order.id,status,revision:order.revision,checked});
  setChecked([]);setNotice(statusText[status]);await load();
 }catch(e){setError((e as Error).message);await load()}finally{setBusy(false);lock.current=false}};
 const scanQueue=async(code:string)=>{try{let currentOrders=orders;if(!demo){const result=await api("/api/transaction-queue");setOrders(result.orders);currentOrders=result.orders}else currentOrders=readDemo();const raw=code.trim(),id=raw.startsWith("M238Q:")?raw.slice(6):"";const matched=currentOrders.find(o=>id?o.id===id:o.number.toUpperCase()===raw.toUpperCase());if(!matched)throw Error("Nomor/QR antrean tidak ditemukan hari ini.");setSelected(matched.id);setChecked([]);setQueueCode("");setFilter(matched.status==="completed"||matched.status==="cancelled"?"done":"active");setError("");setNotice("Antrean "+matched.number+" dibuka.")}catch(e){setError((e as Error).message)}};
 const current=orders.find(o=>o.id===selected),active=orders.filter(o=>o.status==="waiting"||o.status==="checking"),visible=filter==="active"?active:orders.filter(o=>o.status==="completed"||o.status==="cancelled");
 const displayMember=(o:QueueOrder)=>o.member.startsWith("••••")?o.member:maskMember(o.member);
 return <main className={styles.root}>
 <header className={styles.top}><a href={demo?"/transaction-queue-preview":"/"} aria-label="Kembali ke dashboard"><ArrowLeft size={22}/></a><div><span>DIGIMAP PIM 2 · M238</span><h1>Antrean Transaksi</h1></div><button onClick={()=>void load()} aria-label="Perbarui antrean"><RefreshCw size={21}/></button></header>
 {demo?<aside className={styles.demo}><b>PREVIEW • data contoh</b><span>Tes alur tanpa mengubah transaksi asli. Simulasi tersimpan di browser ini.</span><div><button onClick={()=>{setActor(sampleActor);setTab("cart")}} aria-pressed={!actor?.cashier}>Mode Sales</button><button onClick={()=>{setActor(sampleCashier);setTab("queue")}} aria-pressed={actor?.cashier}>Mode Kasir</button></div></aside>:null}
 <div className={styles.tabs}><button onClick={()=>{setTab("cart");setError("");setNotice("")}} aria-pressed={tab==="cart"}><ShoppingCart size={20}/> Keranjang {lines.length?("("+lines.reduce((s,l)=>s+l.qty,0)+")"):""}</button><button onClick={()=>{setTab("queue");setSelected(null);setError("");setNotice("")}} aria-pressed={tab==="queue"}><Clock size={20}/> Antrean {active.length?("("+active.length+")"):""}</button></div>
 {error&&<aside className={styles.error} role="alert">{error}</aside>}{notice&&<aside className={styles.notice} role="status"><Check size={17}/>{notice}</aside>}
 {tab==="cart"?<div className={styles.grid}>
 <section className={styles.card}><div className={styles.title}><div><small>STEP 1</small><h2>Tambah belanja</h2></div><button className={styles.primary} onClick={()=>setCamera("product")} disabled={loading||!products.length}><Barcode size={20}/> Scan</button></div>
 <form className={styles.scan} onSubmit={e=>{e.preventDefault();readCode(scan)}}><input value={scan} onChange={e=>setScan(e.target.value)} placeholder="Scan barcode / ketik SAP" aria-label="Barcode atau SAP" autoComplete="off"/><button type="submit" disabled={!scan||loading}>Tambah</button></form>
 {demo&&<details className={styles.examples}><summary>Kode contoh untuk tes scan</summary><div>{["100000000001","8992765524148","050036407533","100000000003","100000000004"].map(v=><button key={v} onClick={()=>readCode(v)}>{v}</button>)}</div></details>}
 {suggestions.length>0&&<div className={styles.suggest}><b>Verifikasi varian sebelum tambah</b>{suggestions.map(p=><button key={p.id} onClick={()=>add(p)}>{p.name} · {p.sku}</button>)}</div>}
 <input className={styles.search} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama, artikel, model, atau brand..."/>
 <div className={styles.chips}>{(["Semua",...categories] as const).map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}</button>)}</div>
 <div className={styles.catalog}>{loading?<p>Memuat pricelist aktif…</p>:results.length?results.map(p=><button className={styles.product} key={p.id} onClick={()=>add(p)}><span><small>{p.category} · {p.brand}</small><b>{p.name}</b><i>{p.sku}</i></span><span><strong>{p.price===null?"Cek harga":rupiah(p.price)}</strong><Plus size={19}/></span></button>):<p>Tidak ada hasil. Coba nama atau SAP lainnya.</p>}</div>
 {catalogDate&&<small>Katalog dimuat {time(catalogDate)} WIB. Harga dan promo mengikuti pricelist aktif.</small>}
 </section>
 <section className={styles.card}><div className={styles.title}><div><small>STEP 2</small><h2>Keranjang customer</h2></div><span className={styles.badge}>{lines.reduce((sum,l)=>sum+l.qty,0)} item</span></div>
 <div className={styles.lines}>{lines.length?lines.map(l=><div key={l.product.id} className={styles.line}><div><small>{l.product.category}</small><b>{l.product.name}</b><i>{l.product.sku}{l.manualPrice?" · Harga perlu konfirmasi":""}</i><strong>{rupiah(l.unitPrice*l.qty)}</strong></div><div className={styles.qty}><button aria-label={"Kurangi "+l.product.name} onClick={()=>editQty(l.product.id,-1)}><Minus size={16}/></button><b>{l.qty}</b><button aria-label={"Tambah "+l.product.name} onClick={()=>editQty(l.product.id,1)}><Plus size={16}/></button><button aria-label={"Hapus "+l.product.name} onClick={()=>setLines(prev=>prev.filter(x=>x!==l))}><Trash2 size={17}/></button></div></div>):<div className={styles.empty}><ShoppingCart size={34}/><b>Keranjang masih kosong</b><span>Scan unit atau pilih barang dari katalog.</span></div>}</div>
 <label>Nama sales<select value={salesName} onChange={e=>{setSalesName(e.target.value);setSalesCode(demo?staff.find(s=>s.name===e.target.value)?.id||"":"")}}><option value="">Pilih staff</option>{staff.map(s=><option key={s.id} value={s.name}>{s.name}</option>)}</select></label>
 <label>Sales code staff<input value={salesCode} onChange={e=>setSalesCode(e.target.value)} placeholder="Isi sales code dari POS" maxLength={30}/></label>
 <div className={styles.member}><label><input type="checkbox" checked={nonMember} onChange={e=>{setNonMember(e.target.checked);if(e.target.checked)setMember("")}}/> Customer non-member MAP</label>{!nonMember&&<label>Nomor member MAP <input value={member} onChange={e=>setMember(e.target.value)} placeholder={demo?"DEMO1234":"Nomor member"} autoComplete="off" maxLength={32}/></label>}</div>
 <div className={styles.total}><span>Total pembelanjaan</span><strong>{rupiah(totalLines(lines))}</strong></div>
 <button className={styles.primaryWide} disabled={busy||!lines.length||!salesName||!salesCode} onClick={()=>void submit()}> {busy?"Menyimpan…":"Masukkan Antrean Kasir"} <ChevronRight size={20}/></button>
 <small>Belum dibayar dan tidak tercatat sebagai omzet. Kasir cek ulang & proses di POS.</small>
 </section></div>:<section className={styles.card}><div className={styles.title}><div><small>ANTRIAN BERSAMA</small><h2>Transaksi customer</h2></div><span className={styles.badge}>{active.length} aktif</span></div>
 <div className={styles.chips}><button aria-pressed={filter==="active"} onClick={()=>{setFilter("active");setSelected(null)}}>Aktif ({active.length})</button><button aria-pressed={filter==="done"} onClick={()=>{setFilter("done");setSelected(null)}}>Riwayat ({orders.length-active.length})</button></div>
 {actor?.cashier&&<form className={styles.scan} onSubmit={e=>{e.preventDefault();void scanQueue(queueCode)}}><input value={queueCode} onChange={e=>setQueueCode(e.target.value)} placeholder="Nomor A-001 atau QR antrean" aria-label="Kode antrean"/><button type="submit" disabled={!queueCode}>Buka</button><button type="button" onClick={()=>setCamera("queue")} aria-label="Scan QR antrean"><Barcode size={20}/></button></form>}
 {current?<div className={styles.detail}><button className={styles.back} onClick={()=>{setSelected(null);setChecked([])}}><ArrowLeft size={17}/> Semua antrean</button><div className={styles.title}><div><small>{time(current.createdAt)} WIB · {statusText[current.status]}</small><h2>{current.number}</h2></div><strong>{rupiah(current.total)}</strong></div>{current.status==="waiting"&&current.createdBy===actor?.id&&<div className={styles.queueQR}><QueueQR id={current.id}/><b>{current.number}</b><small>Tunjukkan QR ini ke kasir. Scan sekali untuk membuka seluruh isi keranjang.</small></div>}<p><b>{current.salesName}</b> · {current.salesCode}</p><p>Member MAP: {current.cashierId===actor?.id||current.createdBy===actor?.id?current.member||"Non-member":displayMember(current)}</p>{current.cashier&&<p>Kasir: {current.cashier}</p>}
 <div className={styles.lines}>{current.lines.map(l=><div key={l.product.id} className={styles.line}><div><small>{l.product.category} · {l.qty} × {rupiah(l.unitPrice)}</small><b>{l.product.name}</b><i>{l.product.sku}{l.manualPrice?" · Cek harga POS":""}</i><strong>{rupiah(l.qty*l.unitPrice)}</strong></div>{current.status==="checking"&&current.cashierId===actor?.id&&<label className={styles.check}><input type="checkbox" checked={checked.includes(l.product.id)} onChange={e=>setChecked(prev=>e.target.checked?[...prev,l.product.id]:prev.filter(x=>x!==l.product.id))}/> Sesuai</label>}</div>)}</div>
 {current.status==="waiting"&&actor?.cashier&&<button className={styles.primaryWide} disabled={busy} onClick={()=>void change(current,"checking")}>Ambil untuk dicek</button>}
 {current.status==="checking"&&current.cashierId===actor?.id&&<><p className={styles.hint}>Centang setelah fisik, SKU, harga, promo dan member dipastikan. Selesaikan setelah POS berhasil.</p><button className={styles.primaryWide} disabled={busy||checked.length!==current.lines.length} onClick={()=>void change(current,"completed")}>Tandai selesai di POS ({checked.length}/{current.lines.length})</button><button className={styles.secondary} disabled={busy} onClick={()=>void change(current,"waiting")}>Kembalikan ke antrean</button></>}
 {current.status==="waiting"&&(actor?.cashier||actor?.id===current.createdBy)&&<button className={styles.cancel} disabled={busy} onClick={()=>{if(window.confirm("Batalkan antrean ini? Riwayat tetap tersimpan."))void change(current,"cancelled")}}>Batalkan antrean</button>}
 </div>:visible.length?visible.slice().reverse().map(o=><button key={o.id} className={styles.order} onClick={()=>{setSelected(o.id);setChecked([])}}><span><small>{time(o.createdAt)} WIB · {statusText[o.status]}</small><b>{o.number} · {o.salesName}</b><i>{o.lines.reduce((sum,l)=>sum+l.qty,0)} item · {displayMember(o)}</i></span><span><strong>{rupiah(o.total)}</strong><ChevronRight size={18}/></span></button>):<div className={styles.empty}><Clock size={34}/><b>Belum ada antrean</b><span>Keranjang yang dikirim sales tampil di sini.</span></div>}
 </section>}
 {camera&&<Camera title={camera==="queue"?"Scan QR antrean":"Scan barang"} onCode={camera==="queue"?code=>void scanQueue(code):readCode} onClose={()=>setCamera(null)}/>}
 {manual&&<div className={styles.overlay}><section className={styles.camera}><header><h2>Konfirmasi harga VAS</h2><button onClick={()=>setManual(null)}><X/></button></header><p>{manual.name} · {manual.sku}</p><p>Harga belum ada di sumber jual aktif. Masukkan nominal sesuai POS, wajib dicek ulang kasir.</p><input type="number" inputMode="numeric" value={manualPrice} onChange={e=>setManualPrice(e.target.value)} placeholder="Harga rupiah"/><button className={styles.primaryWide} onClick={()=>add(manual,Number(manualPrice))}>Tambah harga konfirmasi</button></section></div>}
 </main>
}
