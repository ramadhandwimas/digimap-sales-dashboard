import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const load=(path,mocks={})=>{const mod={exports:{}};const code=ts.transpileModule(fs.readFileSync(new URL('../'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(id=>{if(!(id in mocks))throw Error(id);return mocks[id]},mod,mod.exports);return mod.exports};
const journal=load('lib/m238-roster-history.ts');
const calendar=load('lib/m238-week-periods.ts');
const scope=load('lib/report-read-scope.ts',{'./m238-roster-history':journal,'./m238-week-periods':calendar});
const {buildDutyRoster,dutyPending,staffOnDuty,isDutyShift}=load('lib/report-duty-roster.ts',{'./m238-roster-history':journal});
const date='2027-01-01';
const header=[['Desember','','',28,29,30,31,1,2,3],['NIK','Name','Rank','Mon','Tue','Wed','Thu','Fri','Sat','Sun']];
const person=(id,name,position,status)=>[id,name,position,'D047','D103','D047','D047',status,'D047','OFF'];
const weekly=[...header,person('100001','Active','Sales Assistant','D2274'),person('100002','Off seller','Sales Assistant','OFF'),person('100003','Training seller','Sales Assistant','TRAINING'),person('100004','Cashier','Cashier','D2276'),person('100005','Management trainee','MT','D2275'),person('100006','DW','DW','D103'),person('100007','Blank Trainer','ST',''),person('100008','Supervisor','SPV','D047'),person('88888888','Digimap.Co.Id','Online','IN'),person('100009','Leave','Sales Assistant','CUTI'),person('100010','Meeting','Sales Assistant','MEETING'),person('100011','Jeda','ST','JEDA'),['PAGI','D2274 (09.00 - 16.30)'],['OFF']];
test('only explicit floor shifts qualify; no blank, JEDA, training, off, leave, SPV or online',()=>{
 const roster=buildDutyRoster(date,weekly,[],[]);
 assert.equal(roster.available,true);assert.deepEqual(roster.staff.map(s=>s.id),['100001','100004','100005','100006']);
 for(const status of ['OFF','RO','CUTI','TRAINING','SAKIT','MEETING','JEDA','','NONE','EXTRA','ONLINE'])assert.equal(isDutyShift(status),false,status);
 for(const status of ['D2274','D2275','D2276','D047','FULL','IN'])assert.equal(isDutyShift(status),true,status);
});
test('CX works independently of sales and excludes already submitted staff',()=>{
 const roster=buildDutyRoster(date,weekly,[],[]);
 assert.deepEqual(dutyPending(roster,[{staffId:100004}]).map(s=>s.id),['100001','100005','100006']);
});
test('feedback only uses under-target staff with a real shift, not off sellers',()=>{
 const roster=buildDutyRoster(date,weekly,[],[]),daily=[{id:'100001',amount:10,targets:{amount:100}},{id:'100002',amount:5,targets:{amount:100}},{id:'100004',amount:100,targets:{amount:100}},{id:'100005',amount:0,targets:{amount:0}},{id:'88888888',amount:15,targets:{amount:100}}];
 assert.deepEqual(staffOnDuty(daily,roster).filter(p=>p.targets.amount>0&&p.amount<p.targets.amount).map(p=>p.id),['100001']);
});
test('cross-year mutation changes identities only from effective day',()=>{
 const before=journal.normalizeRoster([['M238','100001','Active','Sales Assistant',1]]),after=journal.normalizeRoster([['M238','200001','Incoming','Sales Assistant',1]]);
 const mutation={effectiveDate:date,operation:'replace',actor:'fixture',before,after};
 const now=buildDutyRoster(date,weekly,[],[mutation]),prior=buildDutyRoster('2026-12-31',weekly,[],[mutation]);
 assert.ok(now.staff.some(p=>p.id==='200001'&&p.status==='D2274'));assert.ok(!now.staff.some(p=>p.id==='100001'));assert.ok(prior.staff.some(p=>p.id==='100001'));assert.ok(!prior.staff.some(p=>p.id==='200001'));
});
test('missing weekly block is explicitly unavailable, not a complete reminder',()=>{
 const roster=buildDutyRoster('2027-01-15',weekly,[],[]);
 assert.equal(roster.available,false);assert.equal(roster.staff.length,0);assert.ok(roster.warning);
});
test('unlinked scheduled staff is flagged instead of being silently treated as complete',()=>{
 const roster=buildDutyRoster(date,[...header,person('','Manual DW','DW','D2275'),['CUTI']],[],[]);
 assert.equal(roster.available,true);assert.equal(roster.staff.length,0);assert.ok(roster.warning);
});
const next={NextResponse:{json:(body,init={})=>({body,status:init.status||200,json:async()=>body})}};
const eligible=buildDutyRoster(date,weekly,[],[]);
function apiFixture(route,roster=eligible){
 let appended=0,rosterReads=0;
 const isCx=route.includes('cx-member'),raw=isCx?[['x',date,'100002','Off seller',1,1]]:[['x',date,'100002','Off seller','external','Kendala','']];
 const loaded=load(route,{'next/server':next,'@/lib/report-read-scope':scope,'@/lib/report-duty-source':{loadDutyRoster:async()=>{rosterReads++;return roster}},'@/lib/google-sheets':{getSheetRanges:async()=>[raw],getSheetRangesFresh:async(_id,ranges)=>ranges.length===2?[raw,[[date,1,"summary"]]]:[raw],batchWriteRanges:async()=>{},ensureSheet:async()=>{},appendSheetValues:async()=>{appended++},clearAndWrite:async()=>{}}});
 const req=(query,body)=>({nextUrl:new URL('https://example.test/?'+query),json:async()=>body});
 return {loaded,req,counts:()=>({appended,rosterReads})};
}
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL='test';process.env.GOOGLE_PRIVATE_KEY='test';
for(const endpoint of ['app/api/cx-member/route.ts','app/api/feedback/route.ts']){
 test(endpoint+' day response distinguishes duty roster from historical submitted entries',async()=>{
  const f=apiFixture(endpoint),day=await f.loaded.GET(f.req('date='+date)),monthly=await f.loaded.GET(f.req('period=2027-01'));
  assert.equal(day.status,200);assert.equal(day.body.dutyRoster.staff.length,4);assert.equal(day.body.rows[0].staffId,'100002');assert.equal(monthly.body.dutyRoster,undefined);assert.equal(f.counts().rosterReads,1);
 });
 test(endpoint+' rejects non-duty writes and allows actual scheduled staff',async()=>{
  const f=apiFixture(endpoint),base={date,staffId:'100003',name:'Training seller',cx:0,member:0,category:'external',feedback:'Kendala'};
  assert.equal((await f.loaded.POST(f.req('',base))).status,409);assert.equal(f.counts().appended,0);
  assert.equal((await f.loaded.POST(f.req('',{...base,staffId:'100001',name:'Active'}))).status,200);assert.equal(f.counts().appended,1);
  const missing=apiFixture(endpoint,{date,available:false,staff:[],warning:'Schedule belum tersedia'});
  assert.equal((await missing.loaded.POST(missing.req('',{...base,staffId:'100001'}))).status,503);assert.equal(missing.counts().appended,0);
 });
}


test('one initial period response supplies roster without discarding historical submissions',async()=>{
 for(const endpoint of ['app/api/cx-member/route.ts','app/api/feedback/route.ts']){
  const f=apiFixture(endpoint),res=await f.loaded.GET(f.req('period=2027-01&includeDuty=1'));
  assert.equal(res.status,200);assert.ok(res.body.dutyRoster);assert.equal(res.body.rows.length,1);
  assert.equal(f.counts().rosterReads,1);assert.equal(f.counts().appended,0);
 }
});
test('scope retains December/January rows and selects actual current date',()=>{
 const selected=scope.reportReadScope(new URLSearchParams('from=2026-12-27&to=2027-01-02&includeDuty=1'),'2027-01-01');
 assert.equal(selected.initialDutyDate,'2027-01-01');assert.ok(selected.matches('2026-12-31'));assert.ok(selected.matches('2027-01-02'));assert.equal(selected.matches('2027-01-03'),false);
 const historical=scope.reportReadScope(new URLSearchParams('period=2026-11&includeDuty=1'),'2027-01-02');
 assert.equal(historical.initialDutyDate,'');assert.equal(historical.dutyDate([{date:'2026-11-02'},{date:'2026-11-15'}]),'2026-11-15');
});
test('feedback append succeeds when derived summary write is unavailable, without automatically submitting again',async()=>{
 const raw=[['x',date,'100002','Off seller','external','Kendala','']],calls=[];
 const api=load('app/api/feedback/route.ts',{'next/server':next,'@/lib/report-read-scope':scope,'@/lib/report-duty-source':{loadDutyRoster:async()=>eligible},'@/lib/google-sheets':{getSheetRangesFresh:async(_id,ranges)=>{if(ranges.length===2)throw Error('Google Sheets gagal (429)');return[raw]},getSheetRanges:async()=>[raw],appendSheetValues:async(...args)=>calls.push(args),ensureSheet:async()=>{},batchWriteRanges:async()=>{}}});
 const result=await api.POST({json:async()=>({date,staffId:'100001',name:'Active',category:'external',feedback:'Kendala'})});
 assert.equal(result.status,200);assert.equal(result.body.ok,true);assert.ok(result.body.summaryWarning);assert.equal(calls.length,1);
});
test('rate limited strict read returns unavailable, not a successful empty reminder or mutation',async()=>{
 for(const ep of ['app/api/cx-member/route.ts','app/api/feedback/route.ts']){
  const api=load(ep,{'next/server':next,'@/lib/report-read-scope':scope,'@/lib/report-duty-source':{loadDutyRoster:async()=>eligible},'@/lib/google-sheets':{getSheetRanges:async()=>{throw Error('Google Sheets gagal (429)')},getSheetRangesFresh:async()=>{throw Error('Google Sheets gagal (429)')},appendSheetValues:async()=>assert.fail('unexpected mutation')}});
  const res=await api.GET({nextUrl:new URL('https://example.test/?date='+date)});assert.equal(res.status,503);
  const post=await api.POST({json:async()=>({date,staffId:'100001',name:'Active',category:'external',feedback:'Kendala'})});assert.equal(post.status,503);
 }
});
