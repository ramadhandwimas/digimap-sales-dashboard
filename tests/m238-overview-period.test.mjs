import test from "node:test";
import assert from "node:assert/strict";
import {validOverviewPeriod,overviewPeriodYears,overviewNeedsArchive,overviewLiveDate,overviewCompareThroughMonth} from "../lib/m238-overview-period.ts";
test("January 2027 and following years are valid and picker keeps historical years",()=>{
 assert.deepEqual(overviewPeriodYears("2026-12-31"),[2027,2026,2025]);
 assert.deepEqual(overviewPeriodYears("2027-01-01"),[2028,2027,2026,2025]);
 assert.deepEqual(overviewPeriodYears("2028-01-01"),[2029,2028,2027,2026,2025]);
 for(const period of ["2025-01","2026-12","2027-01","2028-12"])assert.equal(validOverviewPeriod(period),true);
 for(const period of ["2024-12","2027-00","2027-13","2027-1","bad"])assert.equal(validOverviewPeriod(period),false);
});
test("post-2025 live rows survive December/January rollover with no extra archive query for lite",()=>{
 assert.equal(overviewLiveDate("2025-12-31"),false);assert.equal(overviewLiveDate("2026-12-31"),true);assert.equal(overviewLiveDate("2027-01-01"),true);
 assert.equal(overviewNeedsArchive(true,"2027-01"),false);
 assert.equal(overviewNeedsArchive(true,"2026-01","2025-12-28"),true);
 assert.equal(overviewNeedsArchive(true,"2027-01","2026-12-27"),false);
 assert.equal(overviewNeedsArchive(false,"2027-01"),true);
});
test("fixed 2025 vs 2026 comparison stays complete after 2027 rollover",()=>{
 assert.equal(overviewCompareThroughMonth("2026-07-01"),7);assert.equal(overviewCompareThroughMonth("2027-01-01"),12);
});
