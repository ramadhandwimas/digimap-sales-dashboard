"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import dynamic from "next/dynamic";
import SpvMenuLink from "@/components/spv-menu-link";
import MobileVersionSwitch from "@/components/mobile-version-switch";
const MobileOperations=dynamic(()=>import("@/components/mobile-operations"),{ssr:false,loading:()=> <div className="m238m-card">Memuat Mading…</div>});
const VercelLimitPanel=dynamic(()=>import("@/components/vercel-limit-panel"),{ssr:false});
const NetlifyCreditPanel=dynamic(()=>import("@/components/netlify-credit-panel"),{ssr:false});
const StockRequestMd=dynamic(()=>import("@/components/stock-request-md"));
const AccessoryPricelistUpload=dynamic(()=>import("@/components/accessory-pricelist-upload"));
const VasPricelistUpload=dynamic(()=>import("@/components/vas-pricelist-upload"));
const CopasInvoiceCheck=dynamic(()=>import("@/components/copas-invoice-check"));
const DailySalesTools=dynamic(()=>import("@/components/m238-data-actions").then(module=>module.DailySalesDataActions));
const SohTools=dynamic(()=>import("@/components/m238-data-actions").then(module=>module.SohDataActions));
const ExchangeInvoiceInput=dynamic(()=>import("@/components/exchange-invoice-input"));
const DataCopasRepair=dynamic(()=>import("@/components/data-copas-repair"));
const DataHealthCenter=dynamic(()=>import("@/components/data-health-center"));
const ActivityHistory=dynamic(()=>import("@/components/activity-history"));
const LoginActivityPanel=dynamic(()=>import("@/components/login-activity-panel"));
const TomJerryLabels=dynamic(()=>import("@/components/tom-jerry-labels"));
const M996CompileReport=dynamic(()=>import("@/components/m996-compile-report"));
import {Activity,Box,ChevronLeft,ChevronRight,CreditCard,History,LogOut,Mail,MessageCircle,Settings,Type,Users,WalletCards,FileSpreadsheet,Smartphone,WandSparkles,Palette,Check,ReceiptText,Upload,CalendarCheck,Trash2,Building2} from "lucide-react";

type ThemePreset="classic"|"midnight"|"aurora"|"playful"|"graphite"|"sunset"|"forest"|"mono"|"webhero"|"mecha"|"alliance";
type MotionPreset="instant"|"minimal"|"smooth"|"dynamic"|"cinematic";
type MotionStyle="clean"|"ios-spring"|"glass-flow"|"playful-bounce"|"executive"|"stagger"|"blur"|"elastic"|"fade-up"|"zoom-soft"|"slide-flow"|"float";
type FontPreset="system"|"rounded"|"compact"|"modern"|"editorial"|"tech"|"soft"|"bold"|"mono";

type Screen="mading"|"netlify-limit"|"vercel-limit"|"kasir"|"tom-jerry"|"sales-tools"|"stock-tools"|"team-tools"|"menu"|"settings"|"data-health"|"activity-history"|"login-history"|"m996-compile"|"stock-request"|"pricelist"|"vas-pricelist"|"device-pricelist"|"copas-repair"|"appearance"|"copas-invoices"|"exchange"|"spw-upload"|"cutoff"|"spw-clear"|"soh-upload"|"soh-clear";

