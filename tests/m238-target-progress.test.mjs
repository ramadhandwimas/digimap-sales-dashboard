import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";
function load(file,mods={}){
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports",code)(n=>mods[n],m,m.exports);return m.exports;
}
const plan=load("lib/daily-target-plan.ts"),team=load("lib/m238-team-monthly-targets.ts",{"./daily-target-plan":plan}),sales=load("lib/m238-sales-sanitize.ts");
const t=load("lib/m238-target-progress.ts",{"./daily-target-plan":plan,"./m238-team-monthly-targets":team,"./m238-sales-sanitize":sales});
const period="2026-12",cfg=[];
for (const [i,name] of ["minggu","senin","selasa","rabu","kamis","jumat","sabtu"].entries()){const row=Array(26).fill(null);[row[22],row[23],row[24],row[25]]=[name,i===0?140:100,20,15];cfg.push(row)}
[cfg[0][16],cfg[0][17],cfg[0][18],cfg[0][19],cfg[0][20]]=["Desember 2026",113779,86231,15449,12099];
const roster=[["M238","A","Alpha","Staff",.225],["M238","B","Beta","Cashier",.66],["M238","C","Gamma","Staff",.115],["M238","Z","Not On Roster","SPV",1]];
const windows=t.monthWeeks(period).windows;
const mk=(w,booked=[],live=[],r=roster)=>t.buildTargetProgress(period,"weekly",w,"2026-12-08",cfg,r,booked,live);
const row=(date,id,scheme,amount,store="M238")=>({date,id,scheme,amount,store,article:"SKU",description:"Fixture",type:"",category:"",brand:"",core:"",vendor:"",name:"Fixture",invoice:"X"});
test("Apple Week Sundays and month boundaries cover each December day once",()=>{
 assert.deepEqual(windows[0],{start:"2026-11-29",from:"2026-12-01",to:"2026-12-05"});
 assert.deepEqual(windows[1],{start:"2026-12-06",from:"2026-12-06",to:"2026-12-12"});
 assert.deepEqual(windows.at(-1),{start:"2026-12-27",from:"2026-12-27",to:"2026-12-31"});
 assert.equal(t.targetWindow(period,"weekly","2026-11-22"),null);
 assert.equal(t.monthWeeks("2028-02").end,"2028-02-29");
});
test("weekly store and staff targets reconcile exactly to December; daily weighting and full week target are preserved",()=>{
 const month=t.buildTargetProgress(period,"monthly",t.targetWindow(period,"monthly"),"2026-12-08",cfg,roster,[],[]);
 const weeks=windows.map(w=>mk(w));
 for(const key of team.TEAM_TARGET_KEYS){
  assert.equal(month.store.target[key],cfg[0][17+team.TEAM_TARGET_KEYS.indexOf(key)]);
  for(const p of month.staff)assert.equal(weeks.reduce((n,w)=>n+w.staff.find(x=>x.name===p.name).target[key],0),p.target[key]);
  for(const w of weeks)assert.equal(w.staff.reduce((n,p)=>n+p.target[key],0),w.store.target[key]);
  assert.equal(weeks.reduce((n,w)=>n+w.store.target[key],0),month.store.target[key]);
 }
 assert.ok(weeks[1].store.target.amount>weeks[0].store.target.amount);
 assert.equal(weeks[1].asOf,null);
});
test("net sales, cutoff versus live and staff with no sales are kept separate from plan",()=>{
 const booked=[row("2026-12-06","A","DEVICES",200),row("2026-12-06","A","DEVICES",-30),row("2026-12-06","Z","ACCESSORIES",15),row("2026-12-06","A","VAS",500,"M996"),row("2026-12-05","A","VAS",1000)];
 const live=[row("2026-12-08","B","VAS",34,""),row("2026-12-08","A","DEVICES",190,"M996")];
 const out=mk(windows[1],booked,live);
 assert.deepEqual(out.store.actual,{amount:219,device:170,accessories:15,vas:34});assert.equal(out.live,true);assert.equal(out.asOf,"2026-12-08");
 assert.deepEqual(out.missingDates,["2026-12-07"]);
 assert.equal(out.staff.find(x=>x.name==="Gamma").actual.amount,0);
 assert.equal(out.staff.find(x=>x.name==="Beta").actual.vas,34);
 assert.equal(mk(windows[1],[...booked,row("2026-12-08","B","VAS",111)],live).store.actual.vas,111);
 assert.equal(t.targetProgressMetric({target:{amount:30},actual:{amount:40}},"amount").gap,0);
 assert.equal(t.targetProgressMetric(mk(windows[1]).store,"amount").gap,null);
});
test("missing and partial Config shares are never filled in or inflated",()=>{
 const out=mk(windows[1],[],[],[["M238","A","Alpha","Staff",.2],["M238","B","Beta","Staff",""]]);
 assert.equal(out.shareTotal,.2);assert.equal(out.staff[1].target.amount,null);assert.ok(out.staff[0].target.amount<out.store.target.amount);
 const blank=cfg.map(r=>r.map((x,i)=>i===20?null:x));
 const noVas=t.buildTargetProgress(period,"weekly",windows[1],"2026-12-08",blank,roster,[],[]);
 assert.equal(noVas.store.target.vas,null);
});

