import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const load=(path,mocks={})=>{const module={exports:{}};new Function('require','module','exports',ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>{if(!(id in mocks))throw Error(id);return mocks[id]},module,module.exports);return module.exports};
const {cxReminderMessage,lobReminderMessage,reminderWhatsAppUrl}=load('lib/reminder-whatsapp.ts');
const {dutyPending}=load('lib/report-duty-roster.ts',{'./m238-roster-history':load('lib/m238-roster-history.ts')});
const date='2027-01-02';
test('CX uses only unsubmitted scheduled staff, including names but no staff ID',()=>{
 const duty={date,available:true,staff:[{id:'100001',name:'Staff Sudah Isi'},{id:'100002',name:'Staff Belum Isi'},{id:'100003',name:'Staff Belum Lain'}]};
 const missing=dutyPending(duty,[{staffId:'100001',date,cx:0,member:0}]);
 const text=cxReminderMessage(date,missing,true);
 assert.match(text,/2 Januari 2027/);assert.match(text,/Belum isi: 2 staff/);assert.match(text,/Staff Belum Isi/);assert.match(text,/Staff Belum Lain/);
 assert.doesNotMatch(text,/Staff Sudah Isi|10000/);
});
test('CX never shares if verification failed, loading, or everyone submitted',()=>{
 assert.equal(cxReminderMessage(date,[],true),'');assert.equal(cxReminderMessage(date,[{name:'Nama'}],false),'');
 assert.equal(reminderWhatsAppUrl(''),'');
});
const summary={from:'2027-01-01',date,rows:[
 {name:'Champion A',label:'Mac',on:[1,2],cover:[],unknown:[]},
 {name:'Champion B OFF',label:'iPad',on:[],cover:[2],unknown:[]},
 {name:'Champion C UNKNOWN',label:'Apple Watch',on:[],cover:[],unknown:[2]}
]};
test('LOB includes verified pending champion + dates; OFF is assigned to Store and unknown never blamed individually',()=>{
 const text=lobReminderMessage(summary,true);
 assert.match(text,/1 Januari 2027 – 2 Januari 2027/);assert.match(text,/Champion A – Mac \(tgl 1, 2\)/);
 assert.match(text,/Report Store belum masuk/);assert.match(text,/iPad \(tgl 2\)/);assert.match(text,/Jadwal belum terverifikasi/);assert.match(text,/Apple Watch \(tgl 2\)/);
 assert.doesNotMatch(text,/Champion B OFF|Champion C UNKNOWN/);
});
test('LOB no personal reminder when roster unknown, demo/error, or all submitted',()=>{
 assert.equal(lobReminderMessage({from:date,date,rows:[]},true),'');
 assert.equal(lobReminderMessage({...summary,rows:[summary.rows[2]]},true),'');
 assert.equal(lobReminderMessage(summary,false),'');assert.equal(lobReminderMessage(null,true),'');
 assert.match(lobReminderMessage({...summary,rows:[summary.rows[1]]},true),/Report Store belum masuk/);
});
test('WhatsApp link preserves the message and does not encode a phone or group ID',()=>{
 const message=cxReminderMessage(date,[{name:'Staff & Lain'}],true),url=new URL(reminderWhatsAppUrl(message));
 assert.equal(url.origin,'https://wa.me');assert.equal(url.pathname,'/');assert.equal(url.searchParams.get('text'),message);
 assert.deepEqual([...url.searchParams.keys()],['text']);
});
test('both existing reminder cards use gated WhatsApp links; LOB demo remains nonshareable, status action preserved',()=>{
 const home=read('components/home-closing-reminder.tsx'),cx=read('components/mobile-dashboard-report.tsx');
 assert.match(home,/lobReminderMessage\(result,!demo&&!error\)/);
 assert.match(home,/reminderMessage\?<a className="reminder-action reminder-share" href=\{reminderWhatsAppUrl\(reminderMessage\)\} target="_blank" rel="noopener noreferrer"/);
 assert.match(home,/Buka status per hari/);
 assert.match(cx,/missing=dutyPending\(activeDuty,dayRows\)/);
 assert.match(cx,/cxReminderMessage\(selectedDate,missing,verified&&!busy\)/);
 assert.match(cx,/reminderMessage\?<a href=\{reminderWhatsAppUrl\(reminderMessage\)\} target="_blank" rel="noopener noreferrer"/);
});
