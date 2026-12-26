import "./accessory-pricelist.css";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./mobile-dashboard.css";
import "./mobile-settings.css";
import "./promo-board-refined.css";
import MobileTabScrollReset from "@/components/mobile-tab-scroll-reset";
import MobileInvoiceTapFix from "@/components/mobile-invoice-tap-fix";
import DashboardAccessTracker from "@/components/dashboard-access-tracker";
import DashboardPresenceTracker from "@/components/dashboard-presence-tracker";
import WebAppRouteNavigation from "@/components/webapp-route-navigation";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export const metadata: Metadata = {
  title: "M238 Digimap Pondok Indah Mall 2",
  description: "Dashboard Daily Sales, Daily Summary, dan Staff Performance M238 Digimap PIM 2.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Digimap M238",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: [{ url: "/brand/digimap-home-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const themeInit = `
    try {
      var standalone = navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
      if (standalone) document.documentElement.dataset.m238Webapp = "true";
      var appleTouch = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (standalone && (navigator.standalone === true || appleTouch)) document.documentElement.dataset.m238IosWebapp = "true";
    } catch (_) {}
    try {
      var saved = localStorage.getItem("m238-theme");
      var dark = saved === "dark";
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      var style = localStorage.getItem("m238-style") || "worklife";
      if (!["classic","natural","worklife","happiness","premium"].includes(style)) style = "worklife";
      document.documentElement.dataset.m238DashboardTheme = style;
    } catch (_) {}
  `;

  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="m238-apple-ui antialiased"><MobileTabScrollReset/><MobileInvoiceTapFix/><DashboardAccessTracker/><DashboardPresenceTracker/><WebAppRouteNavigation/>{children}</body>
    </html>
  );
}
