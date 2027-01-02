import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source=fs.readFileSync(new URL('../app/api/daily-fast/route.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const planModule={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(new URL('../lib/daily-target-plan.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(planModule,planModule.exports);
const rosterModule={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(new URL('../lib/m238-roster-history.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(rosterModule,rosterModule.exports);
const date='2026-11-05';
const schedule=[['NOVEMBER','','',1,2,3,4,5,6,7],['NIK','NAME','POSITION'],
 ['100001','Active','Sales Assistant','D047','D047','D047','D047','D047'],
 ['100002','Sekar','Sales Assistant','OFF','OFF','OFF','OFF','OFF'],
 ['100003','Training seller','Sales Assistant','TRAINING','TRAINING','TRAINING','TRAINING','TRAINING'],
 ['100004','Bagas','Sales Assistant','OFF','OFF','OFF','OFF','OFF']];
function sale(id,name,amount){return {date,id,name,store:'M238',amount,qty:1,invoices:1,iphone:1,validation:'MATCH'}}
async function run({fresh=false,refresh=false,weekly=schedule,mt=false,mtWeight=0,dw=false,exchange=false,invalidCache=false,mutation=false,crossYear=false,soldOnly=false,share=false}={}){
 const selectedDate=crossYear?'2027-01-01':date;
 if(crossYear)weekly=[['Desember','','',28,29,30,31,1,2,3],['NIK','Name','Rank'],
  ['999999','Incoming','Sales Assistant','OFF','D2274','D2274','D2276','D2274','D103','D047'],
  ['100001','Active','Sales Assistant','D2274','D2274','D2276','D2276','D2274','D047','D103'],
  ['100004','Bagas','Sales Assistant','D2276','OFF','D2274','D2274','D2276','D103','D047'],
  ['100003','Training seller','Sales Assistant','TRAINING','TRAINING','TRAINING','TRAINING','TRAINING','TRAINING','TRAINING']];
 const fast=[sale('100001','Active',100),sale('100002','Sekar',200),sale('100003','Training seller',300),sale('100005','Outside roster',400)];
 const config=Array.from({length:31},()=>[]);config[0][22]=crossYear?'jumat':'kamis';config[0][23]=1000;
 // Official synthetic monthly target, not an invented amount from weekday weights.
 config[0][16]=crossYear?'Januari 2027':'November 2026';config[0][17]=crossYear?5000:4000;
 config[27]=[,,,,,,,'M238','100001','Active','Sales Assistant',1];
 if(mt){fast.push(sale('100006','Training MT',150));config[28]=[,,,,,,,'M238','100006','Training MT','MT',mtWeight]}
 if(dw)fast.push(sale("100007","Daily Worker",75));
 const before=rosterModule.exports.normalizeRoster([['M238','100001','Active','Sales Assistant',1],['M238','100004','Bagas','Sales Assistant',0]]);
 const after=rosterModule.exports.normalizeRoster([['M238','999999','Incoming','Sales Assistant',1],['M238','100004','Bagas','Sales Assistant',0]]);
 const dated=mutation?[[null,null,null,null,selectedDate,'replace','fixture',JSON.stringify({before,after})]]:[];
 if(mutation)config[27]=[,,,,,,,'M238','999999','Incoming','Sales Assistant',1];
 const fixed=fast.map(r=>({...r,position:'Sales Assistant',...(mt&&r.id==='100006'?{liveStatus:'Tanpa target'}:{}),status:'EXTRA',share:0,targets:{amount:0,accessories:0,vas:0}}));
 if(mutation&&!soldOnly)fixed.push({...sale("999999","Incoming",0),qty:0,invoices:0,status:"D047",position:"Sales Assistant",share:1,targets:{amount:1000,accessories:0,vas:0}});
 if(crossYear){for(const r of fast)r.date=selectedDate;for(const r of fixed)r.date=selectedDate;}
 const calls={cached:0,committed:0,rebuilt:0};
 if(invalidCache)for(const row of fast)row.validation='MISMATCH';
 const next={NextRequest:class{constructor(url){this.nextUrl=url}},NextResponse:{json:(body,init={})=>({body,status:init.status||200,json:async()=>body})}};
 const loaded={exports:{}},mocks={
  '@/lib/daily-target-plan':planModule.exports,
  '@/lib/m238-roster-history':rosterModule.exports,
  '@/lib/target-recovery':{buildTargetRecovery:()=>null},
  '@/lib/m238-daily-recovery-source':{loadDailyRecoveryRows:async()=>[]},
  'next/server':next,
  '@/lib/exchange-detail-store':{readExchangeState:async()=>({details:exchange?[[null,null,null,"CONFIRMED",null,selectedDate]]:[],legacy:[]})},
  '@/lib/google-sheets':{getSheetRanges:async(_id,ranges)=>ranges[0].includes('Schedule weekly')?[weekly]:ranges[0].includes('Config!')?[config,dated]:(calls.cached++,[fast.map(row=>refresh?{...row,amount:1}:row),weekly]),
   getSheetRangesFresh:async(_id,ranges)=>{if(ranges[0].includes('Config!'))return [config,dated];if(ranges[0].includes('Schedule weekly'))return [weekly];calls.committed++;return [fast,weekly]}},
  '@/lib/m238-fast-sales':{cacheFromValues:r=>r,isoDate:v=>v??date},
  '@/app/api/daily-fixed/route':{GET:async()=>{calls.rebuilt++;return next.NextResponse.json({date:selectedDate,staff:fixed,total:{amount:1000+(mt?150:0)+(dw?75:0)}})}}
 };
 new Function('require','module','exports',code)(id=>{if(!(id in mocks))throw Error(id);return mocks[id]},loaded,loaded.exports);
 const oldEmail=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,oldKey=process.env.GOOGLE_PRIVATE_KEY;
 process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL='fixture';process.env.GOOGLE_PRIVATE_KEY='fixture';
 const url=new URL(`https://example.test/api/daily-fast?date=${selectedDate}${fresh?'&fresh=1':''}${refresh?'&refresh=1':''}${share?'&share=1':''}`);url.clone=()=>new URL(url);
 try{const {body}=await loaded.exports.GET({nextUrl:url});return {...body,calls}}
 finally{if(oldEmail===undefined)delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;else process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL=oldEmail;if(oldKey===undefined)delete process.env.GOOGLE_PRIVATE_KEY;else process.env.GOOGLE_PRIVATE_KEY=oldKey}
}
for(const fresh of [false,true])test(`daily ${fresh?'live fallback':'cache'} includes off/training sellers without allocating a target`,async()=>{
 const data=await run({fresh}),byId=new Map(data.staff.map(p=>[p.id,p]));
 assert.deepEqual([...byId.keys()],['100001','100002','100003','100005']);
 assert.equal(byId.get('100002').amount,200);assert.equal(byId.get('100002').status,'OFF');
 assert.equal(byId.get('100003').amount,300);assert.equal(byId.get('100003').status,'TRAINING');
 for(const id of ['100002','100003','100005']){assert.equal(byId.get(id).targets.amount,0);assert.equal(byId.get(id).share,0)}
 assert.equal(data.staff.reduce((sum,p)=>sum+p.amount,0),data.total.amount);
 if(!fresh){assert.equal(byId.get('100001').targets.amount,1000);assert.equal(data.reconciliation.unassigned.staffCount,0)}
});
test('missing schedule still displays sellers with zero target',async()=>{
 const data=await run({fresh:true,weekly:[]});assert.equal(data.staff.length,4);assert.equal(data.staff.reduce((sum,p)=>sum+p.amount,0),1000);assert.ok(data.staff.every(p=>p.targets.amount===0));
});

for(const fresh of [false,true])test(`MT with Config 0 is not allocated a daily fallback target (${fresh?"live":"cache"})`,async()=>{
 const weekly=[...schedule,['100006','Training MT','Sales Assistant','D047','D047','D047','D047','D047']];
 const data=await run({fresh,weekly,mt:true}),trainee=data.staff.find(p=>p.id==='100006');
 assert.equal(trainee.amount,150);assert.equal(trainee.targets.amount,0);assert.equal(trainee.liveStatus,"Tanpa target");assert.equal(data.total.amount,1150);
 if(!fresh)assert.equal(data.staff.find(p=>p.id==='100001').targets.amount,1000);
});

test('Refresh reads the just-written SPW snapshot rather than stale Sheets memo or full rebuild',async()=>{
 const data=await run({refresh:true});
 assert.equal(data.total.amount,1000);
 assert.equal(data.dataSource,'DAILY SALES CACHE');
 assert.deepEqual(data.calls,{cached:0,committed:1,rebuilt:0});
});
test('Refresh still rebuilds for exchange and an invalid SPW snapshot',async()=>{
 for(const options of [{exchange:true},{invalidCache:true}]){
  const data=await run({refresh:true,...options});
  assert.equal(data.total.amount,1000);
  assert.equal(data.dataSource,'daily-fixed');
  assert.equal(data.calls.rebuilt,1);
 }
});


for(const fresh of [false,true])test('replacement roster updates daily report without moving sales ('+(fresh?'live':'cache')+')',async()=>{
 const data=await run({fresh,mutation:true}),byId=new Map(data.staff.map(p=>[p.id,p]));
 assert.equal(byId.get('999999').name,'Incoming');
 assert.equal(byId.get('999999').status,'D047');
 assert.equal(byId.get('999999').amount,0);
 assert.equal(byId.get('999999').targets.amount,1000);
 assert.equal(byId.get('100001').amount,100);
 assert.equal(byId.get('100001').targets.amount,0);
 assert.equal(data.staff.reduce((sum,p)=>sum+p.amount,0),data.total.amount);
});

test('Jan 1 live share restores unsold scheduled staff and allocates the whole target after mutation',async()=>{
 const data=await run({crossYear:true,share:true,exchange:true,mutation:true,soldOnly:true}),byId=new Map(data.staff.map(p=>[p.id,p]));
 assert.equal(data.dataSource,'daily-fixed');
 assert.equal(byId.get('999999').status,'D2274');
 assert.equal(byId.get('999999').amount,0);
 assert.ok(byId.get('999999').targets.amount>0);
 assert.equal(byId.get('100004').status,'D2276');
 assert.equal(byId.get('100004').amount,0);
 assert.ok(byId.get('100004').targets.amount>0);
 assert.equal(byId.get('100001').amount,100);
 assert.equal(byId.get('100001').targets.amount,0);
 assert.equal(byId.get('100001').status,'EXTRA');
 assert.equal(data.staff.reduce((sum,p)=>sum+p.targets.amount,0),1000);
 assert.equal(data.staff.reduce((sum,p)=>sum+p.amount,0),1000);
});

for(const fresh of [false,true])test(`DW no Config and MT positive outdated %T stay on actual only (${fresh?"live":"cache"})`,async()=>{
 const weekly=[...schedule,["100006","Training MT","Sales Assistant","D047","D047","D047","D047","D047"],["100007","Daily Worker","DW","D047","D047","D047","D047","D047"]];
 const data=await run({fresh,weekly,mt:true,mtWeight:.3,dw:true});
 for(const id of ["100006","100007"]){const p=data.staff.find(r=>r.id===id);assert.ok(p);assert.equal(p.targets.amount,0);assert.equal(p.targets.accessories,0);assert.equal(p.targets.vas,0);assert.equal(p.share,0);assert.equal(p.liveStatus,"Tanpa target");assert.equal(p.scheduledForSales,false);assert.ok(p.amount>0);}
 assert.equal(data.staff.find(r=>r.id==="100001").targets.amount,1000);
 assert.equal(data.total.amount,1225);
});
