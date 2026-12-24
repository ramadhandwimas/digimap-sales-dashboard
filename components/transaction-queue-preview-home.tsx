"use client";
import {useEffect,useState} from "react";
import {CalendarDays,ChevronRight,Home,MoreHorizontal,RefreshCw,Share2,TrendingUp,Users} from "lucide-react";
import TransactionQueue from "./transaction-queue";
import TransactionQueueShortcut from "./transaction-queue-shortcut";
import styles from "./transaction-queue.module.css";
export default function TransactionQueuePreviewHome(){
 const [queue,setQueue]=useState(false);
 useEffect(()=>{const sync=()=>{setQueue(location.hash==="#antrean");window.scrollTo(0,0)};sync();window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync)},[]);
 if(queue)return <TransactionQueue demo/>;
 return <div className={styles.previewHome}>
 <header className="m238m-header"><div><span>M238 Dashboard</span><strong>Digimap PIM 2</strong></div><div className="m238m-header-actions"><TransactionQueueShortcut href="#antrean"/><button aria-label="Share (contoh)" disabled><Share2 size={19}/></button><button aria-label="Refresh (contoh)" disabled><RefreshCw size={19}/></button></div></header>
 <main className={styles.previewContent}><div className={styles.previewPeriod}><CalendarDays size={18}/><b>Desember 2026</b><span>Week berjalan</span><ChevronRight size={16}/></div>
 <section className={styles.previewHint}><small>PREVIEW HOME DASHBOARD</small><h2>Shortcut Antrean Transaksi</h2><p>Tekan ikon keranjang biru di kanan atas untuk langsung masuk ke transaksi. Ini simulasi posisi shortcut; data penjualan asli tidak ditampilkan.</p></section>
 <div className={styles.previewSkeleton}><span>Ringkasan Penjualan</span><div/><div/><div/></div>
 </main>
 <footer className={styles.previewNav}>{[[Home,"Home"],[TrendingUp,"Sales"],[Users,"Team"],[Share2,"Report"],[MoreHorizontal,"More"]].map(([Icon,label])=>{const I=Icon as typeof Home;return <span key={String(label)}><I size={20}/>{String(label)}</span>})}</footer>
 </div>
}
