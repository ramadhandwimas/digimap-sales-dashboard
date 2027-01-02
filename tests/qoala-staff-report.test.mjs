import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
function load(file,mocks={}){const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>{if(!(id in mocks))throw Error(id);return mocks[id]},mod,mod.exports);return mod.exports}
const sales=load('lib/m238-sales-sanitize.ts');
const {buildQoalaStaffReport}=load('lib/qoala-staff-report.ts',{'@/lib/m238-sales-sanitize':sales});
const config=[['M238','1','Andhea','Sales Assistant',.1],['M238','2','Sekar','Cashier',0],['M238','3','Zero Staff','Sales Assistant',0],['M238','4','Supervisor','SPV',.1],['M996','5','Other store','Sales Assistant',.1]];
const row=(id,qty,scheme='DEVICES',description='iPhone',date='2026-11-05',store='M238')=>({date,id,name:id,invoice:'INV',article:'A',description,type:description,qty,amount:100,category:description.toUpperCase(),brand:scheme==='VAS'?'QOALA':'APPLE',core:'',scheme,vendor:'',store});
test('report includes zero-share and zero-sales staff, excludes SPV and other stores, and uses weighted total AR',()=>{
 const data=buildQoalaStaffReport(config,[row('1',10),row('1',2,'VAS','Qoala'),row('2',2,'DEVICES','Mac mini'),row('2',1,'VAS','Qoala'),row('4',50),row('4',20,'VAS','Qoala'),row('1',9,'ACCESSORIES','AirPods'),row('1',100,'DEVICES','iPhone','2026-10-05'),row('1',100,'DEVICES','iPhone','2026-11-05','M996')],'2026-11-01','2026-11-30');
 assert.equal(data.staff.length,3);assert.ok(data.staff.some(p=>p.id==='3'&&p.deviceQty===0&&p.ar===null));
 assert.equal(data.staff.find(p=>p.id==='1').ar,20);assert.equal(data.staff.find(p=>p.id==='2').ar,50);
 assert.deepEqual(data.total,{deviceQty:12,qoalaQty:3,qoalaValue:200,ar:25});
 assert.equal(data.staff.find(p=>p.id==='3').qoalaValue,0);
});
test('Qoala value sums line amounts, including corrections, without multiplying by qty',()=>{
 const data=buildQoalaStaffReport(config,[{...row('1',2,'VAS','Qoala'),amount:2645000},{...row('1',-1,'VAS','Qoala'),amount:-700000},{...row('1',2,'VAS','Telkomsel'),brand:'TELKOMSEL'}],'2026-11-01','2026-11-30');
 assert.equal(data.total.qoalaValue,1945000);assert.equal(data.total.qoalaQty,1);
});
test('Qoala with no device uses an undefined AR and report honors week boundaries',()=>{
 const d=buildQoalaStaffReport(config,[row('1',1,'VAS','Qoala'),row('1',3,'DEVICES','iPhone','2026-11-08')],'2026-11-01','2026-11-07');
 assert.equal(d.staff.find(p=>p.id==='1').qoalaQty,1);assert.equal(d.total.ar,null);
});
for(const provider of ['telkomsel','xl','indosat'])test(`${provider} report keeps quantities and value isolated from other providers`,()=>{
 const providerRow=(name,qty,amount)=>({...row('1',qty,'VAS',name),brand:name.toUpperCase(),amount});
 const data=buildQoalaStaffReport(config,[row('1',10),providerRow('Qoala',7,700),providerRow('Telkomsel',2,200),providerRow('XL',3,300),providerRow('Indosat',4,400)],'2026-11-01','2026-11-30',provider);
 const qty={telkomsel:2,xl:3,indosat:4}[provider];
 assert.deepEqual(data.total,{deviceQty:10,qoalaQty:qty,qoalaValue:qty*100,ar:qty*10});assert.equal(data.staff.length,3);
});

