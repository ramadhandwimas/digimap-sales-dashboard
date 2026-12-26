import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import SalesUpdatePreview from "./sales-update-preview";
import "../workspace-preview/preview.css";
export const dynamic="force-dynamic";
export default function Page(){if(!isLoginDesignPreview())notFound();return <SalesUpdatePreview/>}
