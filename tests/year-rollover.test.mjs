import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
function load(file,mocks={}){const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>{if(!(id in mocks))throw Error(id);return mocks[id]},mod,mod.exports);return mod.exports}
const weeks=load('lib/m238-week-periods.ts'),overview=load('lib/m238-overview-period.ts'),roll=load('lib/m238-year-rollover.ts',{'./m238-week-periods':weeks,'./m238-overview-period':overview});
const row=(date,label='',store='M238')=>[date,'100001','Example','I','A','iPhone','iPhone',1,100,'IPHONE','APPLE','','DEVICES','',label,store];
const data=[row('2025-12-28'),row('2026-01-01','Week 01 Q2'),row('2026-12-26'),row('2026-12-27','Week 01 Q2'),row('2026-12-31'),row('2027-01-01'),row('2027-01-02'),row('2027-01-03')];
const select=(params)=>roll.selectFocusPeriod(data,new URLSearchParams(params),String,'2027-01-02');
test('week crossing both calendar years includes blank week labels and excludes other weeks',()=>{const a=select({mode:'week',week:'2026-12-27'});assert.equal(a.from,'2026-12-27');assert.equal(a.to,'2027-01-02');assert.equal(a.selected.length,4);assert.equal(a.week,'2026-12-27');assert.ok(a.availableWeeks.includes('2025-12-28'));});
test('current fiscal week wins over latest data with future date',()=>assert.equal(select({mode:'week'}).week,'2026-12-27'));
test('month selection does not silently jump to last month when no sales',()=>{const a=select({mode:'month',month:'2027-02'});assert.equal(a.month,'2027-02');assert.equal(a.to,'2027-02-28');assert.equal(a.selected.length,0);});
test('leap year month and archive/live cross-year range',()=>{assert.equal(select({mode:'month',month:'2028-02'}).to,'2028-02-29');assert.equal(select({mode:'range',from:'2025-12-28',to:'2026-01-03'}).selected.length,2);assert.ok(roll.focusNeedsArchive(new URLSearchParams({week:'2025-12-28'})));});
test('future years are generated dynamically, historical months preserved',()=>{const m=roll.rolloverMonths(2025,'2028-01-01');assert.ok(m.includes('2025-01')&&m.includes('2027-01')&&m.includes('2029-12'));assert.ok(roll.validLiveMonth('2027-01'));assert.ok(!roll.validLiveMonth('2027-13'));});
test('same-week label cannot overwrite targets of another year',()=>{assert.equal(roll.normalizeTargetPeriod('weekly','Week 11 Q4'),'');assert.equal(roll.normalizeTargetPeriod('weekly','2026-12-27'),'2026-12-27');assert.ok(!roll.targetPeriodMatches('weekly','2027-09-12','Week 12 Q4','2026-09-14T00:00:00Z'));assert.ok(roll.targetPeriodMatches('weekly','2026-09-13','Week 12 Q4','2026-09-14T00:00:00Z'));assert.ok(!roll.targetPeriodMatches('weekly','2026-09-13','Week 12 Q4','2027-09-14T00:00:00Z'));});
test('desktop and mobile range targets resolve to identical key',()=>{assert.equal(roll.normalizeTargetPeriod('range','2026-12-31:2027-01-02'),'2026-12-31|2027-01-02');assert.ok(roll.targetPeriodMatches('range','2026-12-31|2027-01-02','2026-12-31:2027-01-02',''));assert.equal(roll.normalizeTargetPeriod('range','2027-02-30|2027-03-01'),'');});
test('explicit week identities beat duplicate labels and compare exact prior seven days',()=>{const recorded=weeks.buildWeekPeriods(data.map(r=>r[0]),data.map(r=>r[14]),data.map(r=>r[15]));const {a,b}=weeks.resolveReportWeeks(recorded,new URLSearchParams({fromStart:'2026-12-20',toStart:'2026-12-27',to:'Week 01 Q2',toYear:'2025'}),'2027-01-02');assert.equal(b.from,'2026-12-27');assert.equal(b.to,'2027-01-02');assert.equal(a.from,'2026-12-20');assert.equal(roll.previousWeekStart(b.from),a.from);});
test('YTD compare retains all historical months; upcoming 2027 months not marked started',()=>{assert.equal(overview.overviewCompareThroughMonth('2027-01-02',2026),12);assert.equal(overview.overviewCompareThroughMonth('2027-01-02',2027),1);assert.equal(overview.overviewCompareThroughMonth('2027-01-02',2028),0);});
const response={NextResponse:{json:(data,opt)=>({data,status:opt?.status??200})}};
const req=(params)=>({nextUrl:{searchParams:new URLSearchParams(params)}});
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL='test';process.env.GOOGLE_PRIVATE_KEY='test';
test('manual target API reads both historical aliases and writes only canonical week keys',async()=>{
 const appended=[];const cfg=[['M238','100001','Example','SA',1]];
 const rows=[['weekly','Week 12 Q4','vas-focus-value::Qoala',700,'2026-09-14T00:00:00Z'],['weekly','2026-09-13','vas-focus-value::Qoala',900,'2027-01-01T00:00:00Z']];
 const route=load('app/api/manual-target/route.ts',{'next/server':response,'@/lib/m238-year-rollover':roll,'@/lib/daily-target-plan':load('lib/daily-target-plan.ts'),'@/lib/google-sheets':{ensureSheet:async()=>{},getSheetRanges:async(_id,ranges)=>[ranges[0].startsWith('Config')?cfg:rows],appendSheetValues:async(_id,_range,values)=>appended.push(...values)}});
 const old=await route.GET(req({scope:'weekly',period:'2026-09-13',group:'vas-focus-value'}));assert.equal(old.data.targets.Qoala.target,900);
 const next=await route.GET(req({scope:'weekly',period:'2027-09-12',group:'vas-focus-value'}));assert.deepEqual(next.data.targets,{});
 const bad=await route.POST({json:async()=>({scope:'weekly',period:'Week 12 Q4',group:'vas-focus-value',targets:{Qoala:100}})});assert.equal(bad.status,400);assert.equal(appended.length,0);
 const good=await route.POST({json:async()=>({scope:'weekly',period:'2026-12-27',group:'vas-focus-value',targets:{Qoala:100}})});assert.equal(good.status,200);assert.equal(appended[0][1],'2026-12-27');
});
test('weekly reason snapshot never edits legacy label rows and can recover exact historical period',async()=>{
 const old={data:{periodA:{start:'2026-09-06'},periodB:{start:'2026-09-13'}}},rows=[['Week 12 Q4','Week 11 Q4',JSON.stringify(old),'2026-09-14']];
 const appended=[],cleared=[];const route=load('app/api/weekly-reason-snapshot/route.ts',{'next/server':response,'@/lib/m238-year-rollover':roll,'@/lib/google-sheets':{ensureSheet:async()=>{},getSheetRanges:async()=>[rows],appendSheetValues:async(_id,_range,v)=>appended.push(...v),clearAndWrite:async(...v)=>cleared.push(v)}});
 assert.equal((await route.GET(req({week:'2026-09-13'}))).data.found,true);
 assert.equal((await route.GET(req({week:'2027-09-12'}))).data.found,false);
 const next={data:{periodA:{start:'2026-12-20'},periodB:{start:'2026-12-27'}}};assert.equal((await route.POST({json:async()=>({week:'Week 01 Q2',snapshot:next})})).status,200);assert.equal(appended[0][0],'2026-12-27');assert.equal(cleared.length,0);
});
test('LOB, VAS, and 3PP endpoints use actual cross-year transaction dates and preserve other-store isolation',async()=>{
 const rowWith=(d,scheme,brand,desc,article,store='M238')=>{const r=row(d,'',store);r[12]=scheme;r[10]=brand;r[5]=desc;r[6]=desc;r[4]=article;r[7]=1;r[8]=100;return r};
 const rows=[rowWith('2026-12-31','DEVICES','APPLE','iPhone 15','IP'),rowWith('2027-01-01','DEVICES','APPLE','iPhone 15','IP'),rowWith('2027-01-01','VAS','QOALA','Qoala','KLA1'),rowWith('2027-01-02','ACCESSORIES','TORRAS','Torras Case','TORRAS1'),rowWith('2027-01-02','VAS','QOALA','Qoala','KLA1','M996'),rowWith('2027-01-03','VAS','QOALA','Qoala','KLA1')];
 const cfg=Array.from({length:55},()=>[]);cfg[27]=['','','','','','','','M238','100001','Example','SA',1];
 const ranges=async(_id,rr)=>rr.map(x=>x.startsWith('Config')?cfg:x.includes('Archive')?[]:rows);
 const common={'next/server':response,'@/lib/m238-year-rollover':roll,'@/lib/m238-week-periods':weeks,'@/lib/google-sheets':{getSheetRanges:ranges,getSheetRangesFresh:ranges}};
 const m=load('lib/m238-focus-products.ts'),third=load('lib/m238-third-party.ts');
 const lob=load('app/api/lob-target-focus/route.ts',{...common,'@/lib/m238-focus-products':m});
 const vas=load('app/api/target-focus/route.ts',common);
 const pp=load('app/api/product-focus-3pp/route.ts',{...common,'@/lib/m238-third-party':third});
 const q=req({mode:'week',week:'2026-12-27'});
 const l=await lob.GET(q),v=await vas.GET(q),p=await pp.GET(q);
 assert.equal(l.status,200,JSON.stringify(l.data));assert.equal(v.status,200,JSON.stringify(v.data));assert.equal(p.status,200,JSON.stringify(p.data));
 assert.equal(l.data.lob.products.find(x=>x.name==='iPhone 15').qty,2);
 assert.equal(v.data.vas.providers.find(x=>x.name==='Qoala').qty,1);
 assert.equal(p.data.thirdParty.total.qty,1);
 const jan=await vas.GET(req({mode:'month',month:'2027-01'}));assert.equal(jan.data.vas.providers.find(x=>x.name==='Qoala').qty,2);assert.equal(jan.data.month,'2027-01');
});
test('manual target staff list excludes DW and MT even with positive Config shares',async()=>{
 const cfg=[['M238','100001','Eligible','SA',1],['M238','100002','Trainee','MT',.2],['M238','100003','Worker','Daily Worker',.4]];
 const route=load('app/api/manual-target/route.ts',{'next/server':response,'@/lib/m238-year-rollover':roll,'@/lib/daily-target-plan':load('lib/daily-target-plan.ts'),'@/lib/google-sheets':{ensureSheet:async()=>{},getSheetRanges:async(_id,ranges)=>[ranges[0].startsWith('Config')?cfg:[]]}});
 for(const group of ['lob-focus','vas-focus-value','product-focus-value']){const out=await route.GET(req({scope:'monthly',period:'2027-01',group}));assert.equal(out.status,200);assert.deepEqual(out.data.staff.map(p=>p.id),['100001']);assert.equal(out.data.staff[0].share,1);}
});
