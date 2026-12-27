"use client";

import {usePathname} from "next/navigation";
import {ArrowLeft} from "lucide-react";

// The main dashboard has its own navigation; these two sub-pages already
// have sticky, safe-area-aware headers. All other standalone routes get a
// real link back home, including when they were opened with no back history.
export default function WebAppRouteNavigation(){
  const path=usePathname();
  if(path==="/spv"||path==="/transaction-preview"||path==="/price-ticket-preview"||path==="/staff-ar-preview"||path==="/sales-update-preview"||path==="/loading-preview")return null;
  if(!path || path==="/" || path==="/login" || path==="/price-ticket" || path==="/promo-board" || path==="/transaction-queue" || path==="/price-upload" || path==="/workspace-preview")return null;
  return <nav className="m238-webapp-route-nav no-print" aria-label="Navigasi aplikasi">
    <a href="/" aria-label="Kembali ke Dashboard"><ArrowLeft size={19} aria-hidden="true"/> Dashboard</a>
  </nav>;
}
