import "../promo-board/promo-board-mobile-fixes.css";
import TransactionQueue from "@/components/transaction-queue";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
export const dynamic="force-dynamic";
export default function Page(){const preview=isLoginDesignPreview();return <TransactionQueue demo={preview} demoScope="authenticated"/>}
