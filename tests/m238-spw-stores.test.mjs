import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import XLSX from 'xlsx';
const nativeRequire=createRequire(import.meta.url);
function load(path,mocks={}){
 mocks={"@/lib/exchange-detail-store":{readExchangeState:async()=>({details:[],legacy:[],history:[]})},"@/lib/exchange-detail":{adjustExchangeSales:rows=>rows,assertExchangePosSafety:()=>{},GROSS_SHEET:"Exchange Gross Sales"},"@/lib/exchange-archive-store":{readExchangeHistory:async()=>({history:[]})},"@/lib/exchange-archive":{archiveExclusions:()=>()=>false},...mocks};
 const code=ts.transpileModule(fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const module={exports:{}};new Function('require','module','exports',code)(id=>mocks[id]??nativeRequire(id),module,module.exports);return module.exports;
}
const fast=load('lib/m238-fast-sales.ts');
const stores=load('lib/spw-stores.ts',{'./m238-fast-sales':fast});
function report(amount=100,invoice='INV-1',date='18-10-2026'){
 return [[date],['12345678 / TEST STAFF'],['iPhone 18','APP001'],[amount,invoice,amount]];
}

test('M238 and M996 combine staff, keep POS source and count equal invoice numbers separately',()=>{
 const result=stores.combineSpw({M238:report(100),M996:report(200)},new Map());
 const [daily]=fast.aggregateDaily(result.rows);
 assert.equal(daily.amount,300);assert.equal(daily.qty,2);assert.equal(daily.invoices,2);assert.equal(daily.upt,1);assert.equal(daily.atv,150);
 assert.equal(daily.store,'M238');assert.deepEqual(result.rows.map(r=>r.key.split('|')[0]),['M238','M996']);
});

test('SPW quantity uses reported unit price for a genuine multi-unit row',()=>{
 const bulk=report(200);bulk[3][0]=100;
 const result=stores.combineSpw({M238:bulk,M996:[]},new Map());
 assert.equal(fast.aggregateDaily(result.rows)[0].qty,2);
});
test('replacing one snapshot preserves other POS and repeated uploads are idempotent',()=>{
 const snapshots={M238:report(100),M996:report(200)};
 snapshots.M238=report(400);
 const first=stores.combineSpw(snapshots,new Map());
 snapshots.M238=report(400);
 const second=stores.combineSpw(snapshots,new Map());
 assert.deepEqual(first,second);assert.equal(first.sources[1].amount,200);
 assert.equal(fast.aggregateDaily(first.rows)[0].amount,600);
});

test('different dates stay separate and a missing source does not create phantom sales',()=>{
 const result=stores.combineSpw({M238:report(100),M996:report(200,'INV-2','17-10-2026')},new Map());
 assert.equal(fast.aggregateDaily(result.rows).length,2);
 assert.equal(stores.combineSpw({M238:[],M996:report(200)},new Map()).rows.length,1);
});

function uploadHarness(){
 const state={snapshots:{M238:[],M996:[]},legacy:report(100),writes:[],locked:false,fail:false,failSummary:false};
 const sheet={getGoogleSheetRequestCount:()=>0,ensureSheets:async()=>{},getSheetRangesFresh:async()=>[state.snapshots.M238,state.snapshots.M996,state.legacy],getSheetRanges:async(_id,ranges)=>ranges[0].includes('CLASSIFICATION')?[[]]:[[],[]]};
 const persistence={SpwWriteError:class extends Error{},acquireSpwLock:async()=>{assert.equal(state.locked,false);state.locked=true;return "qa-owner"},releaseSpwLock:async(_credentials,owner)=>{assert.equal(owner,"qa-owner");state.locked=false},replaceSpwRanges:async(_c,writes,owner)=>{if(state.fail)throw new Error('simulated write failure');state.writes.push(writes);for(const store of ['M238','M996'])state.snapshots[store]=writes.find(w=>w.title===`SPW ${store}`).values;state.legacy=writes.find(w=>w.title==='SPW').values;assert.equal(owner,"qa-owner");state.locked=false}};
 const route=load('app/api/upload-spw/route.ts',{'next/server':{NextResponse:{json:(body,options={})=>({body,status:options.status??200})}},'@/lib/google-sheets':sheet,'@/lib/spw-stores':stores,'@/lib/spw-store':persistence,'@/lib/spw-upload':load('lib/spw-upload.ts'),'@/lib/m238-fast-sales':fast,'@/lib/m238-daily-summary-cache':{buildSummaryFromFastSales:async()=>[],prepareDailySummaryReplacement:async()=>{if(state.failSummary)throw Error("summary unavailable");return {replacements:[{title:"DAILY SUMMARY CACHE",startRow:1,width:28,values:[[1]]},{title:"DAILY SUMMARY CACHE INDEX",startRow:1,width:5,values:[[1]]}],rows:[]}},rememberDailySummaryReplacement:()=>{}}});
 return{state,send:async(store,rows,reviewId,bookType='xlsx')=>{
  const workbook=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(rows),'Sales');
  const file=XLSX.write(workbook,{bookType,type:'buffer'});
  const form=new FormData();form.set('store',store);form.set('file',new File([file],bookType==='biff8'?'sales.xls':'sales.xlsx'));
  if(reviewId)form.set('spwReviewId',reviewId);
  return route.POST({formData:async()=>form});
 }};
}
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL='test@example.com';process.env.GOOGLE_PRIVATE_KEY='test';

