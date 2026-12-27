import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(path,mocks={}){
 const code=ts.transpileModule(fs.readFileSync(new URL('../'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const loaded={exports:{}};new Function('require','module','exports',code)(id=>mocks[id]??require(id),loaded,loaded.exports);return loaded.exports;
}
const invoices=load('lib/copas-invoices.ts'),fast=load('lib/m238-fast-sales.ts');
const model=load('lib/copas-voucher-cleanup.ts',{'./copas-invoices':invoices,'./m238-fast-sales':fast});
const row=(article='ZZZMAPLVCR01',date='2026-12-04',store='M238',amount=500000,description='Voucher MAP')=>[date,'123','Staff','INV001',article,description,'',1,amount,'','','','','','','M238'===store?'M238':store,'Digimap','FORMULA'];
const sample=[row(),row('APP001','2026-12-04','M238',15000000,'iPhone with voucher promo'),row('ZZZMAPTVCR01','2026-12-04','M238',-200000),row('ZZZMAPLVCR01','2026-11-04'),row('ZZZMAPLVCR01','2026-12-04','M996'),row('VOUCHERUNKNOWN','2026-12-04','M238',500000),[]];
const owner='1798330000000:12345678-1234-1234-1234-123456789abc';
const snapshot={sheet:{sheetId:12,title:'Data Copas',gridProperties:{rowCount:1000,columnCount:26}},sheets:[{sheetId:12}],rows:sample,history:[]};
class CopasInvoiceError extends Error{constructor(message,status=500,safeToUnlock=true){super(message);this.status=status;this.safeToUnlock=safeToUnlock}}
const shared={COPAS_ID:'test',CopasInvoiceError,unlock:o=>({deleteDeveloperMetadata:{dataFilter:{developerMetadataLookup:{metadataValue:o}}}})};
const store=load('lib/copas-voucher-store.ts',{'./copas-invoice-store':shared,'./copas-voucher-cleanup':model,'./google-sheets':{}});
test('only known SAP voucher lines in selected M238 month are removable; mixed invoice product, other month and M996 survive',()=>{
 const p=model.planCopasVoucherCleanup(sample,'2026-12');
 assert.equal(p.count,2);assert.equal(p.amount,300000);assert.equal(p.uncertainCount,2);assert.deepEqual(p.items.map(x=>x.row),[2,4]);
 assert.equal(model.publicVoucherPlan(p,false).items[0].values,undefined);
 assert.equal(model.planCopasVoucherCleanup(sample,'2026-11').count,1);
 assert.throws(()=>model.planCopasVoucherCleanup(sample,'2026-99'));
});
test('atomic batch archives exact values then clears voucher cells only, without row shifts, formula or other product updates',()=>{
 const p=model.planCopasVoucherCleanup(sample,'2026-12'),batch=store.buildVoucherRemoval(snapshot,p,owner,'SPV','op','now');
 const arch=batch.find(r=>r.addSheet).addSheet.properties;assert.equal(arch.title,'Data Copas Voucher Archive');
 const saved=batch.find(r=>r.updateCells?.range.sheetId===arch.sheetId&&r.updateCells.range.startRowIndex===1).updateCells.rows;
 assert.equal(saved.length,2);assert.deepEqual(saved[0].values.slice(4).map(c=>c.userEnteredValue.stringValue??c.userEnteredValue.numberValue),sample[0].slice(0,17));
 const cleared=batch.filter(r=>r.updateCells?.range.sheetId===12);
 assert.deepEqual(cleared.map(r=>r.updateCells.range.startRowIndex),[1,3]);
 for(const {updateCells} of cleared){assert.equal(updateCells.range.startColumnIndex,0);assert.equal(updateCells.range.endColumnIndex,17);assert.equal(updateCells.fields,'userEnteredValue');assert.equal(updateCells.rows[0].values.length,17);assert.ok(updateCells.rows[0].values.every(c=>Object.keys(c).length===0))}
 assert.ok(!batch.some(r=>r.deleteRange||r.deleteDimension));assert.equal(batch.at(-1).deleteDeveloperMetadata.dataFilter.developerMetadataLookup.metadataValue,owner);
 const after=structuredClone(sample);for(const {updateCells} of cleared)after[updateCells.range.startRowIndex-1].splice(0,17,...Array(17).fill(''));
 assert.deepEqual(after[1],sample[1]);assert.deepEqual(after[3],sample[3]);assert.deepEqual(after[4],sample[4]);assert.equal(after[0][17],'FORMULA');
 assert.equal(model.planCopasVoucherCleanup(after,'2026-12').count,0);
});
test('stale check or tampered plan cannot clear a different row',()=>{
 const p=model.planCopasVoucherCleanup(sample,'2026-12'),changed=structuredClone(sample);changed[0][8]=600000;
 assert.throws(()=>store.buildVoucherRemoval({...snapshot,rows:changed},p,owner,'SPV','op','now'),/berubah/);
 const batch=store.buildVoucherRemoval(snapshot,{...p,items:[{row:3}]},owner,'SPV','op','now');
 assert.deepEqual(batch.filter(r=>r.updateCells?.range.sheetId===12).map(r=>r.updateCells.range.startRowIndex),[1,3]);
});
test('ambiguous mutation response never retries or unlocks; denied batch is safe to unlock',async()=>{
 for(const status of [403,408,503]){
  let calls=0;const s=load('lib/copas-voucher-store.ts',{'./copas-invoice-store':shared,'./copas-voucher-cleanup':model,'./google-sheets':{sheetRequestOnce:async()=>{calls++;return {status,ok:false}}}});
  await assert.rejects(s.removeCopasVouchers({},snapshot,model.planCopasVoucherCleanup(sample,'2026-12'),owner,'SPV'),e=>e.safeToUnlock===(status===403));assert.equal(calls,1);
 }
});
test('route requires signed SPV, explicit confirmation, production, fresh plan and shared lock',async()=>{
 const saved={...process.env};process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL='test';process.env.GOOGLE_PRIVATE_KEY='test';
 const calls=[],route=load('app/api/copas-vouchers/route.ts',{
  'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status??200})}},
  '@/lib/auth-session':{SESSION_COOKIE:'session',verifySessionToken:t=>t==='spv'?{nik:'123',name:'SPV',isSpv:true}:t==='staff'?{nik:'124',name:'Staff'}:null},
  '@/lib/copas-invoice-store':{...shared,acquireCopasLock:async()=>{calls.push('lock');return owner},releaseCopasLock:async(_,o)=>calls.push('unlock:'+o)},
  '@/lib/copas-voucher-cleanup':model,
  '@/lib/copas-voucher-store':{readVoucherSnapshot:async()=>{calls.push('read');return snapshot},removeCopasVouchers:async()=>{calls.push('delete');return {operationId:'op'}}},
  '@/lib/m238-daily-summary-cache':{refreshDailySummaryPeriods:async()=>calls.push('refresh')}
 });
 const post=(body,token='spv',origin='https://test')=>route.POST({cookies:{get:()=>({value:token})},headers:new Headers({origin}),nextUrl:new URL('https://test/api'),json:async()=>({period:'2026-12',...body})});
 try{
  process.env.VERCEL_ENV='preview';
  assert.equal((await post({action:'check'},'invalid')).status,401);
  assert.equal((await post({action:'check'},'staff')).status,403);
  assert.equal((await post({action:'check'},'spv','https://other')).status,403);
  assert.equal((await post({action:'delete',confirm:true,planId:'x'})).status,403);assert.deepEqual(calls,[]);
  const review=await post({action:'check'});assert.equal(review.body.canApply,false);assert.deepEqual(calls,['read']);calls.length=0;
  process.env.VERCEL_ENV='production';
  assert.equal((await post({action:'delete',planId:review.body.planId})).status,400);assert.deepEqual(calls,[]);
  assert.equal((await post({action:'delete',confirm:true,planId:'wrong'})).status,409);assert.deepEqual(calls,['lock','read','unlock:'+owner]);calls.length=0;
  assert.equal((await post({action:'delete',confirm:true,planId:review.body.planId})).status,200);assert.deepEqual(calls,['lock','read','delete','refresh']);
 }finally{for(const key of ['GOOGLE_SERVICE_ACCOUNT_EMAIL','GOOGLE_PRIVATE_KEY','VERCEL_ENV']){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key]}}
});
test('mobile voucher demo keeps check, details, cancel and confirmed simulation separate, no real request',async()=>{
 const React=require('react'),{act,create}=require('react-test-renderer');
 const code=ts.transpileModule(fs.readFileSync(new URL('../components/copas-voucher-cleanup.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const loaded={exports:{}};new Function('require','module','exports',code)(require,loaded,loaded.exports);
 const beforeFetch=globalThis.fetch,beforeAct=globalThis.IS_REACT_ACT_ENVIRONMENT;globalThis.IS_REACT_ACT_ENVIRONMENT=true;let fetches=0;
 globalThis.fetch=async()=>{fetches++;throw Error('Demo must not fetch')};
 const rendered=node=>typeof node==='string'?node:Array.isArray(node)?node.map(rendered).join(''):node?.children?rendered(node.children):'';
 let view;
 const click=async label=>act(async()=>{view.root.findAllByType('button').find(b=>rendered(b).includes(label)).props.onClick();await new Promise(r=>setImmediate(r))});
 try{
  await act(async()=>{view=create(React.createElement(loaded.exports.default,{demo:true}))});
  await click('Cek Voucher');assert.match(rendered(view.toJSON()),/3 baris voucher/);
  await click('Hapus Voucher');assert.match(rendered(view.toJSON()),/Hapus 3 baris voucher/);
  await click('Batal');assert.match(rendered(view.toJSON()),/3 baris voucher/);
  await click('Hapus Voucher');await click('Simulasi Hapus');assert.match(rendered(view.toJSON()),/Data toko tidak diubah/);
  await click('Cek Voucher');assert.match(rendered(view.toJSON()),/0 baris voucher/);assert.equal(fetches,0);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=beforeFetch;globalThis.IS_REACT_ACT_ENVIRONMENT=beforeAct}
});
