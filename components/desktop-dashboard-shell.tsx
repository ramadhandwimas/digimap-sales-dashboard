"use client";

import DashboardV3 from "@/components/dashboard-v3";
import DashboardEnhancements from "@/components/dashboard-enhancements";
import DashboardFetchGuard from "@/components/dashboard-fetch-guard";
import InlineDashboardViews from "@/components/inline-dashboard-views";
import StaffPerformanceRange from "@/components/staff-performance-range";
import CvrEnhancer from "@/components/cvr-enhancer";
import M238AppleUI from "@/components/m238-apple-ui";
import M238VasInlineFormat from "@/components/m238-vas-inline-format";
import DailySalesAlerts from "@/components/daily-sales-alerts";
import M238SettingsEnhancer from "@/components/m238-settings-enhancer";
import M238ThemePersistence from "@/components/m238-theme-persistence";
import M238StokanMenu from "@/components/m238-stokan-menu";
import ManualTargetFocus from "@/components/manual-target-focus";
import StaffPerformanceLiveEnhancer from "@/components/staff-performance-live-enhancer";
import M238DataManagementOverlay from "@/components/m238-data-management-overlay";
import TargetFocusPictureEnhancer from "@/components/target-focus-picture-enhancer";
import NativeViewHeadingDedup from "@/components/native-view-heading-dedup";
import YtdLobGrowthEnhancer from "@/components/ytd-lob-growth-enhancer";
import M238MotionSystem from "@/components/m238-motion-system";

export default function DesktopDashboardShell({legacyDesktop=false}:{legacyDesktop?:boolean}) {
  return (
    <DashboardFetchGuard>
      <DashboardV3 legacyDesktop={legacyDesktop} />
      <DashboardEnhancements />
      <InlineDashboardViews />
      <StaffPerformanceRange />
      <CvrEnhancer />
      <M238AppleUI />
      <M238VasInlineFormat />
      <DailySalesAlerts />
      <M238SettingsEnhancer legacyDesktop={legacyDesktop} />
      <M238ThemePersistence />
      <M238StokanMenu />
      <ManualTargetFocus />
      <StaffPerformanceLiveEnhancer />
      <M238DataManagementOverlay />
      <TargetFocusPictureEnhancer />
      <NativeViewHeadingDedup />
      <YtdLobGrowthEnhancer />
      <M238MotionSystem />
    </DashboardFetchGuard>
  );
}

