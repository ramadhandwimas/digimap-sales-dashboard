import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import PriceTicketWorkspace from "@/components/price-ticket-workspace";
export const dynamic="force-dynamic";
export default function Page(){
 if(!isLoginDesignPreview())notFound();
 return <PriceTicketWorkspace demo/>;
}
