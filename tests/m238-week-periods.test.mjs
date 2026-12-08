import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
function load(path,mocks={}){
 const mod={exports:{}};
 const js=ts.transpileModule(fs.readFileSync(new URL("../"+path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports",js)(name=>mocks[name],mod,mod.exports);
 return mod.exports;
}
const helper=load("lib/m238-week-periods.ts");
test("picker reads real Apple labels, ignores M996, and handles a December/January overlap",()=>{
 const weeks=helper.buildWeekPeriods(["2026-12-07","2026-12-06","2026-12-15","2026-12-29","2027-01-01","2025-12-08"],["Week 11 Q1","week 11 q1","Week 12 Q1","Week 1 Q2","Week 1 Q2","Week 11 Q1"],["M238","M238","M996","M238","M238"," M238 "]);
 assert.deepEqual(weeks,[
   {id:"2025:Week 11 Q1",label:"Week 11 Q1",year:"2025",from:"2025-12-07",to:"2025-12-13"},
   {id:"2026:Week 11 Q1",label:"Week 11 Q1",year:"2026",from:"2026-12-06",to:"2026-12-12"},
   {id:"2026:Week 1 Q2",label:"Week 1 Q2",year:"2026",from:"2026-12-27",to:"2027-01-02"},
 ]);
});
test("route reads only three columns and does not convert a Sheets error into an empty calendar",async()=>{
 process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="qa@example.invalid";process.env.GOOGLE_PRIVATE_KEY="fixture";
 const route=load("app/api/week-periods/route.ts",{
  "next/server":{NextResponse:{json:(body,init)=>({body,...init})}},
  "@/lib/m238-week-periods":helper,
  "@/lib/google-sheets":{async getSheetColumns(_id,ranges){assert.deepEqual(ranges,["'Data Copas'!A2:A50000","'Data Copas'!O2:P50000"]);throw new Error("fixture offline")}},
 });
 assert.equal((await route.GET()).status,503);
});
test("opening and applying the mobile period selector does not depend on a full weekly comparison",()=>{
 const component=fs.readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 const picker=component.slice(component.indexOf("const openPeriodSheet"),component.indexOf("const shareText"));
 assert.doesNotMatch(picker,/loadWeekly|fetch|\/api\//);
 assert.match(picker,/setActiveRange\(\{from:w\.from,to:w\.to\}\)/);
 assert.match(component,/Daftar Week gagal dimuat. Coba lagi/);
});
