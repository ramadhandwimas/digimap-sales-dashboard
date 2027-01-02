import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import ts from 'typescript';
function load(path,require=()=>{}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(require,m,m.exports);return m.exports}
const plan=load('../lib/daily-target-plan.ts'),schedule=load('../lib/weekly-schedule-reader.ts'),sanitize=load('../lib/m238-sales-sanitize.ts'),targets=load('../lib/staff-report-targets.ts',id=>id==='./daily-target-plan'?plan:id==='./weekly-schedule-reader'?schedule:sanitize);
function config(month='November 2026'){const c=Array.from({length:55},()=>[]);[month,26014485391,20807078332,2280914441,2926492618].forEach((v,i)=>c[1][16+i]=v);['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'].forEach((name,i)=>{c[i+2][22]=name;c[i+2][23]=i<4?550000000:i===4?750000000:850000000;c[i+2][24]=i<4?60000000:i===4?75000000:85000000;c[i+2][25]=i<4?35000000:i===4?45000000:55000000});return c}
test('November plan reconciles exactly to all monthly category targets and preserves heavier weekends',()=>{const p=plan.monthlyDailyTargets(config(),'2026-11');assert.equal(p.days.length,30);for(const key of ['amount','device','accessories','vas'])assert.equal(p.days.reduce((a,d)=>a+d[key],0),p.monthly[key]);const mon=p.days[1],fri=p.days[5],sun=p.days[0];assert.ok(sun.amount>fri.amount&&fri.amount>mon.amount);assert.ok(Math.abs(mon.amount/550-fri.amount/750)<.01);assert.equal(p.days.reduce((a,d)=>a+d.amount,0),26014485391)});
test('allocation handles February calendar and rounding without monthly drift',()=>{const p=plan.monthlyDailyTargets(config('Februari 2026'),'2026-02');assert.equal(p.days.length,28);assert.equal(p.days.reduce((a,d)=>a+d.amount,0),26014485391);assert.deepEqual(plan.allocateRupiah(10,[1,1,1]),[4,3,3]);assert.equal(plan.allocateRupiah(10,[0,0]).reduce((a,b)=>a+b,0),10)});
test('week across October and November resolves the Sunday schedule and excludes OFF/training from allocation',()=>{
 const weekly=[['Oktober','','',26,27,28,29,30,31,1],['NIK','Name','Rank'],['11111111','One','Sales Assistant','D047','D047','D047','D047','D047','D047','D103'],['22222222','Two','Sales Assistant','D047','D047','D047','D047','D047','D047','OFF'],['33333333','Three','Sales Assistant','D047','D047','D047','D047','D047','D047','TRAINING'],['FULL']];
 const c=config();for(const [i,id,name] of [[27,'11111111','One'],[28,'22222222','Two'],[29,'33333333','Three']]){c[i][7]='M238';c[i][8]=id;c[i][9]=name;c[i][10]='Sales Assistant';c[i][11]=.1}
 assert.equal(schedule.readWeeklySchedule(weekly,'2026-11-01').length,3);const out=targets.allocatedReportTargets(c,weekly,[],['2026-11-01']);assert.equal(out.days[0].staff.length,1);assert.equal(out.days[0].staff[0].targets.amount,plan.dailyTargetFromConfig(c,'2026-11-01').amount);assert.deepEqual(out.warnings,[]);
});
test('missing schedules remain explicit warnings instead of fabricated staff targets',()=>{const out=targets.allocatedReportTargets(config(),[],[],['2026-11-01']);assert.equal(out.days[0].staff.length,0);assert.equal(out.warnings.length,1)});

test('DW and MT are role-exempt even if a dated policy or Config assigns them a positive target',()=>{
 for(const role of ['DW','Daily Worker','daily-worker','MT','Management Trainee','management_trainee']){
  assert.equal(plan.staffTargetExempt(role),true);
  assert.equal(plan.effectiveM238TargetWeight(role,.5,[['2027-01',role,.5]],'2027-01'),0);
 }
 for(const role of ['SA','Sales Assistant','ST','Store Trainer','Cashier','Training'])assert.equal(plan.staffTargetExempt(role),false);
 const rows=[['M238','11111111','One','SA',1],['M238','22222222','Two','MT',.5],['M238','33333333','Three','DW',.5],['M996','44444444','Other','DW',.5]];
 assert.deepEqual(plan.withM238DatedRoster(rows,[],'2027-01',true).map(r=>r[4]),[1,0,0,.5]);
 assert.deepEqual(rows.map(r=>r[4]),[1,.5,.5,.5]);
 const c=config('Januari 2027');rows.slice(0,3).forEach((r,i)=>{c[i+27]=Array(7).fill(null).concat(r)});
 const weekly=[['Januari','','',4,5,6,7,8,9,10],['NIK','Name','Rank'],...rows.slice(0,3).map(r=>[r[1],r[2],r[3],...Array(7).fill('D047')])];
 const day=targets.allocatedReportTargets(c,weekly,[],['2027-01-04']).days[0];
 assert.equal(day.staff.length,1);
 const {date:_,...expected}=plan.dailyTargetFromConfig(c,'2027-01-04');assert.deepEqual(day.staff[0].targets,expected);
});
