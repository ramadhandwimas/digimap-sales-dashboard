import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=fs.readFileSync(new URL('../components/mobile-dashboard-app.tsx',import.meta.url),'utf8');
const start=source.indexOf('  const applyScope='),end=source.indexOf('  const shareText=',start);
const from=source.indexOf('  const scopeDate='),to=source.indexOf('  const reportWeekStart=',from);
assert.ok(start>=0&&end>start&&from>=0&&to>from);
const navigate=source.match(/<MobileThemeNavigation[^\n]+onNavigate=\{(key=>.*)\}\/>/)?.[1];
assert.ok(navigate);
const js=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const scope=js(source.slice(from,to))+'\nreturn {period,periodMode,activeRange,selectedWeek};';
const script=js(source.slice(start,end))+'\nreturn {navigate:'+navigate+',openDailySales,changeSalesMode,applyScope};';
function fixture(initial={},day='2027-01-02'){
 const state={tab:'home',storedPeriod:'2027-01',storedPeriodMode:'month',storedRange:null,storedWeek:'',salesMode:'summary',homeMode:'ytd',teamView:'target',reportMode:'cx',...initial};
 const refs=['summaryRequest','weeklyRequest','feedbackReq','cxReq'];
 const setters={PeriodMode:'storedPeriodMode',Period:'storedPeriod',ActiveRange:'storedRange',SelectedWeek:'storedWeek',Summary:'summary',Daily:'daily',WeeklySummary:'weeklySummary',Feedback:'feedback',Cx:'cx',HomeMode:'homeMode',TeamView:'teamView',ReportMode:'reportMode',SalesMode:'salesMode',Sheet:'sheet',Tab:'tab',ReturnCashier:'returnCashier',ReturnSettings:'returnSettings'};
 const env=()=>({...state,today:()=>day,useMemo:fn=>fn(),...Object.fromEntries(refs.map(key=>[key,{current:0}])),...Object.fromEntries(Object.entries(setters).map(([key,field])=>['set'+key,value=>{state[field]=value}]))});
 const run=(code)=>{const e=env();if(code===script)e.automaticDaily=state.tab==='sales'&&state.salesMode==='daily';return new Function(...Object.keys(e),code)(...Object.values(e))};
 return {state,scope:()=>run(scope),navigate:key=>run(script).navigate(key),changeSalesMode:mode=>run(script).changeSalesMode(mode),applyScope:(...args)=>run(script).applyScope(...args)};
}
const daily={period:'2027-01',periodMode:'daily',activeRange:{from:'2027-01-02',to:'2027-01-02'},selectedWeek:''};
const month={period:'2027-01',periodMode:'month',activeRange:null,selectedWeek:''};
test('bottom Sales opens today, without replacing monthly store target scope',()=>{
 const f=fixture();f.navigate('sales');assert.deepEqual(f.scope(),daily);assert.equal(f.state.storedPeriodMode,'month');assert.equal(f.state.homeMode,'ytd');assert.equal(f.state.teamView,'target');assert.equal(f.state.reportMode,'cx');
});
test('return to each other menu restores the original monthly filter and view',()=>{
 const f=fixture();for(const tab of ['home','team','report','more','admin']){f.navigate('sales');assert.deepEqual(f.scope(),daily);f.navigate(tab);assert.deepEqual(f.scope(),month);}
 assert.equal(f.state.homeMode,'ytd');assert.equal(f.state.teamView,'target');assert.equal(f.state.reportMode,'cx');
});
test('Summary and Focus Product use the original monthly filter, Daily remains today',()=>{
 const f=fixture();f.navigate('sales');for(const mode of ['summary','lob','champion']){f.changeSalesMode(mode);assert.equal(f.state.salesMode,mode);assert.deepEqual(f.scope(),month);}
 f.changeSalesMode('daily');assert.deepEqual(f.scope(),daily);
});
test('weekly, historical month and custom range survive automatic Sales navigation',()=>{
 for(const filter of [
  {storedPeriod:'2026-12',storedPeriodMode:'week',storedWeek:'W1 Q1',storedRange:{from:'2026-12-28',to:'2027-01-03'}},
  {storedPeriod:'2026-12',storedPeriodMode:'month',storedWeek:'',storedRange:null},
  {storedPeriod:'2026-12',storedPeriodMode:'range',storedWeek:'',storedRange:{from:'2026-12-20',to:'2026-12-25'}}
 ]){const f=fixture(filter);const original=f.scope();f.navigate('sales');assert.deepEqual(f.scope(),daily);f.changeSalesMode('summary');assert.deepEqual(f.scope(),original);f.navigate('sales');f.navigate('team');assert.deepEqual(f.scope(),original);}
});
test('explicit date picker selection still controls saved period and can exit automatic Daily',()=>{
 const f=fixture();f.navigate('sales');f.applyScope('month','2027-01',null);assert.equal(f.state.salesMode,'summary');assert.deepEqual(f.scope(),month);
 f.navigate('sales');const dates={from:'2026-12-21',to:'2026-12-27'};f.applyScope('week','2026-12',dates,'W13');assert.equal(f.state.salesMode,'summary');assert.equal(f.scope().periodMode,'week');f.navigate('team');assert.deepEqual(f.scope().activeRange,dates);f.navigate('sales');f.changeSalesMode('lob');f.applyScope('week','2026-12',dates,'W13');assert.equal(f.state.salesMode,'lob');
});
test('daily follows Jakarta date at next month without replacing selected old month',()=>{
 const f=fixture({storedPeriod:'2027-01'},'2027-02-01');f.navigate('sales');assert.equal(f.scope().period,'2027-02');assert.equal(f.scope().activeRange.from,'2027-02-01');f.navigate('home');assert.deepEqual(f.scope(),month);
});
test('Team target shares remain available under any filter; monthly target fetch still gated to monthly view',()=>{
 assert.match(source,/\{tab==="team"\?<div className="m238m-action-list">\s*<button onClick=\{\(\)=>setSheet\("staff-target-share"\)\}>/);
 assert.match(source,/setSheet\("staff-comparison-share"\)/);assert.doesNotMatch(source,/tab==="team"&&periodMode==="month"\?<div className="m238m-action-list"/);
 assert.match(source,/scoped=\{periodMode!=="month"\}/);assert.match(source,/if\(view!=="target"\|\|scoped\)return/);
 assert.match(source,/StaffTargetComparisonShare key=\{period\+":"\+sheet\} period=\{period\}/);
});
test('Summary results cannot be shown under a mismatched date range',()=>{
 assert.match(source,/summaryResult\?\.key===summaryScope\?summaryResult\.data:null/);
 assert.match(source,/summaryScope=periodMode\+":"\+activeDates\.from\+":"\+activeDates\.to/);
});
test('special activity and closing shortcuts keep their own view; Home and More Sales open Daily',()=>{
 assert.match(source,/onGoSales=\{openDailySales\}/);assert.match(source,/if\(action==="daily-sales"\)\{openDailySales\(\);return\}/);assert.match(source,/if\(action==="activity"\)\{setTab\("sales"\);setSalesMode\("summary"\);return\}/);assert.match(source,/setSalesMode\("champion"\);setTab\("sales"\)/);
});