export default function MoreScreen({theme,motion,motionStyle,font,onTheme,onMotion,onMotionStyle,onFont,onAction,onBusyChange,onChanged,period,periodMode,selectedWeek,activeRange,initialScreen="menu"}:{initialScreen?:"menu"|"kasir"|"settings";theme:ThemePreset;motion:MotionPreset;motionStyle:MotionStyle;font:FontPreset;onTheme:(v:ThemePreset)=>void;onMotion:(v:MotionPreset)=>void;onMotionStyle:(v:MotionStyle)=>void;onFont:(v:FontPreset)=>void;onAction:(action:string)=>void;onBusyChange?:(busy:boolean)=>void;onChanged?:()=>void|Promise<void>;period:string;periodMode:"month"|"week";selectedWeek:string;activeRange:{from:string;to:string}|null}){
 const[screen,setScreen]=useState<Screen>(initialScreen),[busy,setBusy]=useState(false);
 const[trail,setTrail]=useState<Screen[]>(initialScreen==="menu"?[]:["menu"]);
 const headingRef=useRef<HTMLHeadingElement>(null);
 const changeBusy=useCallback((value:boolean)=>{setBusy(value);onBusyChange?.(value)},[onBusyChange]);
 useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});headingRef.current?.focus({preventScroll:true})},[screen]);
 const navigate=(next:Screen)=>{if(!busy){setTrail(previous=>[...previous,screen]);setScreen(next)}};
 const goBack=(fallback:Screen)=>{if(!busy){setScreen(trail.at(-1)||fallback);setTrail(previous=>previous.slice(0,-1))}};
 const titles:Record<Screen,string>={"mading":"Mading","netlify-limit":"Limit Netlify","vercel-limit":"Limit Vercel","kasir":"Kasir","tom-jerry":"Tom & Jerry","sales-tools":"Data Penjualan","stock-tools":"Stok Toko","team-tools":"Team & Aktivitas","login-history":"Riwayat Login",menu:"More",settings:"Settings","data-health":"Cek Masalah Data","activity-history":"Riwayat Aktivitas","m996-compile":"Compile Data M996","stock-request":"Stock Request MD",pricelist:"Pricelist Aksesoris","vas-pricelist":"Perbarui Master VAS","device-pricelist":"Perbarui Master Device","copas-repair":"Perbaiki Data Copas",appearance:"Tampilan","copas-invoices":"Cek Invoice Exchange/Cancel",exchange:"No Exchange Invoice","spw-upload":"Upload SPW",cutoff:"Cut Off Data","spw-clear":"Clear SPW","soh-upload":"Upload SOH","soh-clear":"Clear SOH"};
 const subheading:Record<Screen,string>={"mading":"Performa toko, jadwal staff dan PIC O2O","netlify-limit":"Pemakaian kredit dan sisa kuota Free","vercel-limit":"Pemakaian, sisa kuota dan bonus Hobby","kasir":"Penjualan, data master, harga dan cetak","tom-jerry":"Cetak label produk No.110","sales-tools":"Upload, cutoff dan pengelolaan transaksi","stock-tools":"Stok tersedia, upload dan permintaan barang","team-tools":"Feedback, incentive dan akses staff","login-history":"Jumlah login staff per tanggal",menu:"Menu tambahan M238",settings:"Pengaturan tampilan, sistem, limit dan riwayat","data-health":"Cari penyebab data kosong, N/A atau belum update","activity-history":"Upload dan perubahan data terbaru","m996-compile":"Detail penjualan khusus M996, tanpa M238","stock-request":"SOH, penjualan dan kebutuhan stok",pricelist:"Data Master / Accessories & VAS","vas-pricelist":"Master Provider & Protection, bukan harga jual","device-pricelist":"Master Apple Device, bukan harga jual","copas-repair":"Data Master / Perbaikan klasifikasi",appearance:"Tema, font dan animasi","copas-invoices":"Cek transaksi dan rapikan baris kosong",exchange:"Simpan nomor exchange, termasuk transaksi pending","spw-upload":"Penjualan M238 dan M996",cutoff:"Periksa dan simpan transaksi ke Data Copas","spw-clear":"Bersihkan data penjualan aktif","soh-upload":"Perbarui data stok toko","soh-clear":"Bersihkan data SOH aktif"};
 const pageHeader=(fallback:Screen)=>{const back=trail.at(-1)||fallback;return <header className="m238-settings-heading"><button type="button" disabled={busy} onClick={()=>goBack(fallback)} aria-label={`Kembali ke ${titles[back]}`}><ChevronLeft size={20}/></button><div><h1 ref={headingRef} tabIndex={-1}>{titles[screen]}</h1><p>{subheading[screen]}</p></div></header>};
 const openAction=(action:string)=>{
  if(busy)return;
  if(action==="transaction-queue"){window.location.assign("/transaction-queue?from=kasir&view=queue");return}
  if(action==="price-ticket"){window.location.assign("/price-ticket?from=kasir");return}
  if(action==="price-upload"){window.location.assign("/price-upload?from=kasir");return}
  if(Object.hasOwn(titles,action))navigate(action as Screen);else onAction(action)
 };


 const themes:{id:ThemePreset;name:string;desc:string}[]=[
  {id:"classic",name:"Classic iOS",desc:"Clean, ringan, familiar"},
  {id:"midnight",name:"Midnight Pro",desc:"Dark premium"},
  {id:"aurora",name:"Aurora",desc:"Glass & soft gradient"},
  {id:"playful",name:"Playful",desc:"Fun & colorful"},
  {id:"graphite",name:"Graphite",desc:"Industrial dark"},
  {id:"sunset",name:"Sunset",desc:"Warm & soft"},
  {id:"forest",name:"Forest",desc:"Calm green"},
  {id:"mono",name:"Mono OLED",desc:"High contrast"},
  {id:"webhero",name:"Web Hero",desc:"Red & blue sporty"},
  {id:"mecha",name:"Mecha",desc:"Industrial electric"},
  {id:"alliance",name:"Hero Alliance",desc:"Navy silver premium"}
 ];
 const motionLabels:Record<MotionPreset,string>={instant:"Instant",minimal:"Minimal",smooth:"Smooth",dynamic:"Dynamic",cinematic:"Cinematic"};
 const styleLabels:Record<MotionStyle,string>={clean:"Clean","ios-spring":"iOS Spring","glass-flow":"Glass Flow","playful-bounce":"Bounce",executive:"Executive",stagger:"Stagger",blur:"Blur",elastic:"Elastic","fade-up":"Fade Up","zoom-soft":"Soft Zoom","slide-flow":"Slide Flow",float:"Float"};
 const fontLabels:Record<FontPreset,string>={system:"System / iOS",rounded:"Rounded",compact:"Compact",modern:"Modern",editorial:"Editorial",tech:"Tech",soft:"Soft",bold:"Bold Display",mono:"Mono"};
 const activeTheme=themes.find(t=>t.id===theme);


 const categories=[
  {label:"Kasir",sub:"Data penjualan, data master, harga dan cetak",icon:ReceiptText,action:"kasir"},
  {label:"Stok Toko",sub:"SOH dan permintaan stok MD",icon:Box,action:"stock-tools"},
  {label:"Team & Aktivitas",sub:"Feedback, member, incentive dan login",icon:Users,action:"team-tools"},
  {label:"Settings",sub:"Tampilan, limit hosting dan pemeriksaan sistem",icon:Settings,action:"settings"},
 ] as const;
 const categoryItems={
  "sales-tools":[
   ["spw-upload","Upload SPW","Penjualan M238 dan M996",Upload],
   ["cutoff","Cut Off Data","Periksa sebelum disimpan ke Data Copas",CalendarCheck],
   ["exchange","No Exchange Invoice","Nomor exchange atau transaksi pending",ReceiptText],
   ["copas-invoices","Cek Invoice Exchange/Cancel","Periksa transaksi dan rapikan baris",FileSpreadsheet],
   ["m996-compile","Compile Data M996","Ringkasan penjualan khusus M996",Building2],
   ["bnpl","BNPL","BNPL & Trade-In",CreditCard],
   ["spw-clear","Clear SPW","Admin · memerlukan konfirmasi",Trash2],
  ],
  "stock-tools":[
   ["soh","SOH","Cek stock on hand",Box],
   ["soh-upload","Upload SOH","Perbarui data stok toko",Upload],
   ["stock-request","Stock Request MD","Compile SOH, sales week & lost ke email",Mail],
   ["soh-clear","Clear SOH","Admin · memerlukan konfirmasi",Trash2],
  ],
  "team-tools":[
   ["add-feedback","Feedback","Input feedback staff",MessageCircle],
   ["add-cx","CX & New Member","Input CX dan member",Users],
   ["incentive","Incentive","Estimasi incentive staff",WalletCards],
   ["login-history","Riwayat Login","Aktivitas akses staff dan filter tanggal",History],
  ],
 } as const;
 const cashierGroups=[
  ["Penjualan",[
   ["transaction-queue","Antrean Transaksi","Scan belanja customer dan kirim ke kasir",ReceiptText],
   ["mading","Mading","Performa toko, jadwal staff dan PIC O2O",CalendarCheck],
   ["sales-tools","Data Penjualan","Upload SPW, cut off, exchange, compile M996 dan BNPL",CalendarCheck],
  ]],
  ["Upload Harga Jual",[
   ["price-upload","Upload Data","Pricelist Device & ACC · update harga jual",Upload],
  ]],
  ["Data Master — bukan harga jual",[
   ["device-pricelist","Perbarui Master Device","Tambah artikel dan koreksi klasifikasi device",Upload],
   ["pricelist","Perbarui Master Aksesoris","Tambah artikel dan koreksi kategori/brand",FileSpreadsheet],
   ["vas-pricelist","Perbarui Master VAS","Tambah artikel Provider & Protection",FileSpreadsheet],
   ["copas-repair","Perbaiki Data Copas","Klasifikasi & voucher",WandSparkles],
  ]],
  ["Cetak",[
   ["price-ticket","Price Ticket","Preview, Word, dan cetak",ReceiptText],
   ["tom-jerry","Tom & Jerry","Cetak label No.110",FileSpreadsheet],
  ]],
 ] as const;
 if(screen==="kasir")return <div className="m238-settings">{pageHeader("menu")}{cashierGroups.map(([group,rows])=><section className="m238-settings-group" key={group}><h2>{group}</h2><div className="m238-settings-list">{rows.map(([action,title,description,Icon])=><button type="button" key={action} onClick={()=>openAction(action)}><span className="m238-settings-icon"><Icon size={19}/></span><span className="m238-settings-copy"><strong>{title}</strong><small>{description}</small></span><ChevronRight size={18}/></button>)}</div></section>)}</div>;
 if(screen==="sales-tools"||screen==="stock-tools"||screen==="team-tools")return <div className="m238-settings">{pageHeader(screen==="sales-tools"?"kasir":"menu")}<div className="m238-settings-list">{categoryItems[screen].map(([action,title,description,Icon])=><button type="button" key={action} onClick={()=>openAction(action)}><span className="m238-settings-icon"><Icon size={19}/></span><span className="m238-settings-copy"><strong>{title}</strong><small>{description}</small></span><ChevronRight size={18}/></button>)}</div>{(screen==="sales-tools"||screen==="stock-tools")&&<p className="m238-settings-hint">Clear hanya untuk SPV, Store Trainer, Kasir dan MT; memerlukan konfirmasi.</p>}</div>;

 if(screen==="mading")return <div className="m238-settings m238-settings-tool">{pageHeader("kasir")}<MobileOperations kind="mading" period={period} periodMode={periodMode} selectedWeek={selectedWeek} activeRange={activeRange}/></div>;
 if(screen==="vercel-limit")return <div className="m238-settings m238-settings-tool">{pageHeader("settings")}<VercelLimitPanel/></div>;
 if(screen==="netlify-limit")return <div className="m238-settings m238-settings-tool">{pageHeader("settings")}<NetlifyCreditPanel/></div>;
 if(screen==="stock-request")return <div className="m238-settings">{pageHeader("menu")}<StockRequestMd/></div>;
 if(screen==="data-health")return <div className="m238-settings m238-settings-tool">{pageHeader("menu")}<DataHealthCenter onOpen={action=>navigate(action as Screen)}/></div>;
 if(screen==="activity-history")return <div className="m238-settings m238-settings-tool">{pageHeader("menu")}<ActivityHistory/></div>;
 if(screen==="login-history")return <div className="m238-settings m238-settings-tool">{pageHeader("menu")}<LoginActivityPanel/></div>;
 if(screen==="m996-compile")return <div className="m238-settings m238-settings-tool">{pageHeader("menu")}<M996CompileReport/></div>;

 if(screen==="vas-pricelist")return <div className="m238-settings m238-settings-tool">{pageHeader("kasir")}<VasPricelistUpload onBusyChange={changeBusy}/></div>;
 if(screen==="pricelist"||screen==="device-pricelist"||screen==="copas-repair"||screen==="copas-invoices")return <div className="m238-settings m238-settings-tool">{pageHeader(screen==="copas-invoices"?"sales-tools":"kasir")}
  {screen==="copas-invoices"?<CopasInvoiceCheck onBusyChange={changeBusy} onChanged={onChanged}/>:screen==="copas-repair"?<DataCopasRepair onBusyChange={changeBusy} onChanged={onChanged}/>:<AccessoryPricelistUpload key={screen} kind={screen==="device-pricelist"?"device":"accessory"} onBusyChange={changeBusy}/>}
 </div>;

 if(screen==="exchange")return <div className="m238-settings m238-settings-tool">{pageHeader("sales-tools")}<section className="m238-settings-form"><ExchangeInvoiceInput onBusyChange={changeBusy} onSaved={()=>void onChanged?.()}/></section></div>;
 if(screen==="spw-upload"||screen==="cutoff"||screen==="spw-clear")return <div className="m238-settings m238-settings-tool">{pageHeader("sales-tools")}<DailySalesTools key={screen} tool={screen} onBusyChange={changeBusy} onChanged={onChanged||(()=>{})}/></div>;
 if(screen==="soh-upload"||screen==="soh-clear")return <div className="m238-settings m238-settings-tool">{pageHeader("stock-tools")}<SohTools key={screen} tool={screen} onBusyChange={changeBusy} onChanged={onChanged||(()=>{})}/></div>;

 if(screen==="appearance")return <div className="m238-settings">{pageHeader("settings")}
  <p className="m238-settings-hint">Perubahan langsung terlihat dan tersimpan di perangkat ini.</p>
  <section className="m238-settings-group"><h2>Tema</h2><div className="m238-theme-options">{themes.slice(0,3).map(t=><button type="button" key={t.id} data-preview={t.id} className={theme===t.id?"selected":""} aria-pressed={theme===t.id} onClick={()=>onTheme(t.id)}><span className="m238-theme-swatch"/><span><strong>{t.name}</strong><small>{t.desc}</small></span>{theme===t.id?<Check size={18}/>:null}</button>)}</div>
   <details className="m238-settings-advanced"><summary>Tema lainnya</summary><div className="m238-setting-chips">{themes.slice(3).map(t=><button type="button" key={t.id} aria-pressed={theme===t.id} onClick={()=>onTheme(t.id)}>{t.name}</button>)}</div></details>
  </section>
  <section className="m238-settings-group"><h2>Font</h2><div className="m238-setting-chips">{(["system","rounded","modern"] as FontPreset[]).map(id=><button type="button" key={id} aria-pressed={font===id} onClick={()=>onFont(id)}>{fontLabels[id]}</button>)}</div>
   <details className="m238-settings-advanced"><summary>Font lainnya</summary><div className="m238-setting-chips">{(["compact","editorial","tech","soft","bold","mono"] as FontPreset[]).map(id=><button type="button" key={id} aria-pressed={font===id} onClick={()=>onFont(id)}><Type size={16}/>{fontLabels[id]}</button>)}</div></details>
  </section>
  <section className="m238-settings-group"><h2>Animasi</h2><div className="m238-setting-chips">{([["instant","Instan"],["minimal","Ringan"],["smooth","Halus"]] as [MotionPreset,string][]).map(([id,label])=><button type="button" key={id} aria-pressed={motion===id} onClick={()=>onMotion(id)}>{label}</button>)}</div>
   <details className="m238-settings-advanced"><summary>Pengaturan animasi lanjutan</summary><p>Kecepatan</p><div className="m238-setting-chips">{(["dynamic","cinematic"] as MotionPreset[]).map(id=><button type="button" key={id} aria-pressed={motion===id} onClick={()=>onMotion(id)}>{motionLabels[id]}</button>)}</div><p>Gaya animasi</p><div className="m238-setting-chips">{(Object.keys(styleLabels) as MotionStyle[]).map(id=><button type="button" key={id} aria-pressed={motionStyle===id} onClick={()=>onMotionStyle(id)}>{styleLabels[id]}</button>)}</div></details>
  </section>
 </div>;

 if(screen==="tom-jerry")return <div className="m238-settings m238-settings-tool">{pageHeader("kasir")}<TomJerryLabels/></div>;

 if(screen==="settings")return <div className="m238-settings">{pageHeader("menu")}
  {([
   ["Pemeriksaan & Riwayat",[["vercel-limit","Limit Vercel","Kuota terpakai, sisa dan bonus sementara",Activity],["netlify-limit","Limit Netlify","Kredit terpakai, sisa limit dan jadwal reset",Activity],["data-health","Cek Masalah Data","Cari data kosong, N/A atau belum update",Activity],["activity-history","Riwayat Aktivitas","Upload dan perubahan data terbaru",History]]],
  ] as const).map(([group,rows])=><section className="m238-settings-group" key={group}><h2>{group}</h2><div className="m238-settings-list">{rows.map(([next,title,description,Icon])=><button type="button" key={next} onClick={()=>navigate(next)}><span className="m238-settings-icon"><Icon size={19}/></span><span className="m238-settings-copy"><strong>{title}</strong><small>{description}</small></span><ChevronRight size={18}/></button>)}</div></section>)}
  <section className="m238-settings-group"><h2>Preferensi</h2><div className="m238-settings-list"><button type="button" onClick={()=>navigate("appearance")}><span className="m238-settings-icon"><Palette size={19}/></span><span className="m238-settings-copy"><strong>Tampilan</strong><small>{activeTheme?.name||theme} · {fontLabels[font]} · {motionLabels[motion]}</small></span><ChevronRight size={18}/></button></div></section>
  <p className="m238-settings-hint">Menu operasional tersedia di Kasir dan Stok Toko.</p>
 </div>;

 return <div className="m238m-more m238m-more-direct">
  <div className="m238-more-heading"><div className="m238m-more-title"><strong>More</strong><span>Pilih kategori menu</span></div><MobileVersionSwitch value="new" compact disabled={busy}/></div>
  <div className="m238m-direct-menu m238-more-categories">
   {categories.map(({label,sub,icon:Icon,action})=><button type="button" key={action} onClick={()=>navigate(action)}>
    <span className="m238m-direct-icon"><Icon size={19}/></span>
    <span className="m238m-direct-copy"><strong>{label}</strong><small>{sub}</small></span>
    <ChevronRight size={18}/>
   </button>)}
   <SpvMenuLink/>
  </div>
  <div className="m238m-direct-menu m238-more-account"><button type="button" className="m238m-logout-row" onClick={()=>void fetch("/api/auth/logout",{method:"POST"}).finally(()=>{window.location.href="/login"})}>
    <span className="m238m-direct-icon"><LogOut size={19}/></span>
    <span className="m238m-direct-copy"><strong>Logout</strong><small>Keluar dari dashboard</small></span>
    <ChevronRight size={18}/>
   </button>
  </div>
 </div>
}
