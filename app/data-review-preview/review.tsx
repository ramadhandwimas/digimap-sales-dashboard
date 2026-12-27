"use client";
import {useState} from "react";
import CopasVoucherCleanup from "@/components/copas-voucher-cleanup";
import {CutoffDifferences,CutoffVoucherNotice,CutoffQtyNotice} from "@/components/cutoff-differences";
import {ExchangeHistoryView,type HistoryResult} from "@/components/exchange-detail-input";
import type {CutoffDifference} from "@/lib/m238-cutoff-source";
const totals=(count:number,qty:number,amount:number)=>({count,qty,amount});
const reviewLine=(invoice:string,article:string,qty:number,amount:number)=>({rows:[{invoice,article,description:"Barang contoh",staffId:"DEMO001",qty,amount,occurrences:1}],omitted:0});
const emptyReview={rows:[],omitted:0};
const sampleReview=(invoice:string,article:string,qty:number,copasQty:number,amount:number)=>({spwVsCopas:reviewLine(invoice,article,qty,amount),copas:reviewLine(invoice,article,copasQty,amount),spwVsRaw:reviewLine(invoice,article,qty,amount),raw:reviewLine(invoice,article,copasQty,amount)});
const demoDifferences:CutoffDifference[]=[
 {date:"2026-12-02",store:"M238",spw:totals(52,68,450000000),copas:totals(52,69,450000000),raw:totals(52,69,450000000),deltaAmount:0,spwOnly:totals(1,1,3300000),copasOnly:totals(1,2,3300000),rawOnly:totals(1,2,3300000),lineReview:sampleReview("DEMO10011","DEMO-SKU-1",1,2,3300000)},
 {date:"2026-12-13",store:"M238",spw:totals(80,101,800000000),copas:totals(81,102,800500000),raw:totals(81,102,800500000),deltaAmount:-500000,spwOnly:totals(0,0,0),copasOnly:totals(1,1,500000),rawOnly:totals(1,1,500000),lineReview:{spwVsCopas:emptyReview,copas:reviewLine("DEMO10012","DEMO-SKU-2",1,500000),spwVsRaw:emptyReview,raw:reviewLine("DEMO10012","DEMO-SKU-2",1,500000)}},
 {date:"2026-12-24",store:"M238",spw:totals(98,120,720000000),copas:totals(98,121,720000000),raw:totals(98,121,720000000),deltaAmount:0,spwOnly:totals(1,1,1500000),copasOnly:totals(1,2,1500000),rawOnly:totals(1,2,1500000),lineReview:sampleReview("DEMO10013","DEMO-SKU-3",1,2,1500000)},
];
const demoExchange:HistoryResult={period:"2026-12",pending:[],rows:[
 {key:"example-1",period:"2026-12",invoice:"DEMO10001",date:"2026-12-26",store:"M238",status:"Exchange sebagian",source:"Detail Exchange",confirmedBy:"Staff Kasir A",confirmedAt:"2026-12-26T12:00:00Z",items:[{article:"DEMO001",description:"Aksesoris contoh",salesId:"DEMO1",salesName:"Staff Sales A",confirmedBy:"Staff Kasir A",originalQty:2,exchangeQty:1,amount:299000,status:"Exchange"}]},
 {key:"example-2",period:"2026-12",invoice:"DEMO10002",date:"2026-12-24",store:"M238",status:"Exchange penuh",source:"Detail Exchange",confirmedBy:"Staff Kasir B",confirmedAt:"2026-12-24T12:00:00Z",items:[{article:"DEMO002",description:"Device contoh",salesId:"DEMO2",salesName:"Staff Sales B",confirmedBy:"Staff Kasir B",originalQty:1,exchangeQty:1,amount:12999000,status:"Exchange"}]}
]};
export default function DataReviewPreview(){
 const[tab,setTab]=useState<"cutoff"|"upload"|"exchange"|"voucher">("cutoff"),[show,setShow]=useState(true);
 return <main className="mx-auto min-h-screen w-full max-w-lg bg-slate-100 px-4 pb-8 pt-6 text-slate-900"><header className="mb-5"><span className="text-xs font-bold text-blue-600">M238 · DIGIMAP PIM 2</span><h1 className="text-2xl font-black">Data Penjualan</h1><p className="text-xs text-slate-500">Preview desain · semua angka dan nama ilustrasi</p><a className="mt-2 inline-block text-sm font-bold text-blue-700" href="/transaction-preview?view=pricelist">Cek Pricelist mobile →</a></header>
  <nav className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-white p-1">{([["cutoff","Cut Off"],["upload","Upload SPW"],["exchange","Exchange"],["voucher","Voucher"]] as const).map(([key,label])=><button key={key} onClick={()=>{setTab(key);setShow(true)}} aria-pressed={tab===key} className={`min-h-11 rounded-lg px-1 text-sm font-bold ${tab===key?"bg-blue-600 text-white":"text-slate-500"}`}>{label}</button>)}</nav>
  {tab==="cutoff"&&<section className="space-y-3 rounded-2xl bg-white p-4"><h2 className="text-lg font-bold">Cut Off Data</h2><input aria-label="Periode contoh" type="month" defaultValue="2026-12" className="h-11 w-full rounded-xl border px-3"/>{show&&<><div className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">Perlu diperiksa · Jangan lanjut Cut Off dulu</div><CutoffVoucherNotice voucher={{count:4,amount:35000000,storedCount:4,storedAmount:35000000}}/><CutoffQtyNotice rows={[{date:"2026-12-01",store:"M238",invoice:"DEMO10010",article:"DEMO-SKU-0",description:"Barang contoh",spwQty:1,recordedQty:2,amount:1500000}]}/><CutoffDifferences differences={demoDifferences}/></>}<button onClick={()=>setShow(true)} className="min-h-11 w-full rounded-xl bg-blue-600 font-bold text-white">Cek Data</button></section>}
  {tab==="upload"&&<section className="space-y-4 rounded-2xl bg-white p-4"><h2 className="text-lg font-bold">Upload SPW</h2><div className="rounded-xl border p-3 text-sm">M238 · File contoh.xlsx</div><button onClick={()=>setShow(true)} className="min-h-11 w-full rounded-xl bg-blue-600 font-bold text-white">Simulasi Upload</button>{show&&<div className="rounded-xl bg-emerald-50 p-4 text-sm"><b className="text-emerald-800">Simulasi berhasil</b><dl className="mt-3 space-y-2"><div className="flex justify-between"><dt>Penjualan</dt><dd className="font-bold">Rp1.200.000.000</dd></div><div className="flex justify-between"><dt>Voucher (tidak termasuk)</dt><dd className="font-bold">Rp35.000.000</dd></div></dl><p className="mt-3 text-xs text-slate-500">Data toko tidak diubah.</p></div>}</section>}
  {tab==="voucher"&&<CopasVoucherCleanup demo/>}
  {tab==="exchange"&&<section className="space-y-3 rounded-2xl bg-white p-4"><ExchangeHistoryView demo={demoExchange} enableArchive/></section>}
 </main>
}
