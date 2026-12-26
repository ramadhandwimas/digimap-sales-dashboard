"use client";

import {useState} from "react";
import {ChevronDown, ClipboardCheck, ClipboardList, CreditCard, Database, FileSpreadsheet, Printer, Tag, Upload, WandSparkles, type LucideIcon} from "lucide-react";

export type CashierMenuItem={key:string;label:string;icon:LucideIcon;href?:string};
const quick:CashierMenuItem[]=[
 {key: "transaction-queue", label: "Antrean Transaksi", icon: CreditCard, href: "/transaction-queue?from=kasir&view=queue"},
 {key: "daily-summary", label: "Daily Summary", icon: ClipboardList},
 {key: "mading", label: "Mading", icon: FileSpreadsheet},
 {key: "price-upload", label: "Upload Data", icon: Tag, href: "/price-upload?from=kasir"},
];
const groups=[
 {key: "sales",label:"Data Penjualan",icon:ClipboardList,items:[
  {key: "cashier-spw", label: "Upload SPW", icon: Upload},
  {key: "cashier-cutoff", label: "Cut Off Data", icon: ClipboardCheck},
  {key: "cashier-exchange", label: "No Exchange Invoice", icon: FileSpreadsheet},
  {key: "cashier-compile", label: "Compile Data M996", icon: FileSpreadsheet},
  {key: "cashier-invoices", label: "Cek Invoice Exchange/Cancel", icon: FileSpreadsheet},
  {key: "bnpl", label: "BNPL & Trade-In", icon: CreditCard},
  {key: "cashier-spw-clear", label: "Clear SPW (Admin)", icon: ClipboardCheck},
 ]},
 {key: "master",label:"Data Master",icon:Database,items:[
  {key: "cashier-device", label: "Perbarui Master Device", icon: Upload},
  {key: "cashier-accessory", label: "Perbarui Master Aksesoris", icon: Upload},
  {key: "cashier-vas", label: "Perbarui Master VAS", icon: Upload},
  {key: "cashier-copas-repair", label: "Perbaiki Data Copas", icon: WandSparkles},
 ]},
 {key: "print",label:"Cetak",icon:Printer,items:[
  {key: "price-ticket", label: "Price Ticket", icon: FileSpreadsheet, href: "/price-ticket?from=kasir"},
  {key: "cashier-labels", label: "Tom & Jerry", icon: Tag, href: "/tom-jerry"},
 ]},
] satisfies Array<{key:string;label:string;icon:LucideIcon;items:CashierMenuItem[]}>;

export default function CashierSidebarMenu({onSelect,activeKey,iconColor={}}:{onSelect:(item:CashierMenuItem)=>void;activeKey?:string;iconColor?:Record<string,string>}){
 const [expanded,setExpanded]=useState<string|null>(null);
 const row=(item:CashierMenuItem)=>{
  const Icon=item.icon;
  return <button type="button" key={item.key} data-menu-label={item.label} aria-current={activeKey===item.key?"page":undefined} onClick={()=>onSelect(item)} className={`m238-menu-item m238-cashier-menu-row flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold ${activeKey===item.key?"is-active":"text-white/80 hover:bg-white/10"}`}>
   <Icon className={`size-3.5 shrink-0 ${iconColor[item.key]??"text-slate-300"}`}/><span className="min-w-0 break-words">{item.label}</span>
  </button>;
 };
 return <div className="m238-cashier-menu space-y-1" aria-label="Menu Kasir">
  {quick.map(row)}
  {groups.map(group=>{
   const Icon=group.icon,open=expanded===group.key;
   return <div key={group.key} className="border-t border-white/10 pt-1">
    <button type="button" aria-expanded={open} aria-controls={`cashier-menu-${group.key}`} onClick={()=>setExpanded(current=>current===group.key?null:group.key)} className="m238-cashier-menu-row flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold text-white/90 hover:bg-white/10">
     <Icon className="size-4 shrink-0 text-sky-400"/><span className="min-w-0 flex-1">{group.label}</span><ChevronDown className={`size-4 shrink-0 transition-transform ${open?"rotate-180":""}`}/>
    </button>
    <div id={`cashier-menu-${group.key}`} hidden={!open} className="ml-3 space-y-0.5 border-l border-white/10 pl-2">
     {open?group.items.map(row):null}
    </div>
   </div>;
  })}
 </div>;
}
