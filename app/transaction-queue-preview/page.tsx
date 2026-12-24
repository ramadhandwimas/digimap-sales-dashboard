import {notFound} from "next/navigation";
import {headers} from "next/headers";
import TransactionQueue from "@/components/transaction-queue";
export const dynamic="force-dynamic";
export default async function Page(){
 const h=await headers(),host=(h.get("host")||"").split(":")[0],forwarded=(h.get("x-forwarded-host")||"").split(",")[0].trim().split(":")[0];
 if(process.env.NODE_ENV==="production"&&![host,forwarded].some(v=>/^deploy-preview-\d+--m238\.netlify\.app$/i.test(v)))notFound();
 return <TransactionQueue demo/>;
}
