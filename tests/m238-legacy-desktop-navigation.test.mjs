import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const dashboard=read("components/dashboard-v3.tsx"),settings=read("components/m238-settings-enhancer.tsx"),entry=read("components/responsive-dashboard-entry.tsx"),shell=read("components/desktop-dashboard-shell.tsx");
const navConfig=dashboard.slice(dashboard.indexOf("navGroups = ["),dashboard.indexOf("sidebarGroupIconColor =")).replace("] as const,","],").replace(/,\s*$/,";");
function nav(legacyDesktop) {
 const icons=Object.fromEntries([...navConfig.matchAll(/icon: (\w+)/g)].map(x=>[x[1],x[1]]));
 return JSON.parse(JSON.stringify(runInNewContext("const "+navConfig+"; visibleNavGroups",{legacyDesktop,...icons})));
}
const labels=(groups,key)=>groups.find(g=>g.key===key).items.map(i=>i.label);
test("desktop restores original groups and original Dashboard and Administrasi menu positions",()=>{
 const g=nav(true);
 assert.deepEqual(g.map(x=>x.key),["dashboard","target-focus","administration","reporting","kasir","stock-tools","system"]);
 assert.deepEqual(labels(g,"dashboard"),["Overview","Daily Sales","Daily Summary","Staff Performance","Est. Incentive","SOH"]);
 assert.deepEqual(labels(g,"administration"),["Mading","BNPL & Trade-In","Promo Board","Price Ticket","Checklist Store - SPV","Checklist Store - Staff","Upload Data"]);
});
test("desktop retains new workflows and exactly one Exchange / Cancel, with no obsolete raw invoice form",()=>{
 const g=nav(true),items=g.flatMap(x=>x.items);
 assert.equal(items.filter(x=>/exchange/i.test(x.label)).length,1);
 for(const key of ["cashier-exchange","cashier-spw","cashier-cutoff","cashier-compile","cashier-labels","cashier-soh-upload","cashier-stock-request","transaction-queue","price-upload"])assert.ok(items.some(x=>x.key===key),key);
 assert.ok(!items.some(x=>x.key==="upload"||x.key==="cashier-invoices"));
 assert.match(settings,/DesktopStaffRosterSettings\s*\//);
 for(const view of ["cashier-accessory","cashier-vas","cashier-device","cashier-copas-repair"])assert.ok(settings.includes('view="'+view+'"'),view);
});
test("mobile new and classic retain their independently selected shells and classic menu",()=>{
 assert.match(entry,/if\(!mobile\)return .*DesktopDashboard key="desktop" legacyDesktop/);
 assert.match(entry,/if\(mobileView==="new"\)return .*MobileDashboard/);
 assert.match(entry,/return .*DesktopDashboard key="classic-mobile"\//);
 assert.match(shell,/<DashboardV3 legacyDesktop=\{legacyDesktop\}/);
 assert.match(shell,/<M238SettingsEnhancer legacyDesktop=\{legacyDesktop\}/);
 const g=nav(false);
 assert.deepEqual(g.map(x=>x.key),["dashboard","target-focus","kasir","stock-tools","administration","reporting","system"]);
 assert.deepEqual(labels(g,"dashboard"),["Overview","Staff Performance","Est. Incentive"]);
 assert.deepEqual(labels(g,"kasir"),[]);
 assert.deepEqual(labels(g,"stock-tools"),["SOH","Upload SOH","Stock Request MD","Clear SOH (Admin)"]);
 assert.match(dashboard,/group.key === "kasir" && !legacyDesktop \? <CashierSidebarMenu/);
 assert.match(settings,/legacyDesktop\?\["general","appearance","pricelist","vas-pricelist","device-pricelist","copas","operations","system"\]:\["general","appearance","operations","system"\]/);
});
