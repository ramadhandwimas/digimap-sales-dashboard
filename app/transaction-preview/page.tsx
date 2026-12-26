import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import TransactionQueue from "@/components/transaction-queue";
import "../promo-board/promo-board-mobile-fixes.css";
export const dynamic="force-dynamic";
export default function Page(){
 if(!isLoginDesignPreview())notFound();
 return <TransactionQueue demo showExample/>;
}
