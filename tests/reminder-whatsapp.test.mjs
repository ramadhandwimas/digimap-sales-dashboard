import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const load=(path,mocks={})=>{const module={exports:{}};new Function('require','module','exports',ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>{if(!(id in mocks))throw Error(id);return mocks[id]},module,module.exports);return module.exports};
const {cxReminderPicture,lobReminderPicture,renderReminderPhoto}=load('lib/reminder-whatsapp.ts');
const {dutyPending}=load('lib/report-duty-roster.ts',{'./m238-roster-history':load('lib/m238-roster-history.ts')});
const date='2027-01-02';
test('CX photo uses only unsubmitted scheduled staff, with no staff ID',()=>{
 const duty={date,available:true,staff:[{id:'100001',name:'Staff Sudah Isi'},{id:'100002',name:'Staff Belum Isi'},{id:'100003',name:'Staff Belum Lain'}]};
 const photo=cxReminderPicture(date,dutyPending(duty,[{staffId:'100001',date,cx:0,member:0}]),true);
 assert.equal(photo.date,'2 Januari 2027');assert.equal(photo.count,'2 staff belum isi');assert.deepEqual(photo.sections[0].rows,[{name:'Staff Belum Isi'},{name:'Staff Belum Lain'}]);
 assert.doesNotMatch(JSON.stringify(photo),/Staff Sudah Isi|10000/);
});
test('CX photo withheld if roster unverified, loading, or everyone submitted',()=>{
 assert.equal(cxReminderPicture(date,[],true),null);assert.equal(cxReminderPicture(date,[{name:'Nama'}],false),null);
});
const summary={from:'2027-01-01',date,rows:[
 {name:'Champion A',label:'Mac',on:[1,2],cover:[],unknown:[]},
 {name:'Champion B OFF',label:'iPad',on:[],cover:[2],unknown:[]},
 {name:'Champion C UNKNOWN',label:'Apple Watch',on:[],cover:[],unknown:[2]}
]};
test('LOB photo separates personal reminders, store coverage, and unverified schedules',()=>{
 const photo=lobReminderPicture(summary,true);
 assert.equal(photo.date,'1 Januari 2027 – 2 Januari 2027');assert.equal(photo.count,'3 laporan belum masuk (terverifikasi)');
 assert.deepEqual(photo.sections[0].rows,[{name:'Champion A',detail:'Mac • Tgl 1, 2'}]);
 assert.deepEqual(photo.sections[1].rows,[{name:'iPad',detail:'Tgl 2'}]);
 assert.equal(photo.sections[2].neutral,true);assert.deepEqual(photo.sections[2].rows,[{name:'Apple Watch',detail:'Tgl 2'}]);
 assert.doesNotMatch(JSON.stringify(photo),/Champion B OFF|Champion C UNKNOWN/);
});
test('LOB no personal reminder when roster unknown, demo/error, or all submitted',()=>{
 assert.equal(lobReminderPicture({from:date,date,rows:[]},true),null);
 assert.equal(lobReminderPicture({...summary,rows:[summary.rows[2]]},true),null);
 assert.equal(lobReminderPicture(summary,false),null);assert.equal(lobReminderPicture(null,true),null);
 assert.match(lobReminderPicture({...summary,rows:[summary.rows[1]]},true).sections[0].title,/Report Store belum masuk/);
});
test('Canvas draws the exact photo names, long names and dates within bounds and returns a PNG File',async()=>{
 const draws=[],ctx={font:'',measureText:txt=>({width:txt.length*17}),fillText:(text,x,y)=>draws.push({text,x,y}),fillRect(){},beginPath(){},moveTo(){},arcTo(){},closePath(){},fill(){}};
 const canvas={width:0,height:0,getContext:()=>ctx,toDataURL:format=>{assert.equal(format,'image/png');return 'data:image/png;base64,iVBORw0KGgo='}};
 const saved=globalThis.document;globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return canvas}};
 try{
  for(const data of [cxReminderPicture(date,[{name:'Staff Belum Isi'},{name:'Nama staff sangat panjang sekali untuk memastikan seluruh nama tetap terlihat dalam foto dan tidak terpotong oleh lebar kartu reminder'}],true),lobReminderPicture({...summary,rows:[{name:'Champion A',label:'Mac',on:Array.from({length:31},(_,i)=>i+1),cover:[],unknown:[]},...summary.rows.slice(1)]},true)]){
   draws.length=0;const {file,url}=renderReminderPhoto(data);assert.equal(file.type,'image/png');assert.equal(file.name,data.filename);assert.match(url,/^data:image\/png;base64,/);
   assert.deepEqual([...new Uint8Array(await file.arrayBuffer())],[137,80,78,71,13,10,26,10]);
   assert.ok(draws.every(({text,x,y})=>x+text.length*17<=canvas.width&&y+42<canvas.height));assert.ok(draws.some(x=>x.text.includes('M238')));
   assert.ok(draws.some(x=>x.text.includes(data.title)));assert.ok(draws.some(x=>x.text.includes(data.sections[0].rows[0].name)));
  }
 }finally{globalThis.document=saved}
});
test('both reminders use gated photo share with binary files only and a PNG fallback',()=>{
 const home=read('components/home-closing-reminder.tsx'),cx=read('components/mobile-dashboard-report.tsx'),component=read('components/reminder-photo-share.tsx');
 assert.match(home,/lobReminderPicture\(result,!demo&&!error\)/);assert.match(home,/reminderPhoto\?<ReminderPhotoShare data=\{reminderPhoto\}/);assert.match(home,/Buka status per hari/);
 assert.match(cx,/missing=dutyPending\(activeDuty,dayRows\)/);assert.match(cx,/cxReminderPicture\(selectedDate,missing,verified&&!busy\)/);assert.match(cx,/reminderPhoto\?<ReminderPhotoShare data=\{reminderPhoto\}/);
 assert.match(component,/navigator\.share\(\{files:\[file\]\}\)/);assert.match(component,/link\.download=file\.name/);assert.match(component,/Unduh PNG/);
 assert.doesNotMatch(home+cx+component,/reminderWhatsAppUrl|reminderMessage|wa\.me/);
});
