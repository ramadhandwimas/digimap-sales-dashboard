import {ShoppingCart} from "lucide-react";
import styles from "./transaction-queue-shortcut.module.css";
export default function TransactionQueueShortcut({href="/transaction-queue",desktop=false}:{href?:string;desktop?:boolean}){
 return <a href={href} aria-label="Buka Antrean Transaksi" title="Antrean Transaksi" className={desktop?"m238-cart-shortcut-desktop grid size-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600":"m238-cart-shortcut "+styles.mobile}><ShoppingCart size={20} strokeWidth={2.25} aria-hidden="true"/></a>;
}
