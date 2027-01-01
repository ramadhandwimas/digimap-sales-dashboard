import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=fs.readFileSync(new URL('../components/mobile-dashboard-app.tsx',import.meta.url),'utf8');
const start=source.indexOf('  const applyScope='),end=source.indexOf('  const shareText=',start);
assert.ok(start>=0&&end>start);
const navigate=source.match(/<MobileThemeNavigation[^\n]+onNavigate=\{(key=>.*)\}\/>/)?.[1];
assert.ok(navigate);
const script=ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText+'\nreturn {navigate:'+navigate+',openDailySales,changeSalesMode};';
function fixture(initial,day='2027-01-01'){
 const state={tab:'home',period:'2026-12',periodMode:'month',activeRange:null,salesMode:'summary',...initial};
 const {period,periodMode,activeRange}=state;
 const refs=['summaryRequest','weeklyRequest','feedbackReq','cxReq'];
 const setters=['PeriodMode','Period','ActiveRange','SelectedWeek','Summary','Daily','WeeklySummary','Feedback','Cx','HomeMode','TeamView','ReportMode','SalesMode','Sheet','Tab','ReturnCashier','ReturnSettings'];
 const environment={today:()=>day,period,periodMode,activeRange,isLiveDaily:periodMode==='daily'&&activeRange?.from===day,...Object.fromEntries(refs.map(key=>[key,{current:0}])),...Object.fromEntries(setters.map(key=>['set'+key,value=>{state[key[0].toLowerCase()+key.slice(1)]=value}]))};
 return {state,...new Function(...Object.keys(environment),script)(...Object.values(environment))};
}
test('bottom Sales nav from monthly Home opens today and daily mode',()=>{
 const f=fixture();f.navigate('sales');assert.deepEqual([f.state.tab,f.state.salesMode,f.state.periodMode,f.state.period,f.state.activeRange],['sales','daily','daily','2027-01',{from:'2027-01-01',to:'2027-01-01'}]);
});
test('reopening Sales after another tab resets previously viewed Summary',()=>{
 const f=fixture({tab:'report',period:'2027-01',periodMode:'daily',activeRange:{from:'2027-01-01',to:'2027-01-01'},salesMode:'summary',daily:{date:'2027-01-01'}});f.navigate('sales');assert.equal(f.state.salesMode,'daily');assert.deepEqual(f.state.daily,{date:'2027-01-01'});
});
test('daily default follows Jakarta today at next month, not old filter date',()=>{
 const f=fixture({tab:'team',periodMode:'daily',period:'2027-01',activeRange:{from:'2027-01-01',to:'2027-01-01'}},'2027-02-01');f.navigate('sales');assert.equal(f.state.salesMode,'daily');assert.equal(f.state.period,'2027-02');assert.equal(f.state.activeRange.from,'2027-02-01');
});
test('manual summary, focus and champion remain selectable after opening Sales',()=>{
 const f=fixture();f.openDailySales();for(const mode of ['summary','lob','champion']){f.changeSalesMode(mode);assert.equal(f.state.salesMode,mode);}
});
test('other nav tabs do not force a change to the period or sales subview',()=>{
 const f=fixture({tab:'sales',salesMode:'lob'});for(const tab of ['home','team','report','more']){f.navigate(tab);assert.equal(f.state.tab,tab);assert.equal(f.state.salesMode,'lob');assert.equal(f.state.periodMode,'month');}
});
test('Home and More shortcuts use daily while explicit activity and champion shortcuts retain their own mode',()=>{
 assert.match(source,/onGoSales=\{openDailySales\}/);assert.match(source,/if\(action==="daily-sales"\)\{openDailySales\(\);return\}/);assert.match(source,/if\(action==="activity"\)\{setTab\("sales"\);setSalesMode\("summary"\);return\}/);assert.match(source,/setSalesMode\("champion"\);setTab\("sales"\)/);
});