test('upload migrates existing M238 before first M996 upload and subsequent replacements keep both stores',async()=>{
 const h=uploadHarness();
 let res=await h.send('M996',report(200));assert.equal(res.status,200);assert.equal(res.body.combinedAmount,300);assert.equal(h.state.locked,false);
 res=await h.send('M996',report(300));assert.equal(res.body.combinedAmount,400);
 res=await h.send('M238',report(400));assert.equal(res.body.combinedAmount,700);assert.equal(res.body.combinedRows,2);
});

test('invalid source and failed writes preserve existing snapshots and release upload lock',async()=>{
 const h=uploadHarness();let res=await h.send('M132',report());assert.equal(res.status,400);assert.equal(h.state.writes.length,0);
 h.state.fail=true;res=await h.send('M996',report());assert.equal(res.status,500);assert.equal(h.state.writes.length,0);assert.equal(h.state.locked,false);
});

test('empty upload after clear does not restore a previous snapshot',async()=>{
 const h=uploadHarness();h.state.legacy=[];
 const res=await h.send('M996',report(200));assert.equal(res.body.combinedAmount,200);assert.equal(h.state.snapshots.M238.length,0);
});

test('atomic replacement clears trailing rows and grows new sheets before writing',async()=>{
 const calls=[],owner=`${Date.now()}:ef8f86f1-f890-450b-9832-d84cce16bf3e`;const store=load('lib/spw-store.ts',{'./m238-lock-diagnostics':load('lib/m238-lock-diagnostics.ts'),'./google-sheets':{sheetReadRequest:async(_id,suffix)=>{calls.push({suffix});return{ok:true,json:async()=>({sheets:[{properties:{title:'SPW M996',sheetId:2,gridProperties:{rowCount:2,columnCount:3}}}],developerMetadata:[{metadataId:238996018,metadataKey:'m238_m996_spw_lock',metadataValue:owner}]})}},sheetRequestOnce:async(_id,suffix,_e,_k,init)=>{calls.push({suffix,init});return{ok:true}}}});
 await store.replaceSpwRanges({email:'a',key:'b'},[{title:'SPW M996',startRow:1,width:3,values:report(200)}],owner);
 const {requests}=JSON.parse(calls[1].init.body);
 assert.equal(requests[0].appendDimension.length,3);
 assert.equal(requests[1].updateCells.range.endRowIndex,5);
 assert.equal(requests[1].updateCells.fields,'userEnteredValue');
 assert.equal(requests[1].updateCells.rows[3].values[2].userEnteredValue.numberValue,200);
});

