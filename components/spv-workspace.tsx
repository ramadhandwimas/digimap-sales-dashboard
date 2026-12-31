"use client";
import dynamic from "next/dynamic";
import {useEffect,useState} from "react";
import {ArrowLeft,ChevronRight,ClipboardCheck,Presentation,Wallet,BarChart3,CalendarDays,Target} from "lucide-react";
const loading=()=> <p role="status">Menyiapkan menu…</p>;
const PettyCash=dynamic(()=>import("@/components/petty-cash-workspace"),{loading});
const WeeklyReport=dynamic(()=>import("@/components/spv-weekly-report"),{loading});
const Presentasi=dynamic(()=>import("@/components/spv-presentation"),{loading});
const Schedule=dynamic(()=>import("@/components/spv-schedule"),{loading});
const MonthlyTarget=dynamic(()=>import("@/components/spv-monthly-target"),{loading});
type Menu="target"|"schedule"|"cash"|"weekly"|"presentation"|"checklist";
const menus=[{id:"target" as const,label:"Target Bulanan",description:"Atur target Total Sales, Device, Accessories dan VAS",icon:Target},{id:"cash" as const,label:"Petty Cash",description:"Draft, bukti pengeluaran dan pengajuan",icon:Wallet},{id:"weekly" as const,label:"Weekly Report",description:"Compare week to week, LOB, VAS dan target",icon:BarChart3},{id:"presentation" as const,label:"Presentasi M238",description:"Filter bulan, compare weekly dan unduh PPT",icon:Presentation},{id:"checklist" as const,label:"Ceklis Store",description:"Ceklis SPV dan Ceklis Staff",icon:ClipboardCheck},{id:"schedule" as const,label:"Schedule",description:"Susun jadwal mingguan, rekap shift dan share gambar",icon:CalendarDays}];
const spv="https://forms.office.com/pages/responsepage.aspx?id=iAw5Rakbn0eYpYaKADRxVqklIyFb72JDrV7GtVMqEcNUMUdNM1Q1VU4zTU9PTlpVTERHVUpZUk9BQS4u&route=shorturl";
const staff="https://forms.office.com/pages/responsepage.aspx?id=iAw5Rakbn0eYpYaKADRxVqklIyFb72JDrV7GtVMqEcNUQVpVV1hBVTdHTDVDWVlMRkE0V0lRVDQySS4u&route=shorturl";
export default function SpvWorkspace({initialAllowed=false}:{initialAllowed?:boolean}){
 const[allowed,setAllowed]=useState(initialAllowed),[checking,setChecking]=useState(!initialAllowed),[error,setError]=useState(""),[active,setActive]=useState<Menu|null>(null),[visited,setVisited]=useState<Menu[]>([]);
 useEffect(()=>{
  if(initialAllowed){sessionStorage.setItem("m238:spv-access","1");return}
  if(sessionStorage.getItem("m238:spv-access")==="1")setAllowed(true);
  const controller=new AbortController();
  fetch("/api/spv/petty-cash?access=1",{cache:"no-store",signal:controller.signal}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||"Menu SPV belum dapat dibuka.");sessionStorage.setItem("m238:spv-access","1");setAllowed(true)}).catch(e=>{if(e.name!=="AbortError"){sessionStorage.removeItem("m238:spv-access");setAllowed(false);setError(e.message)}}).finally(()=>{if(!controller.signal.aborted)setChecking(false)});
  return()=>controller.abort()
 },[initialAllowed]);
 const scrollTop=()=>{if(typeof window!=="undefined")window.scrollTo(0,0)};
 const open=(id:Menu)=>{setVisited(list=>list.includes(id)?list:[...list,id]);setActive(id);scrollTop()};
 const backToMenu=()=>{setActive(null);scrollTop()};
 return <main className="spv-workspace"><header className="spv-heading">{active?<button type="button" aria-label="Kembali ke Menu SPV" onClick={backToMenu}><ArrowLeft size={18}/>Menu SPV</button>:<a href="/?section=settings" aria-label="Kembali ke Settings"><ArrowLeft size={18}/>Settings</a>}<span>M238 / SPV</span></header><div className="spv-title"><h1>{active?menus.find(m=>m.id===active)?.label:"Menu SPV"}</h1><p>Digimap Pondok Indah Mall 2</p></div>{error&&!allowed?<p role="alert" className="spv-error">{error}</p>:!allowed?<p role="status">Memeriksa akses SPV…</p>:<>{checking?<p role="status" className="sr-only">Memastikan akses SPV…</p>:null}<nav className="spv-menu" aria-label="Menu SPV" hidden={active!==null}>{menus.map(({id,label,description,icon:Icon})=><button key={id} type="button" aria-pressed={active===id} onClick={()=>open(id)} className={active===id?"active":""}><Icon size={22}/><span><strong>{label}</strong><small>{description}</small></span><ChevronRight size={18}/></button>)}</nav>{visited.includes("cash")?<section hidden={active!=="cash"} className="spv-section" aria-label="Petty Cash"><PettyCash embedded/></section>:null}{active==="target"?<section className="spv-section" aria-label="Target Bulanan"><MonthlyTarget/></section>:null}{active==="weekly"?<section className="spv-weekly" aria-label="Weekly Report"><WeeklyReport/></section>:null}{visited.includes("presentation")?<section hidden={active!=="presentation"} className="spv-section" aria-label="Presentasi M238"><Presentasi/></section>:null}{visited.includes("schedule")?<section hidden={active!=="schedule"} className="spv-section" aria-label="Schedule"><Schedule/></section>:null}{active==="checklist"?<section className="spv-panel"><h2>Ceklis Store</h2><p>Pilih ceklis sesuai tugas. Form terbuka di tab baru.</p><div className="spv-checklists"><a href={spv} target="_blank" rel="noopener noreferrer"><ClipboardCheck/><span><strong>Ceklis SPV</strong><small>Form ceklis supervisor</small></span><ChevronRight/></a><a href={staff} target="_blank" rel="noopener noreferrer"><ClipboardCheck/><span><strong>Ceklis Staff</strong><small>Form ceklis staff</small></span><ChevronRight/></a></div></section>:null}</>}</main>;
}
