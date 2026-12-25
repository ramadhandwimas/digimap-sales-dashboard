import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import WorkspacePreview from "./workspace-preview";
import "../promo-board/promo-board-mobile-fixes.css";
import "./preview.css";
export const dynamic="force-dynamic";
export default function Page(){if(!isLoginDesignPreview())notFound();return <WorkspacePreview/>}
