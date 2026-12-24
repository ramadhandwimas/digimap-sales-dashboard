import {notFound} from "next/navigation";
import TransactionQueue from "@/components/transaction-queue";
export const dynamic="force-dynamic";
export default function Page(){if(process.env.CONTEXT!=="deploy-preview"&&process.env.NODE_ENV==="production")notFound();return <TransactionQueue demo/>}
