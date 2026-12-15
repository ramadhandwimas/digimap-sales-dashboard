"use client";

import { useEffect, useState } from "react";
import { Menu } from "lucide-react";

export default function M238AppleUI() {
  const [hidden, setHidden] = useState(true);

  useEffect(() => {

    setHidden(true);
    document.body.classList.add("m238-apple-ui");
    document.body.classList.add("m238-sidebar-hidden");

    const setSidebarHidden = (next: boolean) => {
      setHidden(next);
      document.body.classList.toggle("m238-sidebar-hidden", next);
    };

    const toggle = () =>
      setHidden((current) => {
        const next = !current;
        document.body.classList.toggle("m238-sidebar-hidden", next);
        return next;
      });

    const closeAfterNav = (event: MouseEvent) => {
      if (!window.matchMedia("(max-width:1023px)").matches) return;
      const target = event.target as HTMLElement | null;
      const control = target?.closest("nav a, nav button") as HTMLElement | null;
      if (!control || control.hasAttribute("aria-expanded")) return;
      setSidebarHidden(true);
    };

    const desktopQuery = window.matchMedia("(min-width:1024px)");
    const closeDesktopMenu = () => {
      if (document.body.classList.contains("m238-sidebar-hidden")) return;
      setSidebarHidden(true);
      window.requestAnimationFrame(() => {
        const focused = document.activeElement;
        if (!focused || focused === document.body || focused.closest(".m238-sidebar, .m238-sidebar-overlay")) {
          document.querySelector<HTMLButtonElement>(".m238-menu-open")?.focus({preventScroll:true});
        }
      });
    };
    const onDesktopSelection = (event: MouseEvent) => {
      if (!desktopQuery.matches) return;
      const item = (event.target as Element | null)?.closest<HTMLElement>(".m238-sidebar nav a[href], .m238-sidebar nav button");
      if (!item || item.matches(":disabled,[aria-disabled='true'],[aria-expanded],[aria-haspopup]")) return;
      const sibling = item.nextElementSibling;
      // Older injected menus use a group button followed by a submenu DIV.
      if (item.tagName === "BUTTON" && item.parentElement?.tagName !== "NAV" &&
          sibling?.tagName === "DIV" && sibling.querySelector("button, a[href]")) return;
      closeDesktopMenu();
    };
    const onDesktopEscape = (event: KeyboardEvent) => {
      if (desktopQuery.matches && event.key === "Escape" && !event.defaultPrevented) closeDesktopMenu();
    };
    const normalizeDarkCanvas = () => {
      const isDark = document.documentElement.classList.contains("dark");
      const main = document.querySelector(".m238-main") as HTMLElement | null;
      if (!main) return;

      const candidates = [
        main,
        ...Array.from(main.querySelectorAll<HTMLElement>("div, section")),
      ];

      for (const el of candidates) {
        el.classList.remove("m238-dark-canvas-fix");
        if (!isDark) continue;

        const rect = el.getBoundingClientRect();
        if (rect.width < window.innerWidth * 0.72 || rect.height < 180) continue;

        const style = window.getComputedStyle(el);
        const bg = style.backgroundColor.replace(/\s+/g, "");
        const isLight =
          bg === "rgb(255,255,255)" ||
          bg === "rgb(248,250,252)" ||
          bg === "rgb(249,250,251)" ||
          bg === "rgb(245,247,251)" ||
          bg === "rgb(241,245,249)" ||
          bg === "rgba(255,255,255,0.9)" ||
          bg === "rgba(255,255,255,0.96)";

        const looksLikeCard =
          el.matches("article") ||
          el.className.includes("rounded-2xl") ||
          el.className.includes("rounded-3xl") ||
          el.getAttribute("role") === "dialog";

        if (isLight && !looksLikeCard) {
          el.classList.add("m238-dark-canvas-fix");
        }
      }
    };

    // Coalesce desktop theme/layout scans; updated tables can emit many mutations.
    let darkCanvasFrame = 0;
    let desktopDarkCanvasWasActive = false;
    const updateDarkCanvas = () => {
      if (!desktopQuery.matches) {
        window.cancelAnimationFrame(darkCanvasFrame);
        darkCanvasFrame = 0;
        normalizeDarkCanvas();
        return;
      }
      const dark = document.documentElement.classList.contains("dark");
      if ((!dark && !desktopDarkCanvasWasActive) || darkCanvasFrame) return;
      darkCanvasFrame = window.requestAnimationFrame(() => {
        darkCanvasFrame = 0;
        desktopDarkCanvasWasActive = document.documentElement.classList.contains("dark");
        normalizeDarkCanvas();
      });
    };

    const apply = () => {
      const aside = document.querySelector("aside") as HTMLElement | null;
      const main = document.querySelector("main") as HTMLElement | null;
      if (!aside || !main) return;

      aside.parentElement?.classList.add("m238-app-shell");
      aside.classList.add("m238-sidebar");
      main.classList.add("m238-main");

      updateDarkCanvas();

      const brand = aside.querySelector(
        ".p-5 > div.flex.items-center.gap-3",
      ) as HTMLElement | null;

      if (brand && !brand.querySelector("[data-m238-sidebar-close]")) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.m238SidebarClose = "1";
        btn.className = "m238-brand-close";
        btn.title = "Tutup menu";
        btn.setAttribute("aria-label", "Tutup menu");
        btn.innerHTML =
          '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m15 18-6-6 6-6"/></svg>';
        btn.onclick = () => window.dispatchEvent(new Event("m238-sidebar-toggle"));
        brand.appendChild(btn);
      }
    };

    window.addEventListener("m238-sidebar-toggle", toggle);
    window.addEventListener("click", onDesktopSelection, true);
    window.addEventListener("keydown", onDesktopEscape);
    document.addEventListener("click", closeAfterNav, true);
    apply();

    const observer = new MutationObserver(apply);
    observer.observe(document.body, { childList: true, subtree: true });

    const themeObserver = new MutationObserver(() => {
      if (desktopQuery.matches) updateDarkCanvas();
      else window.requestAnimationFrame(normalizeDarkCanvas);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    window.addEventListener("resize", updateDarkCanvas);

    return () => {
      observer.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("resize", updateDarkCanvas);
      window.cancelAnimationFrame(darkCanvasFrame);
      window.removeEventListener("m238-sidebar-toggle", toggle);
      window.removeEventListener("click", onDesktopSelection, true);
      window.removeEventListener("keydown", onDesktopEscape);
      document.removeEventListener("click", closeAfterNav, true);
      document.body.classList.remove("m238-apple-ui", "m238-sidebar-hidden");
    };
  }, []);

  return (
    <>
      {hidden && (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("m238-sidebar-toggle"))}
          className="m238-menu-open"
          title="Buka menu"
          aria-label="Buka menu"
        >
          <Menu className="size-5" />
        </button>
      )}

      <button
        type="button"
        aria-label="Tutup menu"
        tabIndex={hidden ? -1 : 0}
        onClick={() => {
          if (!hidden) window.dispatchEvent(new Event("m238-sidebar-toggle"));
        }}
        className={`m238-sidebar-overlay ${hidden ? "" : "is-open"}`}
      />

      <style jsx global>{`
        body.m238-apple-ui {
          --m238-bg: #f5f7fb;
          --m238-panel: #ffffff;
          --m238-panel-solid: #ffffff;
          --m238-panel-subtle: #f8fafd;
          --m238-text: #1f2937;
          --m238-muted: #667085;
          --m238-muted-2: #98a2b3;
          --m238-border: #e3e8f1;
          --m238-border-strong: #d8e0eb;
          --m238-accent: #4a90ff;
          --m238-accent-hover: #347ff2;
          --m238-accent-soft: #edf5ff;
          --m238-positive: #42c77a;
          --m238-warning: #ff9f43;
          --m238-negative: #ff6262;
          --m238-sidebar-bg: #0a1020;
          --m238-sidebar-bg-2: #111a31;
          --m238-sidebar-text: #cbd5e1;
          --m238-sidebar-muted: #7f8ba3;
          --m238-sidebar-active: rgba(59, 130, 246, 0.16);
          --m238-shadow-xs: 0 3px 10px rgba(15, 23, 42, 0.045);
          --m238-shadow-sm: 0 6px 18px rgba(15, 23, 42, 0.075);
          --m238-shadow-md: 0 10px 24px rgba(15, 23, 42, 0.09);
          --m238-radius: 20px;
          background: var(--m238-bg) !important;
          color: var(--m238-text) !important;
          font-family:
            -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display",
            Inter, "Segoe UI", Helvetica, Arial, sans-serif;
          color-scheme: light;
          -webkit-font-smoothing: antialiased;
          text-rendering: optimizeLegibility;
        }

        body.m238-apple-ui .m238-app-shell,
        body.m238-apple-ui .m238-main {
          background: var(--m238-bg) !important;
        }

        /* Sidebar — Linear-inspired, compact and high contrast */
        body.m238-apple-ui .m238-sidebar {
          background:
            radial-gradient(circle at 18% 0%, rgba(49, 88, 196, 0.19), transparent 30%),
            linear-gradient(180deg, var(--m238-sidebar-bg-2), var(--m238-sidebar-bg)) !important;
          color: var(--m238-sidebar-text) !important;
          border-right: 1px solid rgba(255,255,255,.065) !important;
          box-shadow: 10px 0 38px rgba(2, 6, 23, 0.08);
          overflow-y: auto !important;
          overflow-x: hidden !important;
          overscroll-behavior: contain;
          scrollbar-width: thin;
          scrollbar-color: rgba(148, 163, 184, 0.22) transparent;
        }

        body.m238-apple-ui .m238-sidebar > div {
          min-height: 100%;
          height: auto !important;
        }

        body.m238-apple-ui .m238-sidebar nav {
          padding: 0 12px 32px !important;
        }

        body.m238-apple-ui .m238-sidebar .p-5 {
          padding: 20px 16px 16px !important;
        }

        body.m238-apple-ui .m238-sidebar [class*="border-white"] {
          border-color: rgba(255,255,255,.08) !important;
        }

        body.m238-apple-ui .m238-sidebar [class*="bg-white/5"] {
          background: transparent !important;
          border-radius: 13px !important;
          padding: 2px !important;
        }

        body.m238-apple-ui .m238-sidebar button {
          color: var(--m238-sidebar-text) !important;
          border-radius: 10px !important;
          transition:
            background .16s ease,
            color .16s ease,
            transform .16s ease;
        }

        body.m238-apple-ui .m238-sidebar nav > div > button {
          min-height: 42px !important;
          padding: 10px 11px !important;
          font-size: 12px !important;
          letter-spacing: .01em;
          color: #dce5f3 !important;
        }

        body.m238-apple-ui .m238-sidebar nav button:hover {
          background: rgba(255,255,255,.055) !important;
          color: #fff !important;
        }

        body.m238-apple-ui .m238-sidebar .m238-menu-item {
          position: relative;
          overflow: hidden;
          border: 1px solid transparent !important;
          transition:
            background-color 180ms ease,
            color 180ms ease,
            border-color 180ms ease,
            transform 180ms cubic-bezier(.22,1,.36,1),
            box-shadow 180ms ease !important;
        }

        body.m238-apple-ui .m238-sidebar .m238-menu-item:hover {
          transform: translateX(2px);
        }

        body.m238-apple-ui .m238-sidebar .m238-menu-item.is-active,
        body.m238-apple-ui .m238-sidebar .m238-menu-item[aria-current="page"] {
          background:
            linear-gradient(90deg, rgba(74,144,255,.18), rgba(74,144,255,.10)) !important;
          color: #ffffff !important;
          border-color: rgba(108,165,255,.16) !important;
          box-shadow:
            0 6px 16px rgba(0,0,0,.13),
            inset 0 1px 0 rgba(255,255,255,.045) !important;
          transform: translateX(3px);
        }

        body.m238-apple-ui .m238-sidebar .m238-menu-item.is-active::before,
        body.m238-apple-ui .m238-sidebar .m238-menu-item[aria-current="page"]::before {
          content: "";
          position: absolute;
          left: 3px;
          top: 50%;
          width: 3px;
          height: 22px;
          border-radius: 999px;
          background: #6ca5ff;
          transform: translateY(-50%);
          box-shadow: 0 0 10px rgba(108,165,255,.38);
        }

        body.m238-apple-ui .m238-sidebar .m238-menu-item.is-active svg,
        body.m238-apple-ui .m238-sidebar .m238-menu-item[aria-current="page"] svg {
          filter: brightness(1.12) saturate(1.08);
        }

        body.m238-apple-ui .m238-sidebar nav button:not([aria-expanded]) {
          font-size: 12px !important;
          min-height: 38px !important;
        }

        body.m238-apple-ui .m238-sidebar nav button[aria-expanded] svg:last-child {
          width: 15px !important;
          height: 15px !important;
          flex: 0 0 15px !important;
          color: var(--m238-sidebar-muted);
        }

        body.m238-apple-ui .m238-sidebar .size-11 {
          width: 42px !important;
          height: 42px !important;
          border-radius: 13px !important;
          background: linear-gradient(145deg, #4a90ff 0%, #8a6fff 100%) !important;
          color: white !important;
          box-shadow:
            inset 0 1px 0 rgba(255,255,255,.22),
            0 8px 20px rgba(37,99,235,.25);
        }

        body.m238-apple-ui .m238-sidebar .font-extrabold {
          color: #f8fafc !important;
          letter-spacing: -.015em;
        }

        body.m238-apple-ui .m238-sidebar [class*="text-white/70"] {
          color: #7f8ba3 !important;
        }
        body.m238-apple-ui .m238-sidebar .m238-sidebar-brand {
          gap: 12px !important;
          align-items: center !important;
        }

        body.m238-apple-ui .m238-sidebar .m238-sidebar-brand > div:nth-child(2) > p:first-child {
          font-size: 14px;
          line-height: 1.15;
        }

        body.m238-apple-ui .m238-sidebar .m238-sidebar-brand > div:nth-child(2) > p:nth-child(2) {
          color: #8e9ab0 !important;
          font-size: 10.5px !important;
        }

        body.m238-apple-ui .m238-sidebar .m238-sidebar-blocks {
          display: inline-flex;
          align-items: flex-end;
          gap: 3px;
          margin-top: 7px;
          opacity: .92;
        }

        body.m238-apple-ui .m238-sidebar .m238-sidebar-blocks i {
          display: block;
          width: 8px;
          border-radius: 3px 3px 2px 2px;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.28);
        }

        body.m238-apple-ui .m238-sidebar .m238-sidebar-blocks i:nth-child(1) {
          height: 8px;
          background: #4a90ff;
        }

        body.m238-apple-ui .m238-sidebar .m238-sidebar-blocks i:nth-child(2) {
          height: 11px;
          background: #ffd84d;
        }

        body.m238-apple-ui .m238-sidebar .m238-sidebar-blocks i:nth-child(3) {
          height: 14px;
          background: #ff6262;
        }


        .m238-brand-close {
          margin-left: auto !important;
          width: 32px;
          height: 32px;
          display: grid !important;
          place-items: center !important;
          border: 0 !important;
          background: rgba(255,255,255,.04) !important;
          color: #8995aa !important;
          padding: 0 !important;
          flex: 0 0 auto;
        }

        .m238-brand-close:hover {
          background: rgba(255,255,255,.08) !important;
          color: #fff !important;
        }

        .m238-menu-open {
          position: fixed;
          z-index: 90;
          left: 16px;
          top: 13px;
          width: 40px;
          height: 40px;
          display: grid;
          place-items: center;
          border: 1px solid var(--m238-border);
          border-radius: 12px;
          background: rgba(255,255,255,.92);
          color: var(--m238-text);
          box-shadow: var(--m238-shadow-sm);
          backdrop-filter: saturate(150%) blur(18px);
          -webkit-backdrop-filter: saturate(150%) blur(18px);
        }

        /* Sticky top bar — Vercel-like */
        body.m238-apple-ui .m238-main {
          min-width: 0;
          width: 100%;
        }

        body.m238-apple-ui .m238-main > header {
          position: sticky;
          top: 0;
          z-index: 45;
          background: rgba(245,247,251,.88) !important;
          border-color: var(--m238-border) !important;
          backdrop-filter: saturate(170%) blur(20px);
          -webkit-backdrop-filter: saturate(170%) blur(20px);
          box-shadow: 0 1px 0 rgba(15,23,42,.025);
        }

        body.m238-apple-ui .m238-main > header > div {
          min-height: 64px;
        }

        body.m238-apple-ui .m238-main > header button {
          border-color: var(--m238-border-strong) !important;
          background: rgba(255,255,255,.92) !important;
          box-shadow: var(--m238-shadow-xs);
          border-radius: 14px !important;
          transition:
            transform .16s ease,
            border-color .16s ease,
            box-shadow .16s ease;
        }

        body.m238-apple-ui .m238-main > header button:hover {
          border-color: rgba(37,99,235,.20) !important;
          box-shadow: var(--m238-shadow-sm);
          transform: translateY(-2px);
        }

        /* Content width and rhythm */
        body.m238-apple-ui .m238-main > div[class*="px-4"] {
          max-width: 1600px;
          margin: 0 auto;
          padding-top: 26px !important;
          padding-bottom: 42px !important;
        }

        body.m238-apple-ui .m238-main h1 {
          font-size: clamp(26px, 3vw, 34px) !important;
          font-weight: 780 !important;
          letter-spacing: -.045em !important;
          line-height: 1.08 !important;
        }

        body.m238-apple-ui .m238-main h2 {
          letter-spacing: -.03em !important;
        }

        body.m238-apple-ui .m238-main h3,
        body.m238-apple-ui .m238-main h4 {
          letter-spacing: -.018em !important;
        }

        body.m238-apple-ui .m238-main p[class*="text-slate-500"],
        body.m238-apple-ui .m238-main span[class*="text-slate-500"],
        body.m238-apple-ui .m238-main p[class*="text-slate-400"],
        body.m238-apple-ui .m238-main span[class*="text-slate-400"] {
          color: var(--m238-muted) !important;
        }

        /* Cards — Apple spacing, Stripe data density */
        body.m238-apple-ui .m238-soft-card,
        body.m238-apple-ui .m238-subcard,
        body.m238-apple-ui .m238-main article,
        body.m238-apple-ui .m238-main section[class*="rounded-2xl"],
        body.m238-apple-ui .m238-main section[class*="rounded-3xl"],
        body.m238-apple-ui .m238-main div[class*="rounded-2xl"][class*="border"][class*="bg-white"] {
          border-color: var(--m238-border) !important;
          box-shadow: var(--m238-shadow-xs) !important;
        }

        body.m238-apple-ui .m238-main article,
        body.m238-apple-ui .m238-main section[class*="rounded-2xl"]:not([class*="bg-gradient"]),
        body.m238-apple-ui .m238-main section[class*="rounded-3xl"]:not([class*="bg-gradient"]),
        body.m238-apple-ui .m238-main div[class*="rounded-2xl"][class*="border"][class*="bg-white"] {
          background: var(--m238-panel) !important;
        }

        body.m238-apple-ui .m238-main article,
        body.m238-apple-ui .m238-main section[class*="rounded-2xl"],
        body.m238-apple-ui .m238-main section[class*="rounded-3xl"] {
          border-radius: var(--m238-radius) !important;
        }

        body.m238-apple-ui .m238-main article {
          transition:
            border-color .18s ease,
            box-shadow .18s ease,
            transform .18s ease;
        }

        body.m238-apple-ui .m238-main article:hover {
          border-color: rgba(37,99,235,.13) !important;
          box-shadow: var(--m238-shadow-sm) !important;
          transform: translateY(-1px);
        }

        body.m238-apple-ui .m238-subcard {
          background: var(--m238-panel-subtle) !important;
          border: 1px solid var(--m238-border) !important;
          border-radius: 14px !important;
          box-shadow: none !important;
        }

        /* Hero — premium but restrained */
        body.m238-apple-ui .m238-main section[class*="bg-gradient-to-br"] {
          position: relative;
          overflow: hidden;
          background:
            radial-gradient(circle at 92% -20%, rgba(255,216,77,.22), transparent 32%),
            radial-gradient(circle at 8% 120%, rgba(138,111,255,.24), transparent 38%),
            linear-gradient(135deg, #4a90ff 0%, #5f7df4 58%, #806df0 100%) !important;
          border: 1px solid rgba(255,255,255,.17) !important;
          box-shadow: 0 16px 38px rgba(30,64,175,.15) !important;
        }

        body.m238-apple-ui .m238-main section[class*="bg-gradient-to-br"]::after {
          content: "";
          position: absolute;
          inset: 0;
          pointer-events: none;
          background:
            linear-gradient(120deg, rgba(255,255,255,.065), transparent 28%),
            radial-gradient(circle at 70% 35%, rgba(255,255,255,.08), transparent 32%);
        }

        body.m238-apple-ui .m238-main section[class*="bg-gradient-to-br"] > * {
          position: relative;
          z-index: 1;
        }

        /* Form controls */
        body.m238-apple-ui .m238-main select,
        body.m238-apple-ui .m238-main input,
        body.m238-apple-ui .m238-main textarea {
          border-color: var(--m238-border-strong) !important;
          border-radius: 14px !important;
          background: var(--m238-panel-solid) !important;
          color: var(--m238-text) !important;
          box-shadow: inset 0 1px 0 rgba(15,23,42,.018);
          transition:
            border-color .15s ease,
            box-shadow .15s ease;
        }

        body.m238-apple-ui .m238-main select:focus,
        body.m238-apple-ui .m238-main input:focus,
        body.m238-apple-ui .m238-main textarea:focus {
          border-color: rgba(37,99,235,.42) !important;
          box-shadow: 0 0 0 4px rgba(37,99,235,.08) !important;
          outline: none !important;
        }

        body.m238-apple-ui .m238-main button[class*="bg-blue-600"],
        body.m238-apple-ui .m238-main button[class*="bg-blue-500"] {
          background: var(--m238-accent) !important;
          border-color: var(--m238-accent) !important;
          box-shadow: 0 5px 14px rgba(37,99,235,.14);
        }

        body.m238-apple-ui .m238-main button[class*="bg-blue-600"]:hover,
        body.m238-apple-ui .m238-main button[class*="bg-blue-500"]:hover {
          background: var(--m238-accent-hover) !important;
        }

        /* Tables */
        body.m238-apple-ui .m238-main table {
          background: var(--m238-panel-solid) !important;
          color: var(--m238-text) !important;
          border-collapse: separate;
          border-spacing: 0;
        }

        body.m238-apple-ui .m238-main thead {
          background: #f8fafc !important;
        }

        body.m238-apple-ui .m238-main th {
          color: #64748b !important;
          font-size: 11px !important;
          font-weight: 750 !important;
          letter-spacing: .045em;
          text-transform: uppercase;
          border-color: var(--m238-border) !important;
        }

        body.m238-apple-ui .m238-main td {
          color: var(--m238-text);
          border-color: var(--m238-border) !important;
        }

        body.m238-apple-ui .m238-main tbody tr {
          transition: background .13s ease;
        }

        body.m238-apple-ui .m238-main tbody tr:hover {
          background: #f8fbff !important;
        }

        /* No-flash guards for enhanced views */
        body.m238-apple-ui [data-settings-native-root] > :not(:first-child):not([data-m238-settings-redesign]) {
          display: none !important;
        }

        body.m238-apple-ui [data-staff-performance-root] > section:nth-of-type(n+2) {
          display: none !important;
        }

        body.m238-apple-ui [data-staff-performance-root]:has([data-live-staff]) [data-staff-live-loading] {
          display: none !important;
        }

        body.m238-apple-ui [data-overview-boot] {
          min-height: 420px;
        }

        /* Native embedded pages */
        body.m238-apple-ui .m238-native-view {
          color: var(--m238-text);
        }

        body.m238-apple-ui .m238-native-view .bg-white {
          background: var(--m238-panel-solid) !important;
        }

        body.m238-apple-ui .m238-native-view .bg-slate-50 {
          background: var(--m238-panel-subtle) !important;
        }

        /* Desktop drawer: opening the menu does not move or resize the page. */
        @media (min-width:1024px) {
          body.m238-apple-ui .m238-app-shell {
            display: grid !important;
            grid-template-columns: minmax(0,1fr) !important;
          }

          body.m238-apple-ui .m238-main > header > div {
            padding-left: 70px !important;
          }

          body.m238-apple-ui.m238-motion-ready .m238-sidebar,
          body.m238-apple-ui .m238-sidebar {
            position: fixed !important;
            inset: 0 auto 0 0 !important;
            z-index: 80 !important;
            width: 248px !important;
            min-width: 248px !important;
            transform: translateX(0);
            opacity: 1;
            visibility: visible;
            will-change: transform, opacity;
            transition:
              transform 360ms cubic-bezier(0.22, 1, 0.36, 1),
              opacity 240ms ease,
              visibility 0s linear;
          }

          body.m238-apple-ui.m238-motion-ready.m238-sidebar-hidden .m238-sidebar,
          body.m238-sidebar-hidden .m238-sidebar {
            transform: translateX(-100%);
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
            transition:
              transform 260ms cubic-bezier(0.4, 0, 1, 1),
              opacity 140ms ease,
              visibility 0s linear 260ms;
          }

          body.m238-apple-ui .m238-main,
          body.m238-sidebar-hidden .m238-main {
            min-width: 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
          }

          body.m238-apple-ui .m238-main > div[class*="px-4"] {
            max-width: 1700px;
            padding-left: 32px !important;
            padding-right: 32px !important;
          }

          .m238-sidebar-overlay {
            position: fixed;
            inset: 0;
            z-index: 70;
            border: 0;
            padding: 0;
            background: rgba(15,23,42,.22);
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
            transition: opacity 160ms ease, visibility 0s linear 160ms;
          }

          .m238-sidebar-overlay.is-open {
            opacity: 1;
            visibility: visible;
            pointer-events: auto;
            transition: opacity 160ms ease, visibility 0s;
          }
        }

        @media (min-width:1024px) and (prefers-reduced-motion:no-preference) {
          body.m238-apple-ui:not(.m238-sidebar-hidden) .m238-sidebar :is(.m238-sidebar-brand, nav > *) {
            animation: m238-drawer-items 325ms cubic-bezier(.22,1,.36,1) backwards;
            animation-delay: 55ms;
          }
          body.m238-apple-ui:not(.m238-sidebar-hidden) .m238-sidebar nav > :nth-child(2) { animation-delay: 100ms; }
          body.m238-apple-ui:not(.m238-sidebar-hidden) .m238-sidebar nav > :nth-child(n+3) { animation-delay: 145ms; }
        }
        @keyframes m238-drawer-items {
          from { opacity: 0; translate: -10px 0; }
          to { opacity: 1; translate: 0 0; }
        }

        /* Mobile — prioritize scanning, not desktop compression */
        @media (max-width:1023px) {
          body.m238-apple-ui .m238-app-shell {
            display: block !important;
          }

          body.m238-apple-ui .m238-sidebar {
            position: fixed !important;
            inset: 0 auto 0 0 !important;
            width: min(86vw, 310px) !important;
            height: 100dvh !important;
            z-index: 80 !important;
            border-bottom: 0 !important;
            box-shadow: 22px 0 70px rgba(2,6,23,.34);
          }

          body.m238-apple-ui .m238-main {
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
          }

          body.m238-apple-ui .m238-sidebar {
            transform: translateX(0);
            opacity: 1;
            visibility: visible;
            pointer-events: auto;
            will-change: transform;
            transition:
              transform 250ms cubic-bezier(0.22, 1, 0.36, 1),
              opacity 180ms ease,
              visibility 0s linear;
          }

          body.m238-sidebar-hidden .m238-sidebar {
            display: block !important;
            transform: translateX(-104%);
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
            transition:
              transform 250ms cubic-bezier(0.22, 1, 0.36, 1),
              opacity 160ms ease,
              visibility 0s linear 250ms;
          }

          .m238-sidebar-overlay {
            position: fixed;
            inset: 0;
            z-index: 70;
            border: 0;
            padding: 0;
            background: rgba(2,6,23,.42);
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
            transition:
              opacity 220ms ease,
              visibility 0s linear 220ms;
            -webkit-tap-highlight-color: transparent;
          }

          .m238-sidebar-overlay.is-open {
            opacity: 1;
            visibility: visible;
            pointer-events: auto;
            transition:
              opacity 220ms ease,
              visibility 0s linear;
          }

          body.m238-apple-ui .m238-main > header > div {
            min-height: 62px;
            padding-left: 64px !important;
          }

          .m238-menu-open {
            top: 11px;
            left: 12px;
          }
        }

        @media (max-width:768px) {
          body.m238-apple-ui .m238-main,
          body.m238-apple-ui .m238-main > div[class*="px-4"] {
            overflow-anchor: none !important;
          }
        }

        @media (max-width:640px) {
          body.m238-apple-ui .m238-main > div[class*="px-4"] {
            padding-left: 14px !important;
            padding-right: 14px !important;
            padding-top: 20px !important;
          }

          body.m238-apple-ui .m238-main h1 {
            font-size: 28px !important;
          }

          body.m238-apple-ui .m238-main section[class*="rounded-3xl"] {
            border-radius: 17px !important;
          }

          body.m238-apple-ui .m238-main article {
            border-radius: 15px !important;
          }

          body.m238-apple-ui .m238-main table {
            font-size: 12px;
          }
        }

        /* Dark mode uses the global M238 design tokens from app/globals.css */
        .dark body.m238-apple-ui {
          --m238-bg: var(--dark-bg);
          --m238-panel: var(--dark-surface);
          --m238-panel-solid: var(--dark-surface);
          --m238-panel-subtle: var(--dark-surface-hover);
          --m238-text: var(--dark-text-primary);
          --m238-muted: var(--dark-text-secondary);
          --m238-muted-2: var(--dark-text-muted);
          --m238-border: var(--dark-border);
          --m238-border-strong: #303640;
          --m238-accent: var(--dark-accent);
          --m238-accent-soft: rgba(10,132,255,.12);
          --m238-shadow-xs: none;
          --m238-shadow-sm: none;
          --m238-shadow-md: none;
          color-scheme: dark;
        }


        /* Desktop polish: same components and layout, calmer surfaces and hierarchy. */
        @media (min-width:1024px) {
          html:not(.dark) body.m238-apple-ui {
            --block-bg: #f3f5f8;
            --block-surface: #ffffff;
            --block-border: #e2e7ef;
            --m238-bg: #f3f5f8;
            --m238-panel-subtle: #f3f5f8;
            --m238-text: #172033;
            --m238-muted: #58657a;
            --m238-border: #e2e7ef;
            --m238-accent: #245dd8;
            --m238-accent-hover: #194cbb;
            --m238-shadow-xs: 0 1px 2px rgba(19,33,60,.05);
            --m238-shadow-sm: 0 2px 8px rgba(19,33,60,.055);
            --m238-shadow-md: 0 5px 18px rgba(19,33,60,.07);
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar {
            --m238-sidebar-bg: #ffffff;
            --m238-sidebar-bg-2: #ffffff;
            --m238-sidebar-text: #35425a;
            --m238-sidebar-muted: #62718b;
            background: #ffffff !important;
            border-right-color: #e2e7ef !important;
            box-shadow: none;
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar .m238-sidebar-brand .font-extrabold,
          html:not(.dark) body.m238-apple-ui .m238-sidebar nav > div > button {
            color: #172033 !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar [class*="text-white/70"] {
            color: #58657a !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar .m238-sidebar-brand {
            border-color: #e2e7ef !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar .size-11 {
            background: #245dd8 !important;
            box-shadow: none !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar nav button svg,
          html:not(.dark) body.m238-apple-ui .m238-sidebar [data-m238-sidebar-close] {
            color: #52627c !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar nav button:hover {
            background: #f0f3f8 !important;
            color: #172033 !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar nav :is(button.is-active,button[aria-current="page"],button[class*="bg-white/20"]) {
            background: #eaf0ff !important;
            color: #19479f !important;
            border-color: #dde8fe !important;
            box-shadow: none !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-sidebar nav :is(button.is-active,button[aria-current="page"],button[class*="bg-white/20"]) svg {
            color: #245dd8 !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-main > header {
            background: #ffffff !important;
            border-color: #e2e7ef !important;
            box-shadow: none !important;
          }
          html:not(.dark) body.m238-apple-ui .m238-overview-canvas :is(section,section > div > div)[class*="rounded-2xl"] {
            border-color: #e2e7ef !important;
            box-shadow: 0 1px 3px rgba(19,33,60,.06) !important;
          }
          body.m238-apple-ui .m238-overview-canvas :is(table, b, .font-black) {
            font-variant-numeric: tabular-nums;
          }
          body.m238-apple-ui :is(.m238-sidebar,.m238-main) :is(button,a):focus-visible {
            outline: 2px solid var(--m238-accent);
            outline-offset: 2px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          body.m238-apple-ui *,
          body.m238-apple-ui *::before,
          body.m238-apple-ui *::after {
            scroll-behavior: auto !important;
            transition-duration: .01ms !important;
          }
        }
      `}</style>
    </>
  );
}
