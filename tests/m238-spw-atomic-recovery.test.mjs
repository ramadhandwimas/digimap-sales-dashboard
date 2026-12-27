import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const req=createRequire(import.meta.url);
function load(path,mocks={}){
 const code=ts.transpileModule(fs.readFileSync(new URL('../'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};new Function('require','module','exports','setTimeout',code)(id=>id in mocks?mocks[id]:req(id),m,m.exports,(fn)=>queueMicrotask(fn));return m.exports;
}
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL='fixture';
process.env.GOOGLE_PRIVATE_KEY='fixture';
process.env.VERCEL_ENV='production';
const d=load('lib/m238-lock-diagnostics.ts');
function harness({initialLock=null,releaseStatuses=[],writeStatuses=[],acquireStatuses=[],failSummary=false,lostCommitResponse=false,lostAcquireResponse=false,lostRecoveryResponse=false,competingOwner=null,metadataReadStatus=200}={}){
 const titles=['SPW','SPW M238','SPW M996','SALES DASHBOARD DATA','DAILY SALES CACHE','DAILY SUMMARY CACHE','DAILY SUMMARY CACHE INDEX','Data Copas','No Exchange','Config','Schedule','SOH'];
 const fixture=Object.fromEntries(titles.map(t=>[t,[['header'],['existing data']]]));
 let lock=initialLock, mutations=[],calls=[], summaryRows=[['M238',2026,12,'2026-12','2026-12-23',100,...Array(20).fill(0),'2026-12-24T00:00:00Z','CUT_OFF'],['M238',2026,12,'2026-12','2026-12-24',200,...Array(20).fill(0),'2026-12-24T00:00:00Z','SPW']];
 fixture['DAILY SUMMARY CACHE']=[['header'],...summaryRows];
 const json=(x,s=200)=>Response.json(x,{status:s});
 const lockMeta=()=>({metadataId:238996018,metadataKey:'m238_m996_spw_lock',metadataValue:lock,location:{spreadsheet:true},visibility:'DOCUMENT'});
 const sheets={
 getGoogleSheetRequestCount:()=>0,
 ensureSheets:async()=>{},
 getSheetRanges:async()=>[summaryRows],
 getSheetRangesFresh:async()=>{if(failSummary)throw Error('simulated 429 during summary preparation');return [fixture['DAILY SUMMARY CACHE'].slice(1)]},
 batchClearRanges:async()=>{throw Error('non-atomic clear forbidden')},
 batchWriteRanges:async()=>{throw Error('non-atomic write forbidden')},
 sheetReadRequest:async(_id,suffix)=>suffix.includes('fields=')?json({sheets:titles.map((title,i)=>({properties:{title,sheetId:i+1,gridProperties:{rowCount:100,columnCount:30}}})),developerMetadata:lock?[lockMeta()]:[]}):metadataReadStatus!==200?json({},metadataReadStatus):lock?json(lockMeta()):json({},404),
 sheetRequestOnce:async(_id,suffix,_e,_k,init)=>{
 if(!init?.body)return json({sheets:titles.map((title,i)=>({properties:{title,sheetId:i+1,gridProperties:{rowCount:100,columnCount:30}}}))});
 const {requests}=JSON.parse(init.body);calls.push(requests);
 if(requests[0].createDeveloperMetadata){const status=acquireStatuses.shift()??200;if(status!==200)return json({},status);if(lock)return json({},400);lock=requests[0].createDeveloperMetadata.developerMetadata.metadataValue;if(lostAcquireResponse)throw Error("lost acquire response");return json({});}
 if(requests[0].deleteDeveloperMetadata&&requests[1]?.createDeveloperMetadata){
   if(competingOwner)lock=competingOwner;
   const expected=requests[0].deleteDeveloperMetadata.dataFilter.developerMetadataLookup.metadataValue;
   const next=requests[1].createDeveloperMetadata.developerMetadata.metadataValue;
   // Atomic compare-and-acquire: failure must leave competing lock intact.
   if(lock&&lock!==expected)return json({},400);
   lock=next;if(lostRecoveryResponse)throw Error('lost recovery response');return json({});
 }
 if(requests[0].deleteDeveloperMetadata){const status=releaseStatuses.shift()??200;if(status!==200)return json({},status);const owner=requests[0].deleteDeveloperMetadata.dataFilter.developerMetadataLookup.metadataValue;if(owner===lock)lock=null;return json({});}
 const status=writeStatuses.shift()??200;if(status!==200)return json({},status);
 // Model Google's all-or-nothing batch including exact-owner release.
 assert.equal(requests.at(-1).deleteDeveloperMetadata.dataFilter.developerMetadataLookup.metadataKey,'m238_m996_spw_lock');
 assert.equal(requests.at(-1).deleteDeveloperMetadata.dataFilter.developerMetadataLookup.metadataValue,lock);
 for(const {updateCells} of requests){if(!updateCells)continue;const {range,rows}=updateCells,title=titles[range.sheetId-1];fixture[title]=fixture[title].slice(0,range.startRowIndex).concat(rows.map(r=>r.values.map(v=>Object.values(v.userEnteredValue||{})[0]??'')));mutations.push(title);}
 lock=null;
 if(lostCommitResponse)throw Error('lost successful commit response');
 return json({});
 }};
 const store=load('lib/spw-store.ts',{'./google-sheets':sheets,'./m238-lock-diagnostics':d});
 const summary=load('lib/m238-daily-summary-cache.ts',{'./exchange-detail-store':{},'./exchange-detail':{},'@/lib/google-sheets':sheets,'@/lib/m238-fast-sales':{},'./spw-store':store});
 const route=load('app/api/data-tools/route.ts',{'next/server':{NextResponse:{json:(body,options={})=>({body,status:options.status??200})}},'@/lib/google-sheets':sheets,'@/lib/spw-store':store,'@/lib/m238-fast-sales':{cacheHeaders:[],normalizedHeaders:[]},'@/lib/m238-fast-soh':{sohFastHeaders:[]},'@/lib/m238-daily-summary-cache':summary,'@/lib/auth-session':{SESSION_COOKIE:'session',verifySessionToken:()=>({nik:'fixture'})},'@/lib/spv-access':{isStoreClearOperator:async()=>true}});
 const clear=()=>route.POST({cookies:{get:()=>({value:'fixture'})},headers:{get:()=>null},nextUrl:new URL('https://m238.netlify.app/api/data-tools'),json:async()=>({action:'clear-spw'})});
 return {clear,store,summary,fixture,mutations,calls,get lock(){return lock},get summaryRows(){return fixture['DAILY SUMMARY CACHE'].slice(1)}};
}
test('clear normal path: clears only active data, preserves historical and other tabs, releases lock',async()=>{
 const h=harness(),res=await h.clear();
 assert.equal(res.status,200);assert.equal(h.lock,null);
 assert.deepEqual(h.fixture.SPW,[]);
 for(const t of ['SPW M238','SPW M996','SALES DASHBOARD DATA'])assert.deepEqual(h.fixture[t],[['header']]);
 for(const t of ['Data Copas','No Exchange','Config','Schedule','SOH'])assert.deepEqual(h.fixture[t],[['header'],['existing data']]);
 assert.equal(h.summaryRows.length,1);assert.equal(h.summaryRows[0][27],'CUT_OFF');
 assert.equal(h.fixture['DAILY SALES CACHE'][1][25],'CLEARED');
});
test('stale lock prevents all clear mutations',async()=>{const h=harness({initialLock:(Date.now()-3600000)+':old'});const res=await h.clear();assert.equal(res.status,409);assert.match(res.body.error,/belum terverifikasi/);assert.deepEqual(h.mutations,[]);});
const realOwner=(age=0)=>`${Date.now()-age}:ef8f86f1-f890-450b-9832-d84cce16bf3e`;
test('expired exact production lock is reclaimed without touching sales data until explicit write',async()=>{
 const old=realOwner(3600000),h=harness({initialLock:old}),before=structuredClone(h.fixture);
 const owner=await h.store.acquireSpwLock({email:'fixture',key:'fixture'});assert.equal(h.lock,owner);assert.notEqual(owner,old);assert.deepEqual(h.fixture,before);
 assert.deepEqual(h.calls[1][0].deleteDeveloperMetadata.dataFilter.developerMetadataLookup,{metadataId:238996018,metadataKey:'m238_m996_spw_lock',metadataValue:old});assert.equal(h.calls[1][1].createDeveloperMetadata.developerMetadata.metadataValue,owner);
 await h.store.releaseSpwLock({email:'fixture',key:'fixture'},owner);assert.equal(h.lock,null);assert.deepEqual(h.fixture,before);
});
test('only tagged Vercel owners are recoverable after fifteen minutes; legacy waits thirty',async()=>{
 const legacy=realOwner(16*60_000),blocked=harness({initialLock:legacy});await assert.rejects(()=>blocked.store.acquireSpwLock({email:'fixture',key:'fixture'}),/belum terverifikasi/);assert.equal(blocked.lock,legacy);
 const tagged=harness({initialLock:legacy+':vercel'});const owner=await tagged.store.acquireSpwLock({email:'fixture',key:'fixture'});assert.equal(tagged.lock,owner);assert.match(owner,/:vercel$/);assert.deepEqual(tagged.mutations,[]);
});
test('competing new owner blocks recovery atomically and retains all cells',async()=>{
 const newer=realOwner(),h=harness({initialLock:realOwner(3600000),competingOwner:newer}),before=structuredClone(h.fixture);
 await assert.rejects(()=>h.store.acquireSpwLock({email:'fixture',key:'fixture'}),/sedang diproses/);assert.equal(h.lock,newer);assert.deepEqual(h.fixture,before);assert.equal(h.calls.length,2);
});
test('lost recovery acknowledgement is accepted only after exact owner readback',async()=>{
 const h=harness({initialLock:realOwner(3600000),lostRecoveryResponse:true});const owner=await h.store.acquireSpwLock({email:'fixture',key:'fixture'});assert.equal(h.lock,owner);assert.equal(h.calls.length,2);assert.deepEqual(h.mutations,[]);
});
test('unverifiable metadata does not authorize recovery or sales mutation',async()=>{
 const old=realOwner(3600000),h=harness({initialLock:old,metadataReadStatus:503});await assert.rejects(()=>h.store.acquireSpwLock({email:'fixture',key:'fixture'}));assert.equal(h.lock,old);assert.equal(h.calls.length,1);assert.deepEqual(h.mutations,[]);
});
test('valid fresh lock and future token are never recovered',async()=>{
 for(const old of [realOwner(1000),realOwner(-60000)]){const h=harness({initialLock:old});await assert.rejects(()=>h.store.acquireSpwLock({email:'fixture',key:'fixture'}));assert.equal(h.lock,old);assert.equal(h.calls.length,1);}
});
test('expired lock outside Vercel production stays read-only',async()=>{
 const saved=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';try{const old=realOwner(3600000),h=harness({initialLock:old});await assert.rejects(()=>h.store.acquireSpwLock({email:'fixture',key:'fixture'}),/belum terverifikasi/);assert.equal(h.lock,old);assert.deepEqual(h.mutations,[]);}finally{process.env.VERCEL_ENV=saved;}
});
test('stale or wrong writer cannot replace SPW or caches',async()=>{
 for(const owner of [realOwner(6*60_000),realOwner(1000)]){const h=harness({initialLock:realOwner()});const before=structuredClone(h.fixture);await assert.rejects(()=>h.store.replaceSpwRanges({email:'fixture',key:'fixture'},[{title:'SPW',startRow:0,width:3,values:[]}],owner),/kedaluwarsa/);assert.equal(h.calls.length,0);assert.deepEqual(h.fixture,before);}
});
test('concurrent fresh lock blocks old clear without mutation',async()=>{const h=harness({initialLock:Date.now()+':active'});const res=await h.clear();assert.equal(res.status,409);assert.match(res.body.error,/sedang diproses/);assert.deepEqual(h.mutations,[]);});
test('ambiguous write HTTP 503 preserves lock and does not proceed to clearing summary',async()=>{const h=harness({writeStatuses:[503]});const res=await h.clear();assert.equal(res.status,503);assert.ok(h.lock);assert.deepEqual(h.mutations,[]);});
test('quota on atomic commit retries identical batch; successful commit has no separate unlock request',async()=>{
 const h=harness({writeStatuses:[429,429,200],releaseStatuses:[429]});const res=await h.clear();
 assert.equal(res.status,200);assert.equal(h.lock,null);assert.equal(h.fixture.SPW.length,0);assert.equal(h.summaryRows.length,1);
 assert.equal(h.calls.length,4);assert.deepEqual(h.calls[1],h.calls[2]);assert.deepEqual(h.calls[2],h.calls[3]);
});
test('summary preparation failure leaves all active and historical data unchanged; release retries quota',async()=>{
 const h=harness({failSummary:true,releaseStatuses:[429,200]});const before=structuredClone(h.fixture);const res=await h.clear();
 assert.equal(res.status,500);assert.deepEqual(h.fixture,before);assert.equal(h.lock,null);assert.deepEqual(h.mutations,[]);
 assert.equal(h.calls.length,3);assert.deepEqual(h.calls[1],h.calls[2]);
});
test('success response lost after atomic commit never replays data and cannot strand lock',async()=>{
 const h=harness({lostCommitResponse:true});const res=await h.clear();
 assert.equal(res.status,503);assert.equal(h.calls.length,2);assert.equal(h.lock,null);assert.equal(h.fixture.SPW.length,0);assert.equal(h.summaryRows[0][27],'CUT_OFF');
});
test('acquire quota retry and lost acquire acknowledgement are resolved using exact owner only',async()=>{
 const h=harness({acquireStatuses:[429,200],lostAcquireResponse:true});const res=await h.clear();
 assert.equal(res.status,200);assert.equal(h.lock,null);assert.deepEqual(h.calls[0],h.calls[1]);assert.equal(h.calls.length,3);
});
test('sustained explicit write quota rejection never clears or replays an uncertain write; lock released',async()=>{
 const h=harness({writeStatuses:[429,429,429,429]});const before=structuredClone(h.fixture);const res=await h.clear();
 assert.equal(res.status,503);assert.equal(h.lock,null);assert.deepEqual(h.fixture,before);
 assert.equal(h.calls.length,6);
});
test('standalone summary refresh uses shared lock and atomic index replacement',async()=>{
 const h=harness();const before=structuredClone(h.fixture.SPW);
 await h.summary.clearActiveSpwSummaryRows({email:'fixture',key:'fixture'});
 assert.deepEqual(h.fixture.SPW,before);assert.equal(h.lock,null);assert.equal(h.summaryRows.length,1);assert.equal(h.summaryRows[0][27],'CUT_OFF');
 assert.equal(h.calls.length,2);assert.equal(h.calls[1].length,3);
});
