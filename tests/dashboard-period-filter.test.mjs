import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const compile=(path,req)=>{const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:m.exports,module:m,require:req,Date,Intl,Set,Map,Number,Math,Array,String});return m.exports};
const week=compile("../lib/m238-week-periods.ts",()=>{}),p=compile("../lib/m238-dashboard-period.ts",()=>week);
test("date ranges across 2026 and 2027",()=>{assert.equal(p.validDateRange("2026-12-31","2027-01-01"),true);assert.equal(p.validDateRange("2027-02-29","2027-03-01"),false);assert.equal(p.validDateRange("2027-02-01","2027-01-01"),false);assert.equal(p.periodMonths("2026-11-15","2027-02-02").join(","),"2026-11,2026-12,2027-01,2027-02")});
test("Apple fiscal quarter rollover",()=>{const weeks=p.fiscalYearsWeeks(2027);assert.equal(weeks.length,52);assert.equal(weeks[0].from,"2026-09-27");assert.equal(weeks.filter(w=>w.label.endsWith("Q2"))[0].from,"2026-12-27");assert.equal(p.fiscalYearFor("2026-12-31"),2027);assert.match(p.periodLabel("range","2026-12",{from:"2026-12-31",to:"2027-01-01"},""),/2026.*2027/)});
