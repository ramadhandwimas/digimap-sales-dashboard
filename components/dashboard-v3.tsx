"use client";
import {staffOnDuty,dutyPending,type DutyRoster} from "@/lib/report-duty-roster";
import {DelayedHandLoader} from "@/components/m238-hand-loader";
import {overviewPeriodYears} from "@/lib/m238-overview-period";
import SpvMenuLink from "@/components/spv-menu-link";
import TransactionQueueShortcut from "@/components/transaction-queue-shortcut";
import CashierSidebarMenu from "@/components/cashier-sidebar-menu";
import {SpwStoreSelect} from "@/components/spw-store-select";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Cloud,
  CreditCard,
  FileSpreadsheet,
  Gauge,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Moon,
  PackageSearch,
  RefreshCw,
  Settings,
  Sun,
  Tag,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
  WalletCards,
  WandSparkles,
} from "lucide-react";
import { ExportMenu } from "@/components/export-menu";
import DataCopasRepair from "@/components/data-copas-repair";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  CxMemberRecord,
  FeedbackRecord,
  M238Payload,
  StaffMetric,
} from "@/lib/m238-types";
import {
  exportReportPdf,
  exportReportPng,
  exportReportXlsx,
  type ExportSheet,
} from "@/lib/dashboard-export";

const money = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }),
  num = new Intl.NumberFormat("id-ID"),
  pct = (v: number) =>
    `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(v)}%`,
  ach = (v: number, t: number) => (t ? (v / t) * 100 : 0);
const today = () =>
  new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date());
const currentPeriod = () => today().slice(0, 7),
  months = overviewPeriodYears(today()).filter(year=>year>=2026).flatMap(year=>Array.from({length:12},(_,i)=>`${year}-${String(i+1).padStart(2,"0")}`)),
  monthName = (v: string) =>
    new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
      new Date(`${v}-01T00:00:00`),
    );
type RefreshSetting = "auto" | "60000" | "300000" | "600000";
type ThemeStyle = "classic" | "natural" | "worklife" | "happiness" | "premium";
type FontSize = "small" | "normal" | "large";
type DailyStaff = {
  id: string;
  name: string;
  position: string;
  share: number;
  status: string;
  amount: number;
  accessories: number;
  vas: number;
  qty: number;
  invoices: number;
  upt: number;
  atv: number;
  targets: { amount: number; accessories: number; vas: number };
  lob: {
    iphone: number;
    mac: number;
    ipad: number;
    watch: number;
    airpods: number;
  };
  vasDetail: {
    qoala: { qty: number; value: number };
    telkomsel: { qty: number; value: number };
    xl: { qty: number; value: number };
    indosat: { qty: number; value: number };
  };
};
type DailyPayload = {
  date: string;
  staff: DailyStaff[];
  total: {
    amount: number;
    target: number;
    accessories: number;
    accTarget: number;
    vas: number;
    vasTarget: number;
    qty: number;
    invoices: number;
    upt: number;
  };
  snapshotLocked: boolean;
  targetSnapshotLocked?: boolean;
  salesSnapshotLocked?: boolean;
  error?: string;
};

function Filter({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-[.12em] text-slate-400">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="m238-pill-control h-11 w-full rounded-xl border bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-blue-200 dark:bg-slate-900 dark:text-slate-100"
      >
        {children}
      </select>
    </label>
  );
}
function Card({
  label,
  value,
  sub,
  tone = "blue",
  icon: Icon = TrendingUp,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "blue" | "green" | "amber" | "violet" | "rose";
  icon?: typeof TrendingUp;
}) {
  const c = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    violet: "bg-violet-50 text-violet-600",
    rose: "bg-rose-50 text-rose-600",
  }[tone];
  return (
    <article data-tone={tone} className="m238-block-card min-w-0 rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-500">{label}</p>
        <span className={`m238-block-icon shrink-0 rounded-xl p-2.5 ${c}`}>
          <Icon className="size-5" />
        </span>
      </div>
      <p className="mt-4 break-words text-xl font-black tracking-[-.035em] sm:text-2xl">
        {value}
      </p>
      <p className="mt-3 border-t border-dashed pt-3 text-xs text-slate-500">
        {sub}
      </p>
    </article>
  );
}
function SectionTitle({
  title,
  sub,
  right,
}: {
  title: string;
  sub: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="m238-section-title flex items-center justify-between gap-4 border-b px-5 py-4">
      <div>
        <h2 className="font-extrabold">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{sub}</p>
      </div>
      {right}
    </div>
  );
}
function Empty({
  text = "Belum ada data pada filter ini.",
}: {
  text?: string;
}) {
  return (
    <TableRow>
      <TableCell colSpan={20} className="h-32 text-center text-slate-400">
        <div className="m238-empty-state mx-auto flex max-w-sm flex-col items-center gap-2">
          <span aria-hidden="true" className="m238-empty-blocks"><i/><i/><i/></span>
          <span>{text}</span>
        </div>
      </TableCell>
    </TableRow>
  );
}
function PeriodFilter({
  period,
  setPeriod,
}: {
  period: string;
  setPeriod: (v: string) => void;
}) {
  return (
    <section className="m238-filter-block mb-5 rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-950">
      <div className="max-w-xs">
        <Filter label="Filter Bulan" value={period} onChange={setPeriod}>
          {months.map((x) => (
            <option key={x} value={x}>
              {monthName(x)}
            </option>
          ))}
        </Filter>
      </div>
    </section>
  );
}
function Bar({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  const w = max ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div>
      <div className="mb-2 flex justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="font-bold">{money.format(value)}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-blue-600"
          style={{ width: `${Math.min(100, w)}%` }}
        />
      </div>
    </div>
  );
}

export default function DashboardV3({legacyDesktop=false}:{legacyDesktop?:boolean}) {
  const [tab, setTab] = useState("dashboard"),
    [period, setPeriod] = useState(
      currentPeriod(),
    ),
    [staff, setStaff] = useState("ALL"),
    [data, setData] = useState<M238Payload | null>(null),
    [loading, setLoading] = useState(true),
    [dark, setDark] = useState(false),
    [refreshSetting, setRefreshSetting] = useState<RefreshSetting>("auto"),
    [themeStyle, setThemeStyle] = useState<ThemeStyle>("worklife"),
    [fontSize, setFontSize] = useState<FontSize>("normal"),
    [message, setMessage] = useState(""),
    [invoice, setInvoice] = useState(""),
    [saving, setSaving] = useState(false),
    [uploadStatus, setUploadStatus] = useState(""),
    [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
      dashboard: true,
      "target-focus": false,
        kasir: false,
        "stock-tools": false,
      administration: false,
      reporting: false,
      system: false,
    }),
