import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import DataReviewPreview from "./review";
export const dynamic="force-dynamic";
export default function Page(){if(!isLoginDesignPreview())notFound();return <DataReviewPreview/>}
