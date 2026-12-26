import PromoBoardV9 from "@/components/promo-board-v9";
import {cashierReturnPath} from "@/lib/cashier-return";
import "../promo-board/promo-board-mobile-fixes.css";

export default async function PriceUploadPage({searchParams}:{searchParams:Promise<{from?:string|string[]}>}){
 const {from}=await searchParams;
 const backHref=cashierReturnPath(from==="kasir"?"from=kasir":"");
 return <PromoBoardV9 surface="upload" backHref={backHref}/>;
}
