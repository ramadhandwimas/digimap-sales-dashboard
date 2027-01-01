import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const mod={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync(new URL('../lib/m238-roster-history.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {normalizeRoster,reconcileRosterDay,reconcileRosterWeek,rosterHistory,weeklyDayIndex}=mod.exports;
const old=['M238','100001','Old','Sales Assistant',1],incoming=['M238','100002','New','Sales Assistant',1],additional=['M238','100003','Additional','Cashier',1];
const before=normalizeRoster([old]),after=normalizeRoster([incoming]);
const event={effectiveDate:'2027-01-01',operation:'replace',actor:'fixture',before,after};
const create=(id,name,position,status)=>({id,name,position,status});
const oldShift=create('100001','Old','Sales Assistant','D047'),manual=create('900001','DW','DW','D103');
const week={start:'2026-12-28',people:[{uid:'100001',id:'100001',name:'Old',position:'Sales Assistant',shifts:['D047','D103','OFF','D047','D103','D047','OFF']},{uid:'dw',id:'900001',name:'DW',position:'DW',shifts:Array(7).fill('D103')}]};
test('effective day keeps the earlier days and preserves the replacement shift',()=>{
 assert.deepEqual(reconcileRosterDay([oldShift,manual],[event],'2026-12-31',create),[oldShift,manual]);
 assert.deepEqual(reconcileRosterDay([oldShift,manual],[event],'2027-01-01',create).map(x=>[x.id,x.status]),[['900001','D103'],['100002','D047']]);
});
test('weekly roster splits at the effective date; manual DW stays unchanged',()=>{
 const data=reconcileRosterWeek(week,[event]),staff=new Map(data.people.map(p=>[p.id,p]));
 assert.deepEqual(staff.get('100001').shifts,['D047','D103','OFF','D047','NONE','NONE','NONE']);
 assert.deepEqual(staff.get('100002').shifts,['NONE','NONE','NONE','NONE','D103','D047','OFF']);
 assert.deepEqual(staff.get('900001').shifts,Array(7).fill('D103'));
 assert.deepEqual(reconcileRosterWeek(data,[event]),data);
});
test('explicit incoming shift overrides inherited shift',()=>{
 const newShift=create('100002','New','Sales Assistant','D103');
 assert.deepEqual(reconcileRosterDay([oldShift,newShift],[event],'2027-01-01',create),[newShift]);
});
test('new independent row has blank shifts, not assumed attendance',()=>{
 const add={...event,after:normalizeRoster([old,additional]),operation:'add'};
 const day=reconcileRosterDay([oldShift],[add],'2027-01-01',create,'2026-12-28');
 assert.equal(day.find(p=>p.id==='100003').status,'');
 assert.equal(reconcileRosterDay([oldShift],[add],'2027-01-01',create).length,1);
});
test('same-date chained replacement respects saved journal order',()=>{
 const later={...event,before:after,after:normalizeRoster([additional])};
 const journal=[event,later].map(r=>[null,null,null,null,r.effectiveDate,r.operation,r.actor,JSON.stringify({before:r.before,after:r.after})]);
 assert.deepEqual(reconcileRosterDay([oldShift],rosterHistory(journal),'2027-01-01',create),[create('100003','Additional','Cashier','D047')]);
});
test('no roster journal means unchanged schedule',()=>assert.equal(reconcileRosterWeek(week,[]),week));

test('December 28–January 3 header resolves Jan 1 and both sides of year-end',()=>{
 const days=[28,29,30,31,1,2,3];
 assert.equal(weeklyDayIndex('2027-01-01',12,days),4);
 assert.equal(weeklyDayIndex('2026-12-31',12,days),3);
 assert.equal(weeklyDayIndex('2026-12-01',12,days),-1);
 assert.equal(weeklyDayIndex('2027-01-01',12,days,2025),-1);
 assert.equal(weeklyDayIndex('2027-02-01',1,[25,26,27,28,29,30,31]),-1);
});

test('published year-end schedule retains replacement staff and holiday codes',()=>{
 const schedule={exports:{}};
 new Function('module','exports',ts.transpileModule(fs.readFileSync(new URL('../lib/spv-schedule.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(schedule,schedule.exports);
 const {importSchedule,summaryShifts}=schedule.exports;
 const rows=[['Desember','','',28,29,30,31,1,2,3],['NIK','Name','Rank'],
  ['100002','New','Sales Assistant','OFF','D2274','D2275','D2276','D2274','D047','D103'],['CUTI']];
 const imported=importSchedule(rows,'2026-12-28',[{uid:'100001',id:'100001',name:'Old',position:'Sales Assistant'}]);
 const result=reconcileRosterWeek(imported,[event]);
 assert.deepEqual(result.people.find(p=>p.id==='100002').shifts,['NONE','NONE','NONE','NONE','D2274','D047','D103']);
 assert.ok(summaryShifts(result).some(([code])=>code==='D2274'));
});
