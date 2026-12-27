import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import FixedPriceTicketWorkspace from "@/components/price-ticket-fixed-workspace";
export const dynamic="force-dynamic";
export default function Page(){
 if(!isLoginDesignPreview())notFound();
 return <FixedPriceTicketWorkspace demo/>;
}
