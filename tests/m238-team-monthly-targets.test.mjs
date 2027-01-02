import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";
function load(file,mods={}){
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports",code)(n=>mods[n],m,m.exports);return m.exports;
}
const plan=load("lib/daily-target-plan.ts"),lib=load("lib/m238-team-monthly-targets.ts",{"./daily-target-plan":plan});
const months=[["November 2026",123456,95000,18000,10456],["Desember 2026",130001,87000,31000,12001]];
test("all four monthly categories come from the chosen Config month and reconcile at 100% staff allocation",()=>{
 const roster=[["M238","111111","Staff A","ST",.33],["M238","222222","Staff B","Training","17%"],["M238","333333","Staff C","Cashier",50],["M238","444444","SPV","Store Supervisor",.8],["M996","555555","Other Store","Sales",.9],["M238","666666","Online","Online",.9]];
 const out=lib.monthlyTeamTargets("2026-12",months,roster);
 assert.equal(out.staff.length,3);assert.ok(out.staff.some(r=>r.position==="Training"));
 assert.deepEqual(out.store,{amount:130001,device:87000,accessories:31000,vas:12001});assert.deepEqual(out.allocated,out.store);
 assert.equal(out.staff.find(r=>r.id==="333333").targets.device,43500);
 assert.equal(lib.monthlyTeamTargets("2026-11",months,roster).store.device,95000);
});
test("partial shares are not inflated and unconfigured targets are distinct from zero",()=>{
 const roster=[["M238","000001","Staff","Staff",.2],["M238","000002","New staff","Staff",null],["M238","000003","Cashier","Cashier",0]];
 const out=lib.monthlyTeamTargets("2026-12",[["Desember 2026",70000,60000,10000,""]],roster);
 assert.equal(out.allocated.amount,14000);assert.equal(out.allocated.vas,null);assert.equal(out.staff[1].targets.device,null);assert.equal(out.staff[2].targets.device,0);
 assert.equal(lib.monthlyTeamTargets("2026-10",months,roster).store.amount,null);
});
test("a user cancelling WA share does not generate an error banner; genuine app failures still do",()=>{
 const {shareWasCancelled}=load("lib/m238-share-cancelled.ts");
 assert.equal(shareWasCancelled(new DOMException("aborted","AbortError")),true);
 assert.equal(shareWasCancelled(new Error("Abort due to cancellation of share.")),true);
 assert.equal(shareWasCancelled(new Error("Permission refused")),false);
});

test("DW/MT receive no target in any category even when Config contains positive obsolete weights",()=>{
 const roster=[["M238","111111","Eligible","SA",1],["M238","222222","Trainee","MT",.4],["M238","333333","Worker","Daily Worker",.2]];
 const out=lib.monthlyTeamTargets("2026-12",months,roster);
 assert.equal(out.shareTotal,1);assert.deepEqual(out.allocated,out.store);
 for(const p of out.staff.slice(1)){assert.equal(p.share,null);assert.equal(p.targetExempt,true);assert.deepEqual(p.targets,{amount:null,device:null,accessories:null,vas:null})}
});
