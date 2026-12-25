import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {act,create} from 'react-test-renderer';

const require=createRequire(import.meta.url);
const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const mobile=read('components/mobile-dashboard-app.tsx');
const code=ts.transpileModule(read('components/mobile-team-incentive.tsx'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
}).outputText;
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function component(fetcher){
 const mod={exports:{}};
 new Function('require','module','exports',code)(n=>n==='@/lib/m238-client-cache'?{swrJson:fetcher}:n==='./incentive-picture-share'?{default:()=>null,__esModule:true}:require(n),mod,mod.exports);
 return mod.exports.default;
}
const first={from:'2026-12-13',to:'2026-12-19'},second={from:'2026-11-01',to:'2026-11-30'};
const payload=(period,name)=>({...period,total:15000,rows:[{id:'fixture',name,
 incentive:{mac:0,iphone:15000,ipad:0,watch:0,accessories:0,qoala:0,total:15000},
 qty:{mac:0,iphone:1,ipad:0,watch:0,accessories:0,qoala:0},
}]});
const show=tree=>JSON.stringify(tree.toJSON());

test('Team retains prior tabs and puts Incentive after Target Bulanan',()=>{
 const team=mobile.slice(mobile.indexOf('function TeamScreen('),mobile.indexOf('function StaffDetail('));
 assert.match(team,/label:"Pencapaian".*label:"Target Bulanan".*label:"Incentive"/);
 assert.match(team,/view==="incentive"\?<MobileTeamIncentive \{\.\.\.incentiveDates\}/);
 assert.match(mobile,/incentiveDates=\{activeDates\}/);
});
test('Incentive fetches only selected range, shows estimate and staff breakdown, and hides old periods',async()=>{
 const pending=[];
 const C=component(async(url,_ttl,emit,options)=>{
  assert.equal(options.persist,false);
  pending.push({url,emit});
 });
 let tree;
 await act(async()=>{tree=create(React.createElement(C,first))});
 assert.match(show(tree),/Memuat estimasi/);
 assert.match(pending[0].url,/from=2026-12-13&to=2026-12-19/);
 await act(async()=>pending[0].emit(payload(first,'Staff Fixture Lama')));
 assert.equal(tree.root.findAllByType('details').length,1);
 assert.match(show(tree),/Staff Fixture Lama/);
 assert.match(show(tree),/bukan status pencairan/);
 await act(async()=>tree.update(React.createElement(C,second)));
 assert.doesNotMatch(show(tree),/Staff Fixture Lama/);
 await act(async()=>pending[0].emit(payload(first,'Jawaban Terlambat')));
 assert.doesNotMatch(show(tree),/Jawaban Terlambat/);
 await act(async()=>pending[1].emit(payload(second,'Staff Fixture Baru')));
 assert.match(show(tree),/Staff Fixture Baru/);
 await act(async()=>tree.unmount());
});
test('failed incentive read does not display an invented zero and can be retried',async()=>{
 let calls=0;
 const C=component(async(_url,_ttl,emit,options)=>{
  if(++calls===1)throw Error('temporary failure');
  assert.equal(options.force,true);
  emit(payload(first,'Staff Fixture'));
 });
 let tree;
 await act(async()=>{tree=create(React.createElement(C,first))});
 assert.match(show(tree),/Estimasi belum bisa dimuat/);
 assert.doesNotMatch(show(tree),/Total tim/);
 await act(async()=>tree.root.findByType('button').props.onClick());
 assert.match(show(tree),/Staff Fixture/);
 await act(async()=>tree.unmount());
});