const {qoalaReportRanges}=load('lib/qoala-staff-report.ts',{'@/lib/m238-sales-sanitize':sales});
const dailyPlan=load('lib/daily-target-plan.ts');
const {qoalaTargetBreakdown}=load('lib/qoala-target-breakdown.ts',{'./daily-target-plan':dailyPlan});
const staffShares=[...Array.from({length:8},(_,i)=>({id:String(i+1),name:'SA '+(i+1),share:.105})),{id:'9',name:'Trainer',share:.06},{id:'10',name:'Cashier 1',share:.05},{id:'11',name:'Cashier 2',share:.05}];
test('2027 daily/monthly/week-cross-year reports use the live Data Copas sheet',()=>{
 const live=["'Data Copas'!A2:S50000"];
 assert.deepEqual(qoalaReportRanges('2027-01-01','2027-01-02'),live);
 assert.deepEqual(qoalaReportRanges('2027-01-01','2027-01-31'),live);
 assert.deepEqual(qoalaReportRanges('2026-12-27','2027-01-02'),live);
 assert.deepEqual(qoalaReportRanges('2025-12-28','2026-01-03'),["'Data Copas Archive 2025'!A2:S32755",...live]);
 assert.deepEqual(qoalaReportRanges('2025-11-01','2025-11-30'),["'Data Copas Archive 2025'!A2:S32755"]);
});
test('date validation rejects invalid calendar dates, reverse ranges, pre-archive and oversized range',()=>{
 for(const [from,to] of [['2027-02-30','2027-03-01'],['2027-01-03','2027-01-02'],['2024-12-31','2025-01-02'],['2025-01-01','2027-01-02'],['2027-1-01','2027-01-02'],['','2027-01-02']])assert.equal(qoalaReportRanges(from,to),null);
});
test('Rp700m exactly preserves the M238 role percentages and reconciles all 11 targets',()=>{
 const a=qoalaTargetBreakdown(700_000_000,staffShares,null);
 assert.equal(a.valid,true);assert.equal(a.allocated,700_000_000);assert.equal(a.rows.length,11);
 assert.equal(a.rows.filter(r=>r.target===73_500_000).length,8);
 assert.equal(a.rows.find(r=>r.name==='Trainer').target,42_000_000);
 assert.equal(a.rows.filter(r=>r.target===35_000_000).length,2);
 assert.ok(a.rows.every(r=>r.actual===null&&r.achievement===null));
 const odd=qoalaTargetBreakdown(700_000_001,staffShares,null);assert.equal(odd.allocated,700_000_001);
});
test('invalid, incomplete or duplicated Config weights are not silently redistributed',()=>{
 for(const shares of [staffShares.slice(0,-1),[...staffShares,{...staffShares[0]}],[],[{id:'1',name:'A',share:NaN}]]){
  const result=qoalaTargetBreakdown(700_000_000,shares,null);assert.equal(result.valid,false);assert.equal(result.allocated,null);assert.ok(result.rows.every(r=>r.target===null));
 }
});
test('target achievement uses identical cleaned Qoala actuals to report; AR remains quantity-based',()=>{
 const report=buildQoalaStaffReport(config,[row('1',10),{...row('1',2,'VAS','Qoala'),amount:7_350_000}],'2026-11-01','2026-11-30');
 const result=qoalaTargetBreakdown(700_000_000,staffShares,report);
 const staff=result.rows.find(r=>r.id==='1');assert.equal(staff.actual,7_350_000);assert.equal(staff.qty,2);assert.equal(staff.achievement,10);assert.equal(report.staff.find(r=>r.id==='1').ar,20);
 assert.equal(result.rows.find(r=>r.id==='2').actual,0);assert.equal(result.rows.find(r=>r.id==='2').achievement,0);
 assert.equal(result.rows.find(r=>r.id==='11').actual,null);
});
test('API uses the correct year sources, avoids overlap duplication, and preserves cleaned report totals',async()=>{
 const rangesRead=[];const salesRow=(date,qty)=>[date,'1','Staff','INV','A','iPhone','iPhone',qty,100,'IPHONE','APPLE','','DEVICES','','','M238'];
 const getSheetRanges=async(_id,ranges)=>{rangesRead.push(ranges);return ranges.map(range=>range.includes('Archive')?[salesRow('2025-12-31',2),salesRow('2026-01-01',99)]:range.includes('Config')?config:[salesRow('2025-12-31',99),salesRow('2026-01-01',3),salesRow('2027-01-02',5)])};
 const route=load('app/api/qoala-staff-report/route.ts',{'next/server':{NextResponse:{json:(data,opt)=>({data,status:opt?.status??200})}},'@/lib/google-sheets':{getSheetRanges},'@/lib/exchange-detail-store':{readExchangeState:async()=>({})},'@/lib/exchange-detail':{adjustExchangeSales:rows=>rows},'@/lib/m238-sales-sanitize':sales,'@/lib/qoala-staff-report':load('lib/qoala-staff-report.ts',{'@/lib/m238-sales-sanitize':sales})});
 const request=(from,to)=>({nextUrl:{searchParams:new URLSearchParams({from,to,provider:'qoala'})}});
 const oldEmail=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,oldKey=process.env.GOOGLE_PRIVATE_KEY;
 process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL='test';process.env.GOOGLE_PRIVATE_KEY='test';
 try{
  const jan=await route.GET(request('2027-01-01','2027-01-02'));assert.equal(jan.status,200);assert.equal(jan.data.total.deviceQty,5);assert.deepEqual(rangesRead[0],["'Data Copas'!A2:S50000","Config!H1:L120"]);
  const cross=await route.GET(request('2025-12-31','2026-01-01'));assert.equal(cross.status,200);assert.equal(cross.data.total.deviceQty,5);assert.equal(rangesRead[1].length,3);
  const bad=await route.GET(request('2027-02-30','2027-03-01'));assert.equal(bad.status,400);assert.equal(rangesRead.length,2);
 }finally{if(oldEmail===undefined)delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;else process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL=oldEmail;if(oldKey===undefined)delete process.env.GOOGLE_PRIVATE_KEY;else process.env.GOOGLE_PRIVATE_KEY=oldKey;}
});
