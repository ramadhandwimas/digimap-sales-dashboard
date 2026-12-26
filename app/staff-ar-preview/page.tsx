import {notFound} from "next/navigation";
import {isLoginDesignPreview} from "@/lib/m238-login-preview";
import StaffAchievementShare from "@/components/staff-achievement-share";
import "../workspace-preview/preview.css";
export const dynamic="force-dynamic";
export default function Page(){
 if(!isLoginDesignPreview())notFound();
 return <div className="m238m-app m238m-workspace-preview mx-auto min-h-screen max-w-2xl" data-theme="classic" data-motion="instant"><main className="m238m-content"><a href="/workspace-preview" className="m238m-link-button">← Kembali ke preview</a><h1 className="text-2xl font-black mt-3">Share Sales Staff</h1><p className="mb-3 text-sm font-semibold text-blue-700">PREVIEW · Data contoh, bukan data penjualan toko</p><StaffAchievementShare demo initialContent="ar"/></main></div>
}