test("MT at 0% remains in actual sales but has no target, achievement or gap",()=>{
 const rows=[["M238","A","Alpha","Sales",.965],["M238","MT1","Fixture MT","MT",0]];
 const sale=row("2026-12-06","MT1","VAS",21);
 for(const w of [mk(windows[1],[sale],[],rows),t.buildTargetProgress(period,"monthly",t.targetWindow(period,"monthly"),"2026-12-08",cfg,rows,[sale],[])]){
  const mt=w.staff.find(s=>s.name==="Fixture MT");assert.equal(mt.targetExempt,true);assert.equal(w.shareTotal,.965);
  assert.deepEqual(mt.target,{amount:null,device:null,accessories:null,vas:null});assert.equal(mt.actual.vas,21);
  assert.equal(w.store.actual.vas,21);assert.deepEqual(t.targetProgressMetric(mt,"vas"),{target:null,actual:21,ach:null,gap:null});
 }
 assert.equal(team.monthlyTeamTargets(period,cfg.map(r=>r.slice(16,21)),[["M238","MT1","Fixture MT","MT","4%"]]).staff[0].share,.04);
});

test("period policy starts in December without changing legacy weights, store scope or a spanning week",()=>{
 const baseline=[["M238","A","Fixture A","Manager",.2],["M238","B","Fixture B","Sales",.6],["M238","C","Fixture MT","MT",.2],["M996","D","Other C","Sales",.2]];
 const policy=[["2026-12","Manager",.25],["2026-12","Sales",.75],["2026-12","MT",0],["2027-03","Sales",.8],["2026-12","Sales","80%"]];
 assert.equal(plan.effectiveM238TargetWeight("Sales",.6,policy,"2026-11"),.6);
 assert.deepEqual(plan.withDatedTargetRange(["Config"],"2026-11-30"),["Config"]);
 assert.equal(plan.withDatedTargetRange(["Config"],"2026-12-01").length,2);
 assert.deepEqual(plan.withM238DatedRoster(baseline,policy,"2026-12",true).map(r=>r[4]),[.25,.75,0,.2]);
 assert.deepEqual(baseline.map(r=>r[4]),[.2,.6,.2,.2]);
 assert.equal(plan.effectiveM238TargetWeight("SALES",.6,policy,"2027-03"),.8);
 const result=mk(windows[0],[],[],plan.withM238DatedRoster(baseline,policy,period,true));
 assert.equal(result.from,"2026-12-01");
 assert.equal(result.shareTotal,1);
 assert.equal(result.staff.find(r=>r.name==="Fixture MT").target.amount,null);
 assert.equal(result.staff.reduce((a,r)=>a+(r.target.device||0),0),result.store.target.device);
});