fileRef = useRef<HTMLInputElement>(null),
    uploadingRef = useRef(false);

  useEffect(() => {
    const closeNativeNavGroups = () => {
      if (!window.matchMedia("(max-width: 1023px)").matches) return;

      setOpenGroups({
        dashboard: false,
        "target-focus": false,
        kasir: false,
        "stock-tools": false,
        administration: false,
        reporting: false,
        system: false,
      });
    };

    window.addEventListener(
      "m238:close-native-nav-groups",
      closeNativeNavGroups
    );

    return () => {
      window.removeEventListener(
        "m238:close-native-nav-groups",
        closeNativeNavGroups
      );
    };
  }, []);



  useEffect(() => {
    const search=new URLSearchParams(window.location.search),targetPeriod=search.get("targetPeriod");
    if(targetPeriod&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(targetPeriod)){setPeriod(targetPeriod);setTab("dashboard")}
    if (search.get("section")==="settings") {
      setTab("settings");
    }
    if (new URLSearchParams(window.location.search).get("section")==="kasir") {
      setOpenGroups({ dashboard:false, "target-focus":false, kasir:true, "stock-tools":false, administration:false, reporting:false, system:false });
      return;
    }
    if (window.matchMedia("(max-width: 1023px)").matches) {
      setOpenGroups({
        dashboard: false,
        "target-focus": false,
        kasir: false,
        "stock-tools": false,
        administration: false,
        reporting: false,
        system: false,
      });
    }
  }, []);

  useEffect(() => {
    const closeNativeGroups = () => {
      if (!window.matchMedia("(max-width: 1023px)").matches) return;

      setOpenGroups({
        dashboard: false,
        "target-focus": false,
        kasir: false,
        "stock-tools": false,
        administration: false,
        reporting: false,
        system: false,
      });
    };

    window.addEventListener(
      "m238:close-native-nav-groups",
      closeNativeGroups
    );

    return () => {
      window.removeEventListener(
        "m238:close-native-nav-groups",
        closeNativeGroups
      );
    };
  }, []);


  useEffect(() => {
    const d = localStorage.getItem("m238-theme") === "dark";
    setDark(d);
    document.documentElement.classList.toggle("dark", d);
    document.documentElement.dataset.theme = d ? "dark" : "light";
    const r = (localStorage.getItem("m238-refresh") ||
      "auto") as RefreshSetting;
    if (["auto", "60000", "300000", "600000"].includes(r)) setRefreshSetting(r);
    const t = (localStorage.getItem("m238-style") || "worklife") as ThemeStyle;
    if (["classic", "natural", "worklife", "happiness", "premium"].includes(t))
      setThemeStyle(t);
    const f = (localStorage.getItem("m238-font") || "normal") as FontSize;
    if (["small", "normal", "large"].includes(f)) setFontSize(f);
  }, []);
  useEffect(() => {
    const syncDashboardTheme = (event: Event) => {
      const custom = event as CustomEvent<{ theme?: ThemeStyle }>;
      const value =
        custom.detail?.theme ||
        (localStorage.getItem("m238-style") as ThemeStyle | null);
      if (
        value &&
        ["classic", "natural", "worklife", "happiness", "premium"].includes(value)
      ) {
        setThemeStyle(value);
      }
    };
    window.addEventListener("m238:dashboard-theme-change", syncDashboardTheme);
    return () =>
      window.removeEventListener(
        "m238:dashboard-theme-change",
        syncDashboardTheme,
      );
  }, []);

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
        const r = await fetch(
          `/api/data?period=${period}${force ? `&refresh=1&t=${Date.now()}` : ""}`,
          force ? { cache: "no-store" } : undefined,
        );
        setData(await r.json());
      } finally {
        setLoading(false);
      }
    },
    [period],
  );
  useEffect(() => {
    const needsLegacyData = ["staff", "incentive", "cx", "settings"].includes(tab);
    if (!needsLegacyData) {
      setLoading(false);
      return;
    }

    void load();
    const delay = refreshSetting === "auto" ? 60000 : Number(refreshSetting),
      timer = setInterval(() => {
        if (
          !uploadingRef.current &&
          document.visibilityState === "visible"
        )
          void load();
      }, delay);
    return () => clearInterval(timer);
  }, [load, refreshSetting, tab]);
  const toggleTheme = () => {
      const v = !dark;
      setDark(v);
      document.documentElement.classList.toggle("dark", v);
      document.documentElement.dataset.theme = v ? "dark" : "light";
      localStorage.setItem("m238-theme", v ? "dark" : "light");
      window.dispatchEvent(new StorageEvent("storage", { key: "m238-theme", newValue: v ? "dark" : "light" }));
    },
    changeRefresh = (v: RefreshSetting) => {
      setRefreshSetting(v);
      localStorage.setItem("m238-refresh", v);
    },
    changeTheme = (v: ThemeStyle) => {
      setThemeStyle(v);
      localStorage.setItem("m238-style", v);
    },
    changeFont = (v: FontSize) => {
      setFontSize(v);
      localStorage.setItem("m238-font", v);
    };
  const upload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return setMessage("Pilih file SPW terlebih dahulu.");
    setSaving(true);
    uploadingRef.current = true;
    setUploadStatus("Mengunggah…");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("store", fileRef.current?.dataset.store||"M238");
      const r = await fetch("/api/upload-spw", { method: "POST", body }),
        j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setMessage(`SPW ${j.store||"M238"} berhasil. Gabungan M238 + M996: Rp ${num.format(Number(j.combinedAmount)||0)}.`);
      await load(true);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Upload gagal");
    } finally {
      setSaving(false);
      uploadingRef.current = false;
      setUploadStatus("");
    }
  };
  const saveInvoice = async () => {
    if (!invoice.trim()) return;
    setSaving(true);
    try {
      const r = await fetch("/api/exchange", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ invoice }),
        }),
        j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setMessage(`Invoice ${j.invoice} berhasil disimpan.`);
      setInvoice("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Gagal menyimpan invoice");
    } finally {
      setSaving(false);
    }
  };
  const filtered = useMemo(
      () =>
        data?.monthlyStaff.filter((x) => staff === "ALL" || x.id === staff) ??
        [],
      [data, staff],
    ),
    navGroups = [
      {
        key: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        items: [
          { key: "dashboard", label: "Overview", icon: LayoutDashboard },
          ...(legacyDesktop ? [
            { key: "daily", label: "Daily Sales", icon: TrendingUp },
            { key: "daily-summary", label: "Daily Summary", icon: ClipboardList },
          ] : []),
          { key: "staff", label: "Staff Performance", icon: Users },
          { key: "incentive", label: "Est. Incentive", icon: WalletCards },
          ...(legacyDesktop ? [{ key: "soh", label: "SOH", icon: PackageSearch }] : []),
        ],
      },
      {
        key: "target-focus",
        label: "Target Fokus",
        icon: Gauge,
        items: [
          { key: "lob-focus", label: "LOB Target Fokus", icon: Gauge },
          {
            key: "product-focus",
            label: "Product Fokus 3PP",
            icon: FileSpreadsheet,
          },
          { key: "vas-focus", label: "VAS Fokus", icon: WandSparkles },
        ],
      },
      {
        key: "kasir",
        label: "Kasir",
        icon: CreditCard,
        // Keep newly added operations reachable without relocating the classic pages.
        items: legacyDesktop ? [
          { key: "transaction-queue", label: "Antrean Transaksi", icon: CreditCard, href: "/transaction-queue?from=kasir&view=queue" },
          { key: "cashier-spw", label: "Upload SPW", icon: Upload },
          { key: "cashier-cutoff", label: "Cut Off Data", icon: ClipboardCheck },
          { key: "cashier-exchange", label: "Exchange / Cancel", icon: FileSpreadsheet },
          { key: "cashier-compile", label: "Compile Data M996", icon: FileSpreadsheet },
          { key: "cashier-labels", label: "Tom & Jerry", icon: Tag, href: "/tom-jerry" },
          { key: "cashier-spw-clear", label: "Clear SPW (Admin)", icon: ClipboardCheck },
        ] : [], // Classic mobile keeps its existing compact menu.
      },
      {
        key: "stock-tools",
        label: "Stok Toko",
        icon: PackageSearch,
        items: [
          ...(!legacyDesktop ? [{ key: "soh", label: "SOH", icon: PackageSearch }] : []),
          { key: "cashier-soh-upload", label: "Upload SOH", icon: Upload },
          { key: "cashier-stock-request", label: "Stock Request MD", icon: FileSpreadsheet },
          { key: "cashier-soh-clear", label: "Clear SOH (Admin)", icon: ClipboardCheck },
        ],
      },
      {
        key: "administration",
        label: "Administrasi",
        icon: ClipboardCheck,
        items: [
          ...(legacyDesktop ? [
            { key: "mading", label: "Mading", icon: FileSpreadsheet },
            { key: "bnpl", label: "BNPL & Trade-In", icon: CreditCard },
            { key: "promo-board", label: "Promo Board", icon: Tag, href: "/promo-board" },
            { key: "price-ticket", label: "Price Ticket", icon: FileSpreadsheet, href: "/price-ticket" },
          ] : []),
          {
            key: "checklist-spv",
            label: "Checklist Store - SPV",
            icon: ClipboardCheck,
            href: "https://forms.cloud.microsoft/pages/responsepage.aspx?id=iAw5Rakbn0eYpYaKADRxVqklIyFb72JDrV7GtVMqEcNUMUdNM1Q1VU4zTU9PTlpVTERHVUpZUk9BQS4u&route=shorturl",
            external: true,
          },
          {
            key: "checklist-staff",
            label: "Checklist Store - Staff",
            icon: ClipboardCheck,
            href: "https://forms.cloud.microsoft/pages/responsepage.aspx?id=iAw5Rakbn0eYpYaKADRxVqklIyFb72JDrV7GtVMqEcNUQVpVV1hBVTdHTDVDWVlMRkE0V0lRVDQySS4u&route=shorturl",
            external: true,
          },
          ...(legacyDesktop ? [{ key: "price-upload", label: "Upload Data", icon: Upload, href: "/price-upload" }] : []),
        ],
      },
      {
        key: "reporting",
        label: "Reporting",
        icon: ChartNoAxesCombined,
        items: [
          { key: "feedback", label: "Feedback", icon: MessageSquare },
          {
            key: "cx",
            label: "NPS/CX & Member",
            icon: Cloud,
          },
          {
            key: "weekly",
            label: "Weekly Report",
            icon: ChartNoAxesCombined,
          },
          {
            key: "weekly-reason",
            label: "Weekly Reason",
            icon: WandSparkles,
          },
        ],
      },
      {
        key: "system",
        label: "System",
        icon: Settings,
        items: [
          { key: "settings", label: "Settings", icon: Settings },
        ],
      },
    ] as const,
    // Preserve the pre-Kasir desktop order; append newer operation groups.
    visibleNavGroups = legacyDesktop
      ? [navGroups[0], navGroups[1], navGroups[4], navGroups[5], navGroups[2], navGroups[3], navGroups[6]]
      : navGroups,
    sidebarGroupIconColor = {
      dashboard: "text-sky-400",
      "target-focus": "text-violet-400",
      kasir: "text-blue-400",
      "stock-tools": "text-teal-400",
      administration: "text-orange-400",
      reporting: "text-emerald-400",
      system: "text-slate-400",
    } as Record<string, string>,
    sidebarItemIconColor = {
      dashboard: "text-sky-400",
      daily: "text-emerald-400",
      "daily-summary": "text-amber-400",
      staff: "text-violet-400",
      incentive: "text-cyan-400",
      soh: "text-orange-400",
      "lob-focus": "text-rose-400",
      "product-focus": "text-yellow-400",
      "vas-focus": "text-fuchsia-400",
      mading: "text-sky-400",
      bnpl: "text-emerald-400",
      "price-upload": "text-yellow-400",
      "checklist-spv": "text-teal-400",
      "checklist-staff": "text-cyan-400",
      upload: "text-indigo-400",
      feedback: "text-rose-400",
      cx: "text-sky-400",
      weekly: "text-emerald-400",
      "weekly-reason": "text-amber-400",
      settings: "text-slate-400",
    } as Record<string, string>,
    activeLabel =
      (
        {
          dashboard: "Overview",
          daily: "Daily Sales",
          staff: "Staff Performance",
          incentive: "Est. Incentive",
          feedback: "Feedback",
          settings: "Settings",
        } as Record<string, string>
      )[tab] ?? "Dashboard";
  const theme = {
      classic: { shell: "bg-slate-50", side: "bg-[#086aad]" },
      natural: {
        shell: "bg-emerald-50/50",
        side: "bg-gradient-to-b from-emerald-600 to-teal-700",
      },
      worklife: {
        shell: "bg-slate-50",
        side: "bg-gradient-to-b from-slate-800 to-blue-900",
      },
      happiness: {
        shell: "bg-amber-50/60",
        side: "bg-gradient-to-b from-orange-500 via-rose-500 to-violet-600",
      },
      premium: {
        shell: "bg-slate-100",
        side: "bg-gradient-to-b from-slate-950 to-slate-900",
      },
    }[themeStyle],
    font = {
      small: "text-[14px]",
      normal: "text-[16px]",
      large: "text-[18px]",
    }[fontSize];
  return (
    <div
      className={`m238-app-shell min-h-screen ${theme.shell} ${font} text-slate-950 dark:bg-slate-900 dark:text-slate-100 lg:grid lg:grid-cols-[236px_minmax(0,1fr)]`}
    >
      <aside
        className={`m238-sidebar ${theme.side} border-b text-white lg:sticky lg:top-0 lg:h-screen lg:border-b-0`}
      >
        <div className="flex h-full flex-col">
          <div className="p-5">
            <div className="m238-sidebar-brand flex items-center gap-3 border-b border-white/15 pb-5">
              <div className="grid size-11 place-items-center rounded-xl bg-white/15 font-black lg:!hidden">
                M238
              </div>
              <div className="min-w-0 flex-1 lg:!hidden">
                <p className="font-extrabold">Digimap PIM 2</p>
                <p className="mt-0.5 text-[11px] font-semibold tracking-[.02em] text-white/70">
                  Sales Dashboard
                </p>
                <span aria-hidden="true" className="m238-sidebar-blocks">
                  <i /><i /><i />
                </span>
              </div>
              <div className="hidden min-w-0 flex-1 items-center lg:flex">
                <img src="/brand/digimap-by-map-ink.svg" alt="Digimap by MAP" width={132} height={41} className="h-auto w-[132px] max-w-full dark:hidden" draggable={false} />
                <img src="/brand/digimap-by-map-white.svg" alt="Digimap by MAP" width={132} height={41} className="hidden h-auto w-[132px] max-w-full dark:block" draggable={false} />
              </div>
            </div>
          </div>
          <nav className="space-y-2 px-3 pb-4">
            {visibleNavGroups.map((group) => {
              const GroupIcon = group.icon,
                opened = openGroups[group.key];
              return (
                <div key={group.key} className="rounded-xl bg-white/5 p-1">
                  <button
                    onClick={() => {
                      if (window.matchMedia("(max-width: 1023px)").matches) {
                        document
                          .querySelectorAll<HTMLElement>(
                            "[data-target-focus-group] .mt-1, [data-administration-group] .mt-1"
                          )
                          .forEach((el) => el.classList.add("hidden"));
                      }

                      setOpenGroups((value) => {
                          const mobile = window.matchMedia("(max-width: 1023px)").matches;

                          if (!mobile) {
                            return {
                              ...value,
                              [group.key]: !value[group.key],
                            };
                          }

                          const isOpen = value[group.key];

                          document
                            .querySelectorAll<HTMLElement>(
                              "[data-target-focus-group] .mt-1, [data-administration-group] .mt-1"
                            )
                            .forEach((el) => el.classList.add("hidden"));

                          return {
                            dashboard: false,
        "target-focus": false,
        kasir: false,
        "stock-tools": false,
        administration: false,
        reporting: false,
        system: false,
                            [group.key]: !isOpen,
                          };
                        });
                    }}
                    aria-expanded={opened}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-sm font-black hover:bg-white/10"
                  >
                    <GroupIcon className={`size-4 shrink-0 ${sidebarGroupIconColor[group.key] ?? "text-slate-300"}`} />
                    <span className="flex-1 text-left">{group.label}</span>
                    <ChevronDown
                      className={`size-4 transition ${opened ? "rotate-180" : ""}`}
                    />
                  </button>
                  {opened ? (
                    <div className="mt-2 ml-4 space-y-1 border-l border-white/10 pl-3 lg:ml-0 lg:mt-1 lg:border-l-0 lg:pl-0">
                      {group.key === "kasir" && !legacyDesktop ? <CashierSidebarMenu activeKey={tab} iconColor={sidebarItemIconColor} onSelect={item=>{
                        if(item.href) window.location.href=item.href;
                        else if(!item.key.startsWith("cashier-")) setTab(item.key);
                      }}/> : group.items.map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <button
                            key={item.key}
                            onClick={() => {
                              if ("href" in item && typeof item.href === "string") {
                                if ("external" in item && item.external)
                                  window.open(
                                    item.href,
                                    "_blank",
                                    "noopener,noreferrer",
                                  );
                                else window.location.href = item.href;
                              } else if (!(item.key as string).startsWith("cashier-")) setTab(item.key);
                            }}
                            aria-current={tab === item.key ? "page" : undefined}
                            className={`m238-menu-item flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-bold lg:pl-7 ${tab === item.key ? "is-active" : "text-white/80 hover:bg-white/10"}`}
                          >
                            <ItemIcon className={`size-3.5 shrink-0 ${sidebarItemIconColor[item.key] ?? "text-slate-300"}`} />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <SpvMenuLink desktop/>
          </nav>
        </div>
      </aside>
      <main className="m238-main min-w-0 pb-10">
        <header className="border-b bg-white/90 backdrop-blur-xl dark:bg-slate-950/90">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-7">
            <div className="flex items-center gap-2 text-sm">
              <span aria-hidden="true" className="m238-mini-blocks">
                <i /><i /><i />
              </span>
              <span className="text-slate-400">M238</span>
              <ChevronRight className="size-3.5" />
              <b>{activeLabel}</b>
            </div>
            <div className="flex gap-2">
              <TransactionQueueShortcut desktop/>
              <button
                onClick={toggleTheme}
                aria-label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
                title={dark ? "Mode Terang" : "Mode Gelap"}
                className="rounded-xl border bg-white p-2.5 dark:bg-slate-900"
              >
                {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </button>
              <button
                onClick={() => void load(true)}
                className="flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm font-semibold dark:bg-slate-900"
              >
                <RefreshCw
                  className={`size-4 ${loading ? "animate-spin" : ""}`}
                />
                Perbarui
              </button>
              <form action="/api/auth/logout" method="post">
                <button
                  title="Keluar"
                  className="flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm font-semibold text-rose-600 dark:bg-slate-900"
                >
                  <LogOut className="size-4" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </form>
            </div>
          </div>
        </header>
        <div className="px-4 pt-6 sm:px-7">
          {tab === "dashboard" && <OverviewBootPlaceholder />}{" "}
          {tab === "daily" && <DailySales />}{" "}
          {tab === "staff" && (
            <StaffPerformance
              data={data}
              period={period}
              setPeriod={setPeriod}
              staff={staff}
              setStaff={setStaff}
              rows={filtered}
            />
          )}{" "}
          {tab === "incentive" && (
            <Incentive data={data} period={period} setPeriod={setPeriod} />
          )}{" "}
          {tab === "feedback" && <Feedback period={period} />}{" "}
          {tab === "cx" && <CxMember data={data} period={period} />}{" "}
          {tab === "upload" && (
            <DataUpload
              upload={upload}
              saveInvoice={saveInvoice}
              fileRef={fileRef}
              invoice={invoice}
              setInvoice={setInvoice}
              saving={saving}
              uploadStatus={uploadStatus}
              message={message}
            />
          )}{" "}
          {tab === "settings" && (
            <SettingsPage
              data={data}
              dark={dark}
              toggleTheme={toggleTheme}
              refresh={refreshSetting}
              setRefresh={changeRefresh}
              theme={themeStyle}
              setTheme={changeTheme}
              font={fontSize}
              setFont={changeFont}
            />
          )}
        </div>
      </main>
    </div>
  );
}

function OverviewBootPlaceholder() {
  return (
    <div data-overview-boot className="space-y-5 m238-hand-skeleton">
      <DelayedHandLoader/>
      <div className="space-y-2">
        <div className="m238-skeleton h-3 w-24 rounded-full" />
        <div className="m238-skeleton h-9 w-52 rounded-xl" />
      </div>
      <div className="m238-skeleton h-14 rounded-2xl" />
      <div className="m238-skeleton h-44 rounded-3xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({length:4}).map((_,i)=><div key={i} className="m238-skeleton h-32 rounded-2xl" />)}
      </div>
    </div>
  );
}

function DashboardHome({
  data,
  period,
  setPeriod,
}: {
  data: M238Payload | null;
  period: string;
  setPeriod: (v: string) => void;
}) {
  const rows = data?.monthlyStaff ?? [],
    top = [...rows].sort((a, b) => b.amount - a.amount).slice(0, 3),
    bottom = [...rows].sort((a, b) => a.amount - b.amount).slice(0, 3),
    a = data?.annual,
    max = Math.max(
      ...(a?.thisYear.map((x) => x.amount) ?? [0]),
      ...(a?.lastYear.map((x) => x.amount) ?? [0]),
      1,
    ),
    s = data?.summary;
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-600">
          M238 Performance Hub
        </p>
        <h1 className="mt-2 text-3xl font-black">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Ringkasan performa penjualan dan tren tahunan.
        </p>
      </div>
      <PeriodFilter period={period} setPeriod={setPeriod} />
      <section className="m238-hero-block overflow-hidden rounded-3xl bg-gradient-to-br from-[#0872b9] to-[#075b97] p-5 text-white shadow-lg">
        <div className="grid gap-5 lg:grid-cols-[1fr_1.7fr] lg:items-center">
          <div>
            <p className="text-sm text-blue-100">Welcome back, Dwimas</p>
            <h2 className="mt-2 text-2xl font-black sm:text-3xl">
              M238 Sales Overview
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              ["MTD Sales", money.format(s?.amount ?? 0)],
              ["Estimate", money.format(s?.estimate ?? 0)],
              [
                "Achievement",
                pct(ach(s?.amount ?? 0, data?.target.amount ?? 0)),
              ],
              ["Store Point", pct(s?.point ?? 0)],
            ].map(([l, v]) => (
              <div
                key={l}
                className="min-w-0 rounded-2xl border border-white/20 bg-white/10 p-3"
              >
                <p className="text-[11px] text-blue-100">{l}</p>
                <p className="mt-1 break-words text-base font-black leading-tight sm:text-lg">
                  {v}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card
          label="Device"
          value={money.format(s?.device ?? 0)}
          sub="Revenue device MTD"
        />
        <Card
          label="Accessories"
          value={money.format(s?.accessories ?? 0)}
          sub="Revenue accessories MTD"
          tone="violet"
        />
        <Card
          label="VAS"
          value={money.format(s?.vas ?? 0)}
          sub="Revenue VAS MTD"
          tone="green"
        />
        <Card
          label="UPT / ATV"
          value={`${(s?.upt ?? 0).toFixed(1)} / ${money.format(s?.atv ?? 0)}`}
          sub="Produktivitas transaksi"
          tone="amber"
          icon={Gauge}
        />
      </section>
      <section className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
          <SectionTitle
            title="Revenue Analytics"
            sub={`MTM, Last Year ${a?.lastYear[0]?.period.slice(0,4)??2025}, dan This Year ${a?.thisYear[0]?.period.slice(0,4)??2026} secara value`}
          />
          <div className="space-y-6 p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <Card
                label="This Month"
                value={money.format(a?.mtm.current ?? 0)}
                sub="Sampai hari berjalan"
              />
              <Card
                label="Previous Month"
                value={money.format(a?.mtm.previous ?? 0)}
                sub="Tanggal pembanding sama"
                tone="violet"
              />
              <Card
                label="MTM Growth"
                value={pct(a?.mtm.growth ?? 0)}
                sub="Month to month"
                tone={(a?.mtm.growth ?? 0) >= 0 ? "green" : "rose"}
                icon={(a?.mtm.growth ?? 0) >= 0 ? TrendingUp : TrendingDown}
              />
            </div>
            <div>
              <h3 className="mb-3 font-extrabold">Last Year {a?.lastYear[0]?.period.slice(0,4)??2025}</h3>
              <div className="space-y-3">
                {a?.lastYear.map((x) => (
                  <Bar
                    key={x.period}
                    label={x.label}
                    value={x.amount}
                    max={max}
                  />
                ))}
              </div>
              <div className="mt-4 flex justify-between border-t pt-4 font-black">
                <span>Total {a?.lastYear[0]?.period.slice(0,4)??2025}</span>
                <span>{money.format(a?.lastYearTotal ?? 0)}</span>
              </div>
            </div>
            <div>
              <h3 className="mb-3 font-extrabold">This Year {a?.thisYear[0]?.period.slice(0,4)??2026}</h3>
              <div className="space-y-3">
                {a?.thisYear.map((x) => (
                  <Bar
                    key={x.period}
                    label={x.label}
                    value={x.amount}
                    max={max}
                  />
                ))}
              </div>
              <div className="mt-4 flex justify-between border-t pt-4 font-black">
                <span>Total {a?.thisYear[0]?.period.slice(0,4)??2026}</span>
                <span>{money.format(a?.thisYearTotal ?? 0)}</span>
              </div>
            </div>
          </div>
        </div>
        <div className="space-y-5">
          <Ranking title="Top Sales 3" rows={top} />
          <Ranking title="Bottom Sales 3" rows={bottom} bottom />
        </div>
      </section>
    </div>
  );
}
function Ranking({
  title,
  rows,
  bottom = false,
}: {
  title: string;
  rows: StaffMetric[];
  bottom?: boolean;
}) {
  return (
    <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
      <SectionTitle
        title={title}
        sub={
          bottom
            ? "3 achievement amount terendah"
            : "3 achievement amount tertinggi"
        }
      />
      <div className="divide-y">
        {rows.map((r, i) => (
          <div key={r.id} className="flex items-center gap-3 p-4">
            <div
              className={`grid size-9 place-items-center rounded-xl font-black ${bottom ? "bg-rose-50 text-rose-600" : "bg-blue-50 text-blue-600"}`}
            >
              {i + 1}
            </div>
            <div className="min-w-0 flex-1">
              <b className="block truncate">{r.name}</b>
              <span className="text-xs text-slate-400">Achievement Amount</span>
            </div>
            <b className="text-sm">{money.format(r.amount)}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

function useDaily(date: string) {
  const [daily, setDaily] = useState<DailyPayload | null>(null),
    [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/daily?date=${date}&t=${Date.now()}`, {
        cache: "no-store",
      });
      setDaily(await r.json());
    } finally {
      setLoading(false);
    }
  }, [date]);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 60000);
    return () => clearInterval(t);
  }, [load]);
  return { daily, loading, load };
}
function DailySales() {
  const reportRef = useRef<HTMLDivElement>(null),
    date = today(),
    { daily, loading, load } = useDaily(date),
    rows = daily?.staff ?? [],
    t = daily?.total,
    exportName = `M238-Daily-Sales-${date}`,
    reportElement = () => {
      if (!reportRef.current)
        throw new Error("Tampilan daily sales belum siap.");
      return reportRef.current;
    },
    downloadXls = async () => {
      const sheets: ExportSheet[] = [
        {
          name: "Daily Summary",
          rows: [
            ["Tanggal", date],
            ["Metric", "Target", "Achievement", "Achievement %"],
            [
              "Sales",
              t?.target ?? 0,
              t?.amount ?? 0,
              ach(t?.amount ?? 0, t?.target ?? 0) / 100,
            ],
            [
              "Accessories",
              t?.accTarget ?? 0,
              t?.accessories ?? 0,
              ach(t?.accessories ?? 0, t?.accTarget ?? 0) / 100,
            ],
            [
              "VAS",
              t?.vasTarget ?? 0,
              t?.vas ?? 0,
              ach(t?.vas ?? 0, t?.vasTarget ?? 0) / 100,
            ],
            ["UPT", "", t?.upt ?? 0, ""],
          ],
        },
        {
          name: "Daily Staff",
          rows: [
            [
              "NIK",
              "Nama",
              "Position",
              "Status",
              "Target",
              "Achievement",
              "Achievement %",
              "Accessories",
              "VAS",
              "Qty",
              "Transactions",
              "UPT",
              "ATV",
              "iPhone",
              "MacBook",
              "iPad",
              "Watch",
              "AirPods",
              "Qoala Qty",
              "Qoala Value",
              "Telkomsel Qty",
              "Telkomsel Value",
              "XL Qty",
              "XL Value",
              "Indosat Qty",
              "Indosat Value",
            ],
            ...rows.map((row) => [
              row.id,
              row.name,
              row.position,
              row.status,
              row.targets.amount,
              row.amount,
              ach(row.amount, row.targets.amount) / 100,
              row.accessories,
              row.vas,
              row.qty,
              row.invoices,
              row.upt,
              row.atv,
              row.lob.iphone,
              row.lob.mac,
              row.lob.ipad,
              row.lob.watch,
              row.lob.airpods,
              row.vasDetail.qoala.qty,
              row.vasDetail.qoala.value,
              row.vasDetail.telkomsel.qty,
              row.vasDetail.telkomsel.value,
              row.vasDetail.xl.qty,
              row.vasDetail.xl.value,
              row.vasDetail.indosat.qty,
              row.vasDetail.indosat.value,
            ]),
          ],
        },
      ];
      await exportReportXlsx(sheets, exportName);
    };
  return (
    <div ref={reportRef} className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black">Daily Sales</h1>
          <p className="mt-1 text-sm text-slate-500">
            Seluruh data mengikuti hari berjalan: {date}.
          </p>
        </div>
        <div className="export-hide flex items-center gap-2">
          <button
            onClick={() => void load()}
            title="Perbarui data"
            className="rounded-xl border bg-white p-3 dark:bg-slate-950"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card
          label="Target vs Achievement"
          value={`${money.format(t?.amount ?? 0)} / ${money.format(t?.target ?? 0)}`}
          sub={pct(ach(t?.amount ?? 0, t?.target ?? 0))}
        />
        <Card
          label="VAS vs Achievement"
          value={`${money.format(t?.vas ?? 0)} / ${money.format(t?.vasTarget ?? 0)}`}
          sub={pct(ach(t?.vas ?? 0, t?.vasTarget ?? 0))}
          tone="green"
        />
        <Card
          label="ACC vs Achievement"
          value={`${money.format(t?.accessories ?? 0)} / ${money.format(t?.accTarget ?? 0)}`}
          sub={pct(ach(t?.accessories ?? 0, t?.accTarget ?? 0))}
          tone="violet"
        />
        <Card
          label="UPT"
          value={(t?.upt ?? 0).toFixed(1)}
          sub={`${num.format(t?.qty ?? 0)} unit / ${num.format(t?.invoices ?? 0)} transaksi`}
          tone="amber"
          icon={Gauge}
        />
      </section>
      <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
        <SectionTitle
          title="Daily Sales Staff"
          sub="Staff sesuai schedule dan staff libur/training yang memiliki penjualan"
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Target</TableHead>
              <TableHead className="text-right">Achievement</TableHead>
              <TableHead className="text-right">%</TableHead>
              <TableHead className="text-right">UPT</TableHead>
              <TableHead className="text-right">ATV</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length ? (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <b>{r.name}</b>
                    <div className="text-xs text-slate-400">{r.position}</div>
                  </TableCell>
                  <TableCell>{r.status}</TableCell>
                  <TableCell className="text-right">
                    {money.format(r.targets.amount)}
                  </TableCell>
                  <TableCell className="text-right font-bold">
                    {money.format(r.amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {pct(ach(r.amount, r.targets.amount))}
                  </TableCell>
                  <TableCell className="text-right">
                    {r.upt.toFixed(1)}
                  </TableCell>
                  <TableCell className="text-right">
                    {money.format(r.atv)}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <Empty />
            )}
            {rows.length > 0 && (
              <TableRow className="bg-slate-50 font-black dark:bg-slate-900">
                <TableCell>TOTAL</TableCell>
                <TableCell>—</TableCell>
                <TableCell className="text-right">
                  {money.format(t?.target ?? 0)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(t?.amount ?? 0)}
                </TableCell>
                <TableCell className="text-right">
                  {pct(ach(t?.amount ?? 0, t?.target ?? 0))}
                </TableCell>
                <TableCell className="text-right">
                  {(t?.upt ?? 0).toFixed(1)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(
                    (t?.invoices ?? 0)
                      ? (t?.amount ?? 0) / (t?.invoices ?? 1)
                      : 0,
                  )}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
      <DailyLob rows={rows} />
      <DailyVas rows={rows} />
    </div>
  );
}
function DailyLob({ rows }: { rows: DailyStaff[] }) {
  const t = rows.reduce(
    (a, r) => ({
      iphone: a.iphone + r.lob.iphone,
      mac: a.mac + r.lob.mac,
      ipad: a.ipad + r.lob.ipad,
      watch: a.watch + r.lob.watch,
      airpods: a.airpods + r.lob.airpods,
    }),
    { iphone: 0, mac: 0, ipad: 0, watch: 0, airpods: 0 },
  );
  return (
    <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
      <SectionTitle
        title="LOB Apple Daily"
        sub="iPhone, MacBook, iPad, dan Watch = device Apple • AirPods = accessories Apple"
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nama</TableHead>
            {[
              "iPhone (Device)",
              "MacBook (Device)",
              "iPad (Device)",
              "Watch (Device)",
              "AirPods (Accessories)",
            ].map((x) => (
              <TableHead key={x} className="text-right">
                {x}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <b>{r.name}</b>
              </TableCell>
              <TableCell className="text-right">{r.lob.iphone}</TableCell>
              <TableCell className="text-right">{r.lob.mac}</TableCell>
              <TableCell className="text-right">{r.lob.ipad}</TableCell>
              <TableCell className="text-right">{r.lob.watch}</TableCell>
              <TableCell className="text-right">{r.lob.airpods}</TableCell>
            </TableRow>
          ))}
          {rows.length > 0 && (
            <TableRow className="bg-slate-50 font-black dark:bg-slate-900">
              <TableCell>TOTAL</TableCell>
              <TableCell className="text-right">{t.iphone}</TableCell>
              <TableCell className="text-right">{t.mac}</TableCell>
              <TableCell className="text-right">{t.ipad}</TableCell>
              <TableCell className="text-right">{t.watch}</TableCell>
              <TableCell className="text-right">{t.airpods}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
}
function DailyVas({ rows }: { rows: DailyStaff[] }) {
  const keys = ["qoala", "telkomsel", "xl", "indosat"] as const,
    t = keys.map((k) =>
      rows.reduce(
        (a, r) => ({
          qty: a.qty + r.vasDetail[k].qty,
          value: a.value + r.vasDetail[k].value,
        }),
        { qty: 0, value: 0 },
      ),
    );
  return (
    <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
      <SectionTitle title="VAS Daily" sub="Sumber RAW SalesPerson AB–AR" />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nama</TableHead>
            {["Qoala", "Telkomsel", "XL", "Indosat"].map((x) => (
              <TableHead key={x} className="text-right">
                {x} Qty / Value
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <b>{r.name}</b>
              </TableCell>
              {keys.map((k) => (
                <TableCell key={k} className="text-right">
                  <b>{r.vasDetail[k].qty}</b>
                  <div className="text-xs text-slate-400">
                    {money.format(r.vasDetail[k].value)}
                  </div>
                </TableCell>
              ))}
            </TableRow>
          ))}
          {rows.length > 0 && (
            <TableRow className="bg-slate-50 font-black dark:bg-slate-900">
              <TableCell>TOTAL</TableCell>
              {t.map((x, i) => (
                <TableCell key={i} className="text-right">
                  <b>{x.qty}</b>
                  <div className="text-xs">{money.format(x.value)}</div>
                </TableCell>
              ))}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
}

function Totals({ rows }: { rows: StaffMetric[] }) {
  return rows.reduce(
    (a, r) => ({
      target: a.target + r.targets.amount,
      amount: a.amount + r.amount,
      acc: a.acc + r.accessories,
      vas: a.vas + r.vas,
      qty: a.qty + r.qty,
      inv: a.inv + r.invoices,
    }),
    { target: 0, amount: 0, acc: 0, vas: 0, qty: 0, inv: 0 },
  );
}
function StaffPerformance({
  data,
  period,
  setPeriod,
  staff,
  setStaff,
  rows,
}: {
  data: M238Payload | null;
  period: string;
  setPeriod: (v: string) => void;
  staff: string;
  setStaff: (v: string) => void;
  rows: StaffMetric[];
}) {
  const t = Totals({ rows });
  return (
    <div data-staff-performance-root className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Staff Performance</h1>
        <p className="mt-1 text-sm text-slate-500">
          Seluruh staff M238 kecuali supervisor dan akun online.
        </p>
      </div>
      <section className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-950">
        <div className="grid gap-4 sm:grid-cols-2">
          <Filter label="Bulan" value={period} onChange={setPeriod}>
            {months.map((x) => (
              <option key={x} value={x}>
                {monthName(x)}
              </option>
            ))}
          </Filter>
          <Filter label="Staff" value={staff} onChange={setStaff}>
            <option value="ALL">Semua Staff</option>
            {data?.staff.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Filter>
        </div>
      </section>
      <div data-staff-live-loading className="space-y-4">
        <div className="m238-skeleton h-24 rounded-2xl" />
        <div className="m238-skeleton h-72 rounded-2xl" />
      </div>
      <section data-staff-legacy className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
        <SectionTitle
          title="Staff Performance"
          sub="Achievement value bulanan"
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead className="text-right">Target</TableHead>
              <TableHead className="text-right">Achievement</TableHead>
              <TableHead className="text-right">%</TableHead>
              <TableHead className="text-right">Accessories</TableHead>
              <TableHead className="text-right">VAS</TableHead>
              <TableHead className="text-right">UPT</TableHead>
              <TableHead className="text-right">ATV</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <b>{r.name}</b>
                  <div className="text-xs text-slate-400">{r.position}</div>
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.targets.amount)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.amount)}
                </TableCell>
                <TableCell className="text-right">
                  {pct(ach(r.amount, r.targets.amount))}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.accessories)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.vas)}
                </TableCell>
                <TableCell className="text-right">{r.upt.toFixed(1)}</TableCell>
                <TableCell className="text-right">
                  {money.format(r.atv)}
                </TableCell>
              </TableRow>
            ))}
            {rows.length > 0 && (
              <TableRow className="bg-slate-50 font-black dark:bg-slate-900">
                <TableCell>TOTAL</TableCell>
                <TableCell className="text-right">
                  {money.format(t.target)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(t.amount)}
                </TableCell>
                <TableCell className="text-right">
                  {pct(ach(t.amount, t.target))}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(t.acc)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(t.vas)}
                </TableCell>
                <TableCell className="text-right">
                  {(t.inv ? t.qty / t.inv : 0).toFixed(1)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(t.inv ? t.amount / t.inv : 0)}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
      <MonthlyLob rows={rows} />
      <MonthlyVas rows={rows} />
    </div>
  );
}
function MonthlyLob({ rows }: { rows: StaffMetric[] }) {
  const t = rows.reduce(
    (a, r) => ({
      iphone: a.iphone + r.lob.iphone,
      mac: a.mac + r.lob.mac,
      ipad: a.ipad + r.lob.ipad,
      watch: a.watch + r.lob.watch,
      airpods: a.airpods + r.lob.airpods,
    }),
    { iphone: 0, mac: 0, ipad: 0, watch: 0, airpods: 0 },
  );
  return (
    <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
      <SectionTitle title="Achievement by LOB" sub="Qty per staff" />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nama</TableHead>
            <TableHead className="text-right">iPhone</TableHead>
            <TableHead className="text-right">MacBook</TableHead>
            <TableHead className="text-right">iPad</TableHead>
            <TableHead className="text-right">Watch</TableHead>
            <TableHead className="text-right">AirPods</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <b>{r.name}</b>
              </TableCell>
              <TableCell className="text-right">{r.lob.iphone}</TableCell>
              <TableCell className="text-right">{r.lob.mac}</TableCell>
              <TableCell className="text-right">{r.lob.ipad}</TableCell>
              <TableCell className="text-right">{r.lob.watch}</TableCell>
              <TableCell className="text-right">{r.lob.airpods}</TableCell>
            </TableRow>
          ))}
          {rows.length > 0 && (
            <TableRow className="bg-slate-50 font-black dark:bg-slate-900">
              <TableCell>TOTAL</TableCell>
              <TableCell className="text-right">{t.iphone}</TableCell>
              <TableCell className="text-right">{t.mac}</TableCell>
              <TableCell className="text-right">{t.ipad}</TableCell>
              <TableCell className="text-right">{t.watch}</TableCell>
              <TableCell className="text-right">{t.airpods}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
}
function MonthlyVas({ rows }: { rows: StaffMetric[] }) {
  const keys = ["qoala", "telkomsel", "xl", "indosat"] as const,
    t = keys.map((k) =>
      rows.reduce(
        (a, r) => ({
          qty: a.qty + r.vasDetail[k].qty,
          value: a.value + r.vasDetail[k].value,
        }),
        { qty: 0, value: 0 },
      ),
    );
  return (
    <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
      <SectionTitle title="Achievement VAS" sub="Value dan qty per staff" />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nama</TableHead>
            {["Qoala", "Telkomsel", "XL", "Indosat"].map((x) => (
              <TableHead key={x} className="text-right">
                {x}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <b>{r.name}</b>
              </TableCell>
              {keys.map((k) => (
                <TableCell key={k} className="text-right">
                  <b>{r.vasDetail[k].qty}</b>
                  <div className="text-xs text-slate-400">
                    {money.format(r.vasDetail[k].value)}
                  </div>
                </TableCell>
              ))}
            </TableRow>
          ))}
          {rows.length > 0 && (
            <TableRow className="bg-slate-50 font-black dark:bg-slate-900">
              <TableCell>TOTAL</TableCell>
              {t.map((x, i) => (
                <TableCell key={i} className="text-right">
                  <b>{x.qty}</b>
                  <div className="text-xs">{money.format(x.value)}</div>
                </TableCell>
              ))}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
}
function Incentive({
  data,
  period,
  setPeriod,
}: {
  data: M238Payload | null;
  period: string;
  setPeriod: (v: string) => void;
}) {
  const rows = data?.monthlyStaff ?? [],
    total = rows.reduce((a, r) => a + r.incentive.total, 0);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Estimasi Incentive Staff</h1>
        <p className="mt-1 text-sm text-slate-500">
          Breakdown seluruh staff M238.
        </p>
      </div>
      <PeriodFilter period={period} setPeriod={setPeriod} />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card
          label="Total Est. Incentive"
          value={money.format(total)}
          sub={`${rows.length} staff`}
          tone="green"
        />
        <Card
          label="Device"
          value={money.format(
            rows.reduce(
              (a, r) =>
                a +
                r.incentive.mac +
                r.incentive.iphone +
                r.incentive.ipad +
                r.incentive.watch,
              0,
            ),
          )}
          sub="Mac, iPhone, iPad, Watch"
        />
        <Card
          label="Accessories"
          value={money.format(
            rows.reduce((a, r) => a + r.incentive.accessories, 0),
          )}
          sub="Per item berdasarkan tier"
          tone="violet"
        />
        <Card
          label="Qoala"
          value={money.format(rows.reduce((a, r) => a + r.incentive.qoala, 0))}
          sub="Estimasi incentive Qoala"
          tone="amber"
        />
      </section>
      <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
        <SectionTitle title="Breakdown Incentive" sub="Estimasi per staff" />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead className="text-right">Mac</TableHead>
              <TableHead className="text-right">iPhone</TableHead>
              <TableHead className="text-right">iPad</TableHead>
              <TableHead className="text-right">Watch</TableHead>
              <TableHead className="text-right">Accessories</TableHead>
              <TableHead className="text-right">Qoala</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <b>{r.name}</b>
                  <div className="text-xs text-slate-400">{r.position}</div>
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.incentive.mac)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.incentive.iphone)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.incentive.ipad)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.incentive.watch)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.incentive.accessories)}
                </TableCell>
                <TableCell className="text-right">
                  {money.format(r.incentive.qoala)}
                </TableCell>
                <TableCell className="text-right font-black">
                  {money.format(r.incentive.total)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}

function Feedback({ period }: { period: string }) {
  const [date, setDate] = useState(today()),
    [records, setRecords] = useState<FeedbackRecord[]>([]),
    [summary, setSummary] = useState(""),
    [daily, setDaily] = useState<DailyPayload | null>(null),
    [duty, setDuty] = useState<DutyRoster | null>(null),
    [scheduleWarning, setScheduleWarning] = useState(""),
    [selected, setSelected] = useState(""),
    [category, setCategory] = useState("external"),
    [text, setText] = useState(""),
    [saving, setSaving] = useState(false),
    [message, setMessage] = useState("");
  const requestId = useRef(0);
  const load = useCallback(async () => {
    const seq=++requestId.current;setDuty(null);setDaily(null);setScheduleWarning("");setRecords([]);setSummary("");
    try {
    const [d, f] = await Promise.all([
      fetch(`/api/daily-fast?date=${date}&refresh=1`, {
        cache: "no-store",
      }).then((r) => r.json()),
      fetch(`/api/feedback?period=${date.slice(0, 7)}&date=${date}`, {
        cache: "no-store",
      }).then((r) => r.json()),
    ]);
    if(seq!==requestId.current)return;
    if(d.error||f.error)throw Error(d.error||f.error);
    setDaily(d);
    setRecords(f.rows ?? []);
    setSummary(f.summary ?? "");
    setDuty(f.dutyRoster||null);
    if(!f.dutyRoster?.available||f.dutyRoster?.warning)setScheduleWarning(f.dutyRoster?.warning||"Schedule belum tersedia.");
    }catch(e){if(seq===requestId.current)setScheduleWarning(e instanceof Error?e.message:"Gagal membaca Schedule.");}
  }, [date]);
  useEffect(() => {
    void load();
  }, [load]);
  const activeDuty=duty?.date===date?duty:null;
  const staffRows = staffOnDuty(daily?.staff ?? [],activeDuty),
    submitted = new Set(
      records
        .filter((record) => record.date === date)
        .map((record) => record.staffId),
    );
  const need = staffRows.filter(
    (row) =>
      row.targets.amount > 0 &&
      ach(row.amount, row.targets.amount) < 100 &&
      !submitted.has(row.id),
  );
  const total = daily?.total,
    storeAchievement = ach(total?.amount ?? 0, total?.target ?? 0),
    belowTarget = staffRows.filter(
      (row) =>
        row.targets.amount > 0 && ach(row.amount, row.targets.amount) < 100,
    ).length;
  const categoryLabel: { [key: string]: string } = {
    external: "Faktor External",
    promo: "Promo yang Berjalan",
    bnpl: "BNPL",
    stock: "Ketersediaan Stok",
    performance: "Performa Staff",
  };
  const openFeedback = (staffId: string) => {
    setSelected(staffId);
    setCategory("external");
    setText("");
    setMessage("");
  };
  const closeFeedback = () => {
    setSelected("");
    setText("");
    setMessage("");
  };
  const save = async () => {
    const person = staffRows.find((row) => row.id === selected);
    if (!person || !text.trim()) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          date,
          staffId: person.id,
          name: person.name,
          category,
          feedback: text,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Feedback gagal disimpan.");
      closeFeedback();
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Feedback gagal disimpan.",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Feedback</h1>
        <p className="mt-1 text-sm text-slate-500">
          Pilih Isi Feedback di samping staff terjadwal masuk yang belum mencapai
          target.
        </p>
      </div>
      <section className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-950">
        <label>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-[.12em] text-slate-400">
            Tanggal
          </span>
          <input
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              closeFeedback();
            }}
            className="h-11 w-full max-w-xs rounded-xl border bg-white px-3 dark:bg-slate-900"
          />
          {daily?.targetSnapshotLocked && daily?.salesSnapshotLocked ? (
            <span className="mt-3 block text-xs font-semibold text-emerald-600 sm:ml-4 sm:mt-0 sm:inline">
              Target dan pencapaian tersimpan sesuai tanggal
            </span>
          ) : null}
        </label>
      </section>
      <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
        <SectionTitle
          title="Status Feedback Staff"
          sub={
            !activeDuty?.available||scheduleWarning
              ? scheduleWarning||"Memuat Schedule staff…"
              : need.length
              ? `${need.length} staff perlu mengisi feedback`
              : "Tidak ada feedback yang tertunda"
          }
        />
        <div className="divide-y">
          {staffRows.map((row) => {
            const targetAvailable = row.targets.amount > 0,
              achieved =
                targetAvailable && ach(row.amount, row.targets.amount) >= 100,
              done = submitted.has(row.id),
              isOpen = selected === row.id;
            return (
              <div
                key={row.id}
                className={isOpen ? "bg-blue-50/70 dark:bg-blue-950/20" : ""}
              >
                <div className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <b>{row.name}</b>
                    <p className="mt-1 text-xs text-slate-400">
                      {pct(ach(row.amount, row.targets.amount))} achievement •{" "}
                      {money.format(row.amount)} /{" "}
                      {money.format(row.targets.amount)}
                    </p>
                  </div>
                  {achieved ? (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-600">
                      Achieve
                    </span>
                  ) : done ? (
                    <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-600">
                      Feedback Terisi
                    </span>
                  ) : targetAvailable ? (
                    <button
                      onClick={() => openFeedback(row.id)}
                      className="shrink-0 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white"
                    >
                      Isi Feedback
                    </button>
                  ) : (
                    <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-500">
                      Target Belum Ada
                    </span>
                  )}
                </div>
                {!achieved && !done && targetAvailable && isOpen && (
                  <div className="border-t px-4 py-4">
                    <div className="grid gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
                      <Filter
                        label="Kategori Kendala"
                        value={category}
                        onChange={setCategory}
                      >
                        <option value="external">Faktor External</option>
                        <option value="promo">Promo yang Berjalan</option>
                        <option value="bnpl">BNPL</option>
                        <option value="stock">Ketersediaan Stok</option>
                      </Filter>
                      <label>
                        <span className="mb-1.5 block text-xs font-bold uppercase tracking-[.12em] text-slate-400">
                          Reason Staff
                        </span>
                        <textarea
                          value={text}
                          onChange={(event) => setText(event.target.value)}
                          rows={4}
                          className="w-full rounded-xl border bg-white p-3 dark:bg-slate-900"
                          placeholder="Tuliskan kendala, kondisi pelanggan, dan tindak lanjut…"
                        />
                      </label>
                    </div>
                    {message && (
                      <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                        {message}
                      </p>
                    )}
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        onClick={closeFeedback}
                        className="rounded-xl border bg-white px-4 py-2.5 text-sm font-bold dark:bg-slate-900"
                      >
                        Batal
                      </button>
                      <button
                        disabled={saving || !text.trim()}
                        onClick={() => void save()}
                        className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        {saving ? "Menyimpan…" : "Simpan Feedback"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {!staffRows.length && (
            <p className="p-8 text-center text-sm text-slate-400">
              Tidak ada staff in-charge pada tanggal ini.
            </p>
          )}
        </div>
      </section>
      <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
        <SectionTitle
          title="Feedback Staff Tersimpan"
          sub={`${records.length} feedback pada tanggal terpilih`}
        />
        <div className="divide-y">
          {records.length ? (
            records.map((record) => (
              <article key={`${record.date}-${record.staffId}`} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b>{record.name}</b>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-200">
                    {categoryLabel[record.category] ?? record.category}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {record.professional}
                </p>
              </article>
            ))
          ) : (
            <p className="p-8 text-center text-sm text-slate-400">
              Belum ada feedback staff pada tanggal ini.
            </p>
          )}
        </div>
      </section>
      <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
        <SectionTitle
          title="Data Compile Reason Store"
          sub={
            summary
              ? "Fakta penjualan, kendala utama, dan action plan untuk management"
              : "Menunggu feedback staff"
          }
        />
        <div className="p-5">
          <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-900">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Target Store
              </p>
              <b className="mt-2 block">{money.format(total?.target ?? 0)}</b>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-900">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Achievement Store
              </p>
              <b className="mt-2 block">{money.format(total?.amount ?? 0)}</b>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-900">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Achievement
              </p>
              <b
                className={`mt-2 block ${storeAchievement >= 100 ? "text-emerald-600" : "text-rose-600"}`}
              >
                {pct(storeAchievement)} ·{" "}
                {storeAchievement >= 100 ? "Achieve" : "Belum Achieve"}
              </b>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-900">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Feedback Masuk
              </p>
              <b className="mt-2 block">
                {records.length} dari {belowTarget} staff
              </b>
            </div>
          </div>
          {summary ? (
            <p className="whitespace-pre-line rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-sm leading-7 text-slate-700 dark:border-blue-900 dark:bg-blue-950/20 dark:text-slate-200">
              {summary}
            </p>
          ) : (
            <p className="py-5 text-center text-sm text-slate-400">
              Belum ada data compile reason store pada tanggal ini.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function CxMember({
  data,
  period,
}: {
  data: M238Payload | null;
  period: string;
}) {
  const [date, setDate] = useState(today()),
    [rows, setRows] = useState<CxMemberRecord[]>([]),
    [duty,setDuty]=useState<DutyRoster|null>(null),
    [notice,setNotice]=useState(""),
    [staffId, setStaffId] = useState(""),
    [cx, setCx] = useState(0),
    [member, setMember] = useState(0),
    [saving, setSaving] = useState(false);
  const requestId=useRef(0);
  const load = useCallback(async () => {
    const seq=++requestId.current;setDuty(null);setRows([]);setStaffId("");
    try {
      const r=await fetch(`/api/cx-member?period=${date.slice(0,7)}&date=${date}`,{cache:"no-store"}),j=await r.json();
      if(seq!==requestId.current)return;
      if(!r.ok)throw Error(j.error||"Gagal membaca CX.");
      setRows(j.rows??[]);setDuty(j.dutyRoster||null);
      if(!j.dutyRoster?.available||j.dutyRoster?.warning)setNotice(j.dutyRoster?.warning||"Schedule belum tersedia.");
    }catch(e){if(seq===requestId.current)setNotice(e instanceof Error?e.message:"Gagal membaca Schedule.")}
  }, [date]);
  useEffect(() => {setNotice("");void load();}, [load]);
  const activeDuty=duty?.date===date?duty:null,pending=dutyPending(activeDuty,rows);
  const save = async () => {
    const p=pending.find(x=>x.id===staffId);
    if(!p)return;
    setSaving(true);setNotice("");
    try{
      const r=await fetch("/api/cx-member",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({date,staffId:p.id,name:p.name,cx,member})}),j=await r.json();
      if(!r.ok)throw Error(j.error||"Gagal menyimpan.");
      setCx(0);setMember(0);setStaffId("");await load();setNotice("CX / New Member berhasil disimpan.");
    }catch(e){setNotice(e instanceof Error?e.message:"Gagal menyimpan CX.")}
    finally{setSaving(false)}
  };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">NPS/CX & Member</h1>
        <p className="mt-1 text-sm text-slate-500">
          Input harian sesuai Schedule staff yang masuk dan histori per staff.
        </p>
      </div>
      <section className="grid gap-4 sm:grid-cols-2">
        <Card
          label="CX"
          value={num.format(rows.reduce((a, x) => a + x.cx, 0))}
          sub={date}
        />
        <Card
          label="New Member"
          value={num.format(rows.reduce((a, x) => a + x.member, 0))}
          sub={date}
          tone="green"
        />
      </section>
      <section className="grid gap-5 xl:grid-cols-[.9fr_1.3fr]">
        <div className="rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
          <div className="space-y-4">
            <input
              type="date"
              value={date}
              onChange={(e) => {setDuty(null);setStaffId("");setDate(e.target.value)}}
              className="h-11 w-full rounded-xl border px-3 dark:bg-slate-900"
            />
            <Filter label="Nama Staff" value={staffId} onChange={setStaffId}>
              <option value="">Pilih staff</option>
              {pending.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Filter>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={0}
                value={cx}
                onChange={(e) => setCx(Number(e.target.value))}
                className="h-11 rounded-xl border px-3 dark:bg-slate-900"
                placeholder="CX"
              />
              <input
                type="number"
                min={0}
                value={member}
                onChange={(e) => setMember(Number(e.target.value))}
                className="h-11 rounded-xl border px-3 dark:bg-slate-900"
                placeholder="Member"
              />
            </div>
            <button
              disabled={!activeDuty?.available||!staffId||saving}
              onClick={() => void save()}
              className="w-full rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50"
            >
              Simpan
            </button>
            {notice?<p role="status">{notice}</p>:activeDuty?.available?<p>{pending.length} staff terjadwal belum mengisi.</p>:<p>Memuat Schedule staff…</p>}
          </div>
        </div>
        <section className="rounded-2xl border bg-white shadow-sm dark:bg-slate-950">
          <SectionTitle title="List Harian" sub="CX dan New Member" />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead className="text-right">CX</TableHead>
                <TableHead className="text-right">Member</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={`${r.timestamp}-${i}`}>
                  <TableCell>
                    <b>{r.name}</b>
                  </TableCell>
                  <TableCell className="text-right">{r.cx}</TableCell>
                  <TableCell className="text-right">{r.member}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </section>
    </div>
  );
}
function DataUpload({
  upload,
  saveInvoice,
  fileRef,
  invoice,
  setInvoice,
  saving,
  uploadStatus,
  message,
}: {
  upload: () => Promise<void>;
  saveInvoice: () => Promise<void>;
  fileRef: React.RefObject<HTMLInputElement | null>;
  invoice: string;
  setInvoice: (v: string) => void;
  saving: boolean;
  uploadStatus: string;
  message: string;
}) {
  const [spwStore,setSpwStore]=useState("M238");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Data Upload</h1>
      </div>
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
          <FileSpreadsheet className="size-5 text-blue-600" />
          <h3 className="mt-2 font-extrabold">Upload SPW</h3>
          <SpwStoreSelect value={spwStore} onChange={setSpwStore} disabled={saving}/>
          <input
            ref={fileRef}
            data-store={spwStore}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="mt-5 block w-full rounded-xl border p-3 text-sm"
          />
          <button
            disabled={saving}
            onClick={() => void upload()}
            className="mt-3 w-full rounded-xl bg-blue-600 px-4 py-3 font-bold text-white"
          >
            {uploadStatus || "Upload SPW"}
          </button>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
          <WalletCards className="size-5 text-violet-600" />
          <h3 className="mt-2 font-extrabold">No Invoice Exchange</h3>
          <input
            value={invoice}
            onChange={(e) => setInvoice(e.target.value)}
            className="mt-5 h-12 w-full rounded-xl border px-3 dark:bg-slate-900"
            placeholder="Nomor invoice"
          />
          <button
            disabled={saving || !invoice.trim()}
            onClick={() => void saveInvoice()}
            className="mt-3 w-full rounded-xl bg-violet-600 px-4 py-3 font-bold text-white"
          >
            Simpan Invoice
          </button>
        </div>
      </section>
      {message && (
        <div className="rounded-xl bg-blue-50 p-4 text-sm font-semibold text-blue-700">
          {message}
        </div>
      )}
    </div>
  );
}

function SettingsPage({
  data,
  dark,
  toggleTheme,
  refresh,
  setRefresh,
  theme,
  setTheme,
  font,
  setFont,
}: {
  data: M238Payload | null;
  dark: boolean;
  toggleTheme: () => void;
  refresh: RefreshSetting;
  setRefresh: (v: RefreshSetting) => void;
  theme: ThemeStyle;
  setTheme: (v: ThemeStyle) => void;
  font: FontSize;
  setFont: (v: FontSize) => void;
}) {
  const [diagnosis, setDiagnosis] = useState<string[]>([]);
  const diagnose = () => {
    const d: string[] = [];
    if (data?.mode !== "live")
      d.push(
        "Koneksi data tidak LIVE. Periksa Google service account dan permission sheet.",
      );
    if (!data?.monthlyStaff?.length)
      d.push("Data staff kosong. Periksa Config dan Data Copas.");
    if (data?.latestDate && data.latestDate < today())
      d.push(
        `Data penjualan terakhir ${data.latestDate}; cek upload RAW SalesPerson untuk hari ini.`,
      );
    if (!d.length)
      d.push(
        "Semua pemeriksaan utama normal: koneksi LIVE, staff terbaca, dan data tersedia.",
      );
    setDiagnosis(d);
  };
  return (
    <div data-settings-native-root className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Atur refresh, font, tampilan, dan bantuan dashboard.
        </p>
      </div>
      <section className="grid gap-5 xl:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
          <h3 className="font-extrabold">Auto Refresh</h3>
          <div className="mt-4">
            <Filter
              label="Interval"
              value={refresh}
              onChange={(v) => setRefresh(v as RefreshSetting)}
            >
              <option value="auto">Auto</option>
              <option value="60000">1 menit</option>
              <option value="300000">5 menit</option>
              <option value="600000">10 menit</option>
            </Filter>
          </div>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
          <h3 className="font-extrabold">Ukuran Font</h3>
          <div className="mt-4">
            <Filter
              label="Font"
              value={font}
              onChange={(v) => setFont(v as FontSize)}
            >
              <option value="small">Kecil</option>
              <option value="normal">Normal</option>
              <option value="large">Besar</option>
            </Filter>
          </div>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
          <h3 className="font-extrabold">Light / Dark</h3>
          <p className="mt-1 text-sm text-slate-500">Pilihan tersimpan otomatis di perangkat ini.</p>
          <button
            onClick={toggleTheme}
            className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-3 font-bold text-white dark:bg-slate-100 dark:text-slate-900"
          >
            {dark ? "Mode Terang" : "Mode Gelap"}
          </button>
        </div>
      </section>
      <section className="rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
        <h3 className="font-extrabold">Tampilan Dashboard</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              ["classic", "Classic", "from-blue-500 to-blue-700"],
              ["natural", "Natural", "from-emerald-400 to-teal-600"],
              ["worklife", "Worklife", "from-slate-700 to-blue-900"],
              [
                "happiness",
                "Happiness",
                "from-orange-400 via-rose-500 to-violet-600",
              ],
            ] as const
          ).map(([k, l, g]) => (
            <button
              key={k}
              onClick={() => setTheme(k)}
              className={`rounded-2xl border p-4 text-left ${theme === k ? "ring-2 ring-blue-300" : ""}`}
            >
              <div className={`h-10 rounded-xl bg-gradient-to-r ${g}`} />
              <b className="mt-3 block">{l}</b>
            </button>
          ))}
        </div>
      </section>
      <section className="rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-950">
        <div className="flex items-start gap-3">
          <span className="rounded-2xl bg-violet-50 p-3 text-violet-600">
            <Bot className="size-6" />
          </span>
          <div className="flex-1">
            <h3 className="font-extrabold">Robot AI Help</h3>
            <p className="mt-1 text-sm text-slate-500">
              Asisten diagnostik untuk membantu menemukan masalah dashboard.
            </p>
            <button
              onClick={diagnose}
              className="mt-4 flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white"
            >
              <WandSparkles className="size-4" />
              Diagnose Dashboard
            </button>
            {diagnosis.length > 0 && (
              <div className="mt-4 space-y-2">
                {diagnosis.map((x, i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900"
                  >
                    {x}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      <DataCopasRepair />
    </div>
  );
}

