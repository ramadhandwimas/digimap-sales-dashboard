import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { LABELS_PER_VARIANT, PO_INVOICE_LABEL_URL, TOM_JERRY_VARIANTS, tomJerryProductDownload } from "../lib/tom-jerry-labels.ts";

test("label No.110 covers both models, all sizes and four colors", () => {
  assert.equal(TOM_JERRY_VARIANTS.length,32);
  assert.equal(new Set(TOM_JERRY_VARIANTS.map(v=>v.id)).size,32);
  assert.equal(LABELS_PER_VARIANT,81);
  const url = new URL(tomJerryProductDownload("iPhone 18 Pro Max|2TB|GLACIER","2026-12"));
  assert.equal(url.pathname,"/api/product-labels");
  assert.deepEqual(Object.fromEntries(url.searchParams),{model:"iPhone 18 Pro Max",storage:"2TB",color:"GLACIER",period:"12/2026"});
  assert.deepEqual(Object.fromEntries(new URL(tomJerryProductDownload("all","2026-10")).searchParams),{all:"1",period:"10/2026"});
  assert.equal(tomJerryProductDownload("all","2027-01"),null);
  assert.equal(tomJerryProductDownload("all","2026-13"),null);
  assert.equal(tomJerryProductDownload("missing","2026-10"),null);
});

test("label invoice uses only the source PO store and campaign", () => {
  const url = new URL(PO_INVOICE_LABEL_URL);
  assert.equal(url.pathname,"/api/labels");
  assert.deepEqual(Object.fromEntries(url.searchParams),{store:"M238",year:"2026"});
});

test("Kasir links to the label workspace on mobile and desktop", () => {
  const mobile = readFileSync(new URL("../components/mobile-dashboard-more.tsx",import.meta.url),"utf8");
  const desktop = readFileSync(new URL("../components/dashboard-v3.tsx",import.meta.url),"utf8");
  assert.ok(mobile.includes('["tom-jerry","Tom & Jerry","Cetak label No.110",FileSpreadsheet]'));
  assert.match(mobile,/screen==="tom-jerry".*pageHeader\("kasir"\).*<TomJerryLabels\/>/);
  assert.match(desktop,/<CashierSidebarMenu/);
  assert.match(readFileSync(new URL("../components/cashier-sidebar-menu.tsx",import.meta.url),"utf8"),/key: "cashier-labels", label: "Tom & Jerry", icon: Tag, href: "\/tom-jerry"/);
  assert.doesNotMatch(desktop.slice(desktop.indexOf('function SettingsPage')),/<a href="\/tom-jerry"/);
});
