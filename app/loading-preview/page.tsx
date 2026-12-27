import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import LoadingPreview from "./loading-preview";
import "../workspace-preview/preview.css";
export const dynamic="force-dynamic";
export default function Page(){if(!isLoginDesignPreview())notFound();return <LoadingPreview/>}
