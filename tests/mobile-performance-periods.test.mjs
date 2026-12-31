import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const mobile=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
const picker=fs.readFileSync(new URL("../components/dashboard-period-picker.tsx",import.meta.url),"utf8");
const overview=fs.readFileSync(new URL("../app/api/overview/route.ts",import.meta.url),"utf8");
const staff=fs.readFileSync(new URL("../app/api/staff-performance-month/route.ts",import.meta.url),"utf8");
const mobileCss=fs.readFileSync(new URL("../app/mobile-dashboard.css",import.meta.url),"utf8");
const dailySummary=fs.readFileSync(new URL("../app/api/daily-summary-fast/route.ts",import.meta.url),"utf8");
const fixedDailySummary=fs.readFileSync(new URL("../app/api/daily-summary-fast-fixed/route.ts",import.meta.url),"utf8");

test("mobile period picker exposes current and archived years dynamically",()=>{
 assert.match(picker,/overviewPeriodYears\(today\)/);
 assert.match(picker,/Array\.from\(\{length:12\}/);
 assert.match(overview,/validOverviewPeriod\(period\)/);
 assert.match(overview,/Data Copas Archive 2025/);
 assert.match(staff,/Data Copas Archive 2025/);
 assert.match(mobileCss,/\.m238m-period-year\{padding:/);
 assert.doesNotMatch(mobileCss,/\.m238m-period-year\{position:sticky/);
});

test("mobile initial and daily loading use lightweight paths",()=>{
 assert.match(mobile,/const result=await overviewPromise;\s*if\(force\)await trafficPromise;\s*return result/);
 assert.doesNotMatch(mobile,/Promise\.all\(\[overviewPromise,trafficPromise/);
 assert.match(mobile,/\/api\/daily-fast\?date=/);
 assert.doesNotMatch(mobile,/legacyUrl=`\/api\/data\?period=/);
 assert.match(mobile,/\/api\/week-periods/);
 assert.match(picker,/onApply\("month",draftMonth,null\)/);
 assert.match(dailySummary,/if\(needsLive\)sourceRanges\.push/);
 assert.match(dailySummary,/if\(years\.has\("2025"\)\)sourceRanges\.push/);
 assert.match(dailySummary,/if\(!years\.has\("2025"\)&&req\.nextUrl\.searchParams\.get\("focus"\)!=="0"\)try/);
 assert.match(fixedDailySummary,/const includesArchive2025=requestedFrom<"2026-01-01"/);
 assert.match(fixedDailySummary,/!includesArchive2025&&email&&key/);
 assert.match(fixedDailySummary,/includesArchive2025\?"ARCHIVE":"BASE"/);
 assert.match(mobile,/archiveRev=20251024d/);
 assert.match(mobile,/const trafficPromise=swrJson<Traffic>\(trafficUrl,300000/);
});

test("mobile overview uses clean cut-off sales and refresh bypasses the overview cache",()=>{
 assert.match(overview,/getCachedSalesSource/);
 assert.match(overview,/source\.dataCopas\.filter\(row=>overviewLiveDate\(row\.date\)\)/);
 assert.doesNotMatch(overview,/source\.rawSales/);
 assert.match(overview,/hit=force\?undefined:cachedOverview\(cacheKey\)/);
 assert.doesNotMatch(overview,/\["'Data Copas'!A2:S50000","'Data Copas Archive 2025'/);
});
