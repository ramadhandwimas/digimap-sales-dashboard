import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import ThemePreview from "./theme-preview";
export const dynamic="force-dynamic";
export default function Page(){
 if(!isLoginDesignPreview())notFound();
 return <ThemePreview/>;
}