function cumulative(count,date='12-12-2026'){
 return [[date],['12345678 / TEST STAFF'],['iPhone 18','APP001'],
  ...Array.from({length:count},(_,i)=>[1000,`INV-${i}`,1000])];
}
test('cumulative XLS snapshots update once; older export warns, writes nothing, and leaves the other POS intact',async()=>{
 const h=uploadHarness();h.state.legacy=[];
 assert.equal((await h.send('M996',report(200,'INV-0','12-12-2026'))).status,200);
 for(const count of [94,131,153,153]){
  const result=await h.send('M238',cumulative(count),null,'biff8');
  assert.equal(result.status,200);
  assert.equal(result.body.combinedAmount,count*1000+200);
 }
 const writes=h.state.writes.length;
 const old=await h.send('M238',cumulative(131),null,'biff8');
 assert.equal(old.status,409);assert.deepEqual(old.body.review.active,{count:153,qty:153,amount:153000});
 assert.deepEqual(old.body.review.upload,{count:131,qty:131,amount:131000});
 assert.equal(h.state.writes.length,writes);assert.equal(h.state.locked,false);
 assert.equal(h.state.snapshots.M238.length,156);assert.equal(h.state.snapshots.M996.length,4);
 const correction=await h.send('M238',cumulative(131),old.body.review.id,'biff8');
 assert.equal(correction.status,200);assert.equal(correction.body.combinedAmount,131200);
 assert.equal(h.state.writes.length,writes+1);
});
test('review must be renewed if active snapshot changes before confirming',async()=>{
 const h=uploadHarness();
 await h.send('M238',cumulative(3));
 const old=await h.send('M238',cumulative(2));
 await h.send('M238',cumulative(4));
 const changed=await h.send('M238',cumulative(2),old.body.review.id);
 assert.equal(changed.status,409);assert.notEqual(changed.body.review.id,old.body.review.id);
 assert.equal(h.state.writes.length,2);
 assert.equal(h.state.locked,false);
});
test('same invoice and article occurrences count separately; different date and real changed amount are not stale subsets',()=>{
 const before=cumulative(2);before.push(before[3]);
 assert.deepEqual(stores.checkSpwSnapshot(before,cumulative(2),'M238')?.active,{count:3,qty:3,amount:3000});
 assert.equal(stores.checkSpwSnapshot(before,cumulative(2,'13-12-2026'),'M238'),null);
 assert.equal(stores.checkSpwSnapshot(before,[...cumulative(1),[2000,'INV-1',2000]],'M238'),null);
});

test('upload includes both summary ranges in the same commit, and summary preparation failure preserves active data',async()=>{
 const h=uploadHarness();
 const first=await h.send('M238',report(100));
 assert.equal(first.status,200);
 const written=h.state.writes[0];
 assert.ok(written.some(w=>w.title==='DAILY SUMMARY CACHE'));
 assert.ok(written.some(w=>w.title==='DAILY SUMMARY CACHE INDEX'));
 const before=structuredClone(h.state.snapshots);
 h.state.failSummary=true;
 const second=await h.send('M238',report(200));
 assert.equal(second.status,500);
 assert.deepEqual(h.state.snapshots,before);
 assert.equal(h.state.writes.length,1);
 assert.equal(h.state.locked,false);
});

test("SPW upload reports voucher separately and does not include any voucher line in sales cache",async()=>{
 const h=uploadHarness();h.state.legacy=[];
 const rows=report(200).concat([["MAP VOUCHER 100,000","ZZZMAPTVCR1"],[100000,"V-1",5000000],[100000,"V-2",2000000],["iPhone 18","APP002"],[300,"INV-2",300]]);
 const result=await h.send("M238",rows);assert.equal(result.status,200);assert.equal(result.body.combinedAmount,500);assert.equal(result.body.uploadedSalesAmount,500);assert.equal(result.body.uploadedVoucherAmount,7000000);assert.equal(result.body.uploadedVoucherCount,2);assert.equal(result.body.voucherAmount,7000000);
 const normalized=h.state.writes[0].find(r=>r.title==="SALES DASHBOARD DATA").values;
 assert.deepEqual(normalized.map(r=>r[4]),["APP001","APP002"]);
 assert.equal(normalized.reduce((s,r)=>s+r[8],0),500);
});

test("Vercel preview simulates SPW voucher notice without locking or writing live sheets",async()=>{
 const h=uploadHarness(),old=process.env.VERCEL_ENV;process.env.VERCEL_ENV="preview";
 try{const result=await h.send("M238",report(200).concat([["MAP VOUCHER 100,000","ZZZMAPTVCR1"],[100000,"V-1",5000000]]));
 assert.equal(result.status,200);assert.equal(result.body.previewOnly,true);assert.equal(result.body.uploadedSalesAmount,200);assert.equal(result.body.uploadedVoucherAmount,5000000);assert.equal(h.state.writes.length,0);assert.equal(h.state.locked,false);
 }finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old}
});
