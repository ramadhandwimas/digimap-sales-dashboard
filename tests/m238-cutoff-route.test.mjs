import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";

const nodeRequire=createRequire(import.meta.url);
const source=fs.readFileSync(new URL("../app/api/data-upload-ops/route.ts",import.meta.url),"utf8");
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
const copasSource=fs.readFileSync(new URL("../lib/copas-invoices.ts",import.meta.url),"utf8");
const copasCode=ts.transpileModule(copasSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const copasLoaded={exports:{}};new Function("require","module","exports",copasCode)(nodeRequire,copasLoaded,copasLoaded.exports);


const loadLib=(path,mocks={})=>{const m={exports:{}};new Function("require","module","exports",ts.transpileModule(fs.readFileSync(new URL(`../${path}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>mocks[id]??nodeRequire(id),m,m.exports);return m.exports};
const cutoffSource=loadLib("lib/m238-cutoff-source.ts",{"./m238-fast-sales":loadLib("lib/m238-fast-sales.ts"),"./m238-week-periods":loadLib("lib/m238-week-periods.ts"),"./copas-invoices":copasLoaded.exports});
function sale({date="30-09-2026",id="25011589",name="Rifo Arvian Ario",invoice="INV-1",article="APP001",description="iPhone",qty=1,amount=1000000}={}){
 return [date,id,name,invoice,article,description,"",qty,amount,"IPHONE","APPLE","APPLE","DEVICES","","Week 13 Q4","M238","Digimap"];
}

function loadRoute(state){
 const sandboxExports={exports:{}};
 const next={NextResponse:{json:(body,init={})=>({body,status:init.status??200,headers:init.headers??{},json:async()=>body})}};
 const metadata=[{title:"Data Copas Exchange Log"},{title:"Data Copas",sheetId:11,gridProperties:{rowCount:100,columnCount:26}}];
 const header=["Date","Sales ID","Sales Name","Invoice","SAP Article","SAP Description","Type","Qty","Amount","Product Category","Brand Name","Core Product","Product Scheme","Vendor","Week","Store","Concept"];
 const sheets={
  getSheetRangesFresh:async(id)=>id==="fixture-spw"?[state.normalized??[],state.spw238??[],state.spw996??[]]:[state.source,[state.badHeader?[]:header,...state.destination],state.master],
  getSheetRanges:async()=>[[],[]],
  batchWriteRanges:async()=>{},
  clearAndWrite:async()=>{},
 };
 const summary={buildSummaryFromRawValues:async rows=>{state.summaryRows=rows;return []},refreshDailySummaryPeriods:async()=>{},upsertDailySummaryRows:async()=>{}};
 const repair={buildDataCopasRepairWrites:()=>[],planDataCopasRepair:()=>({checkedRows:0,rowsWithNA:0,naRepairRows:0,vendorRows:0,candidates:state.repairCandidates||[],changedCells:0,unresolvedNARows:0,issues:[]})};
 const customRequire=(id)=>{
  if(id==="@/lib/m238-sales-source-cache")return{clearCachedSalesSource:()=>{}};
  if(id==="@/lib/m238-cutoff-source")return cutoffSource;
  if(id==="@/lib/spw-store")return{SPW_MASTER_ID:"fixture-spw",SpwWriteError:class extends Error{},acquireSpwLock:async()=>"spw-lock",releaseSpwLock:async()=>{state.spwReleased=true}};
  if(id==="@/lib/exchange-detail")return {GROSS_SHEET:"Exchange Gross Sales"};
  if(id==="@/lib/exchange-archive-store")return {readExchangeHistory:async()=>({history:state.exchangeHistory||[],sheets:metadata})};
  if(id==="@/lib/exchange-archive")return {archiveExclusions:history=>(date,invoice)=>history.some(r=>r[0]===date.slice(0,7)&&r[1]===invoice)};
  if(id==="@/lib/copas-invoices")return copasLoaded.exports;
  if(id==="@/lib/copas-invoice-store")return{CopasInvoiceError:class extends Error{},commitCutoffRows:async (credentials,plan)=>{assert.equal(plan.existingRows,state.destination.length);assert.equal(plan.owner,"lock");state.appended.push([credentials,plan.sheet.title,plan.values]);state.released=true},readRemovedInvoiceFingerprints:async(_credentials,sheetMetadata)=>{assert.equal(sheetMetadata,metadata);if(state.historyError)throw state.historyError;return state.removed||[]},acquireCopasLock:async()=>"lock",releaseCopasLock:async()=>{state.released=true}};
  if(id==="next/server")return next;
  if(id==="@/lib/google-sheets")return sheets;
  if(id==="@/lib/m238-daily-summary-cache")return summary;
  if(id==="@/lib/data-copas-repair")return repair;
  return nodeRequire(id);
 };
 const oldEmail=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,oldKey=process.env.GOOGLE_PRIVATE_KEY;
 process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="test@example.com";
 process.env.GOOGLE_PRIVATE_KEY="test-key";
 new Function("require","module","exports",code)(customRequire,sandboxExports,sandboxExports.exports);
 const restore=()=>{if(oldEmail===undefined)delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;else process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL=oldEmail;if(oldKey===undefined)delete process.env.GOOGLE_PRIVATE_KEY;else process.env.GOOGLE_PRIVATE_KEY=oldKey};
 return{POST:sandboxExports.exports.POST,restore};
}

async function cutoff(POST,{dryRun=true,planId=""}={}){
 const req={json:async()=>({action:"cutoff",mode:"date",value:"2026-09-30",dryRun,planId})};
 return POST(req);
}

test("Cut Off protects existing duplicate occurrences while preserving legitimate duplicates",async()=>{
 const duplicate=sale(),state={source:[duplicate,duplicate],destination:[duplicate],appended:[]},route=loadRoute(state);
 try{
  const res=await cutoff(route.POST);
  assert.equal(res.status,200);
  assert.equal(res.body.sourceCount,2);
  assert.equal(res.body.skippedCount,1);
  assert.equal(res.body.newCount,1);
 }finally{route.restore()}
});

test("Cut Off preview is incremental-only",async()=>{
 const existing=sale({invoice:"INV-1"}),fresh=sale({invoice:"INV-2",article:"APP002",amount:2000000}),state={source:[existing,fresh],destination:[existing],appended:[]},route=loadRoute(state);
 try{
  const res=await cutoff(route.POST);
  assert.equal(res.body.sourceCount,2);
  assert.equal(res.body.currentCount,1);
  assert.equal(res.body.newCount,1);
  assert.equal(res.body.skippedCount,1);
  assert.equal(res.body.newAmount,2000000);
 }finally{route.restore()}
});

test("Cut Off reconciles the active RAW upload independently from accumulated Data Copas",async()=>{
 const existing=sale({invoice:"INV-1"});
 const fresh=sale({invoice:"INV-2",article:"APP002",amount:2000000});
 const historical=sale({date:"01-09-2026",invoice:"OLD-1",article:"OLD001",amount:9000000});
 const samePeriodHistory=sale({invoice:"OLD-2",article:"OLD002",amount:7000000});
 const state={source:[existing,fresh],destination:[historical,samePeriodHistory,existing],appended:[]},route=loadRoute(state);
 try{
  const res=await cutoff(route.POST);
  assert.equal(res.body.sourceCount,2);
  assert.equal(res.body.skippedCount,1);
  assert.equal(res.body.newCount,1);
  assert.equal(res.body.currentCount,2);
  assert.equal(res.body.projectedCount,3);
  assert.equal(res.body.differenceCount,0);
  assert.equal(res.body.differenceAmount,0);
  assert.equal(res.body.isBalanced,true);
 }finally{route.restore()}
});

test("Cut Off re-reads latest Data Copas state on every preview",async()=>{
 const row=sale(),state={source:[row],destination:[],appended:[]},route=loadRoute(state);
 try{
  const first=await cutoff(route.POST);
  assert.equal(first.body.newCount,1);
  state.destination=[row];
  const second=await cutoff(route.POST);
  assert.equal(second.body.newCount,0);
  assert.equal(second.body.skippedCount,1);
  assert.equal(second.body.isBalanced,true);
 }finally{route.restore()}
});


test("new cutoff rows apply Master Type/Vendor mapping without editing RAW or transaction amounts",async()=>{
 const raw=sale();raw[6]="";
 const state={source:[raw],destination:[],appended:[],master:[["Brand","SAP Article"]],repairCandidates:[{row:2,changes:[{column:"G",to:"IPHONE 18 PRO"}]}]};
 const route=loadRoute(state);
 try{
  const preview=await cutoff(route.POST);
  const saved=await cutoff(route.POST,{dryRun:false,planId:preview.body.planId});
  assert.equal(saved.status,200);assert.equal(state.appended.length,1);
  const values=state.appended[0][2];
  assert.equal(values[0][6],"IPHONE 18 PRO");assert.equal(values[0][7],raw[7]);assert.equal(values[0][8],raw[8]);assert.equal(raw[6],"");
 }finally{route.restore()}
});

test("Cut Off excludes only archived occurrences and does not reinsert canceled invoice rows",async()=>{
 const duplicate=sale(),state={source:[duplicate,duplicate],destination:[],appended:[],removed:[copasLoaded.exports.invoiceFingerprint(duplicate)]},route=loadRoute(state);
 try{
  const preview=await cutoff(route.POST);
  assert.equal(preview.body.excludedCount,1);assert.equal(preview.body.sourceCount,1);assert.equal(preview.body.newCount,1);
  const saved=await cutoff(route.POST,{dryRun:false,planId:preview.body.planId});
  assert.equal(saved.status,200);assert.equal(state.appended[0][2].length,1);assert.equal(state.released,true);
  state.removed.push(copasLoaded.exports.invoiceFingerprint(duplicate));
  const excluded=await cutoff(route.POST);assert.equal(excluded.body.newCount,0);assert.equal(excluded.body.excludedCount,2);
 }finally{route.restore()}
});

test("Cut Off never appends when its removed-invoice history read fails",async()=>{
 const state={source:[sale()],destination:[],appended:[],historyError:new Error("Google Sheets 503 fixture")},route=loadRoute(state);
 try{
  const preview=await cutoff(route.POST);assert.equal(preview.status,500);assert.match(preview.body.error,/503/);assert.equal(state.appended.length,0);
  const save=await cutoff(route.POST,{dryRun:false});assert.equal(save.status,500);assert.equal(state.appended.length,0);assert.equal(state.released,true);
 }finally{route.restore()}
});

test("Cut Off refuses a changed destination header without touching transactions",async()=>{
 const state={source:[sale()],destination:[],appended:[],badHeader:true},route=loadRoute(state);
 try {const result=await cutoff(route.POST);assert.match(result.body.error,/Header Data Copas/);assert.equal(state.appended.length,0)}finally{route.restore()}
});

function normalized(row){const r=[...row];const [d,m,y]=row[0].split("-");r[0]=`${y}-${m}-${d}`;r[16]=`${r[15]}|${r[0]}|${r[3]}|${r[4]}|${r[1]}`;return r}
function rawSnapshot(rows){return [rows[0][0],[`${rows[0][1]} / ${rows[0][2]}`]].map(x=>Array.isArray(x)?x:[x]).concat(rows.flatMap(r=>[[r[5],r[4]],[r[8]/r[7],r[3],r[8]]]))}
test("latest SPW with stale RAW appends only missing occurrences and refreshes full-day summary",async()=>{
 const old=sale(),fresh=sale({invoice:"INV-2",article:"APP002",amount:2000000});const state={source:[old],destination:[old],appended:[],normalized:[normalized(old),normalized(fresh)],spw238:rawSnapshot([old,fresh])};const route=loadRoute(state);
 try{const preview=await cutoff(route.POST);assert.equal(preview.status,200);assert.equal(preview.body.sourceCount,2);assert.equal(preview.body.sourceAmount,3000000);assert.equal(preview.body.newCount,1);assert.equal(preview.body.newAmount,2000000);const save=await cutoff(route.POST,{dryRun:false,planId:preview.body.planId});assert.equal(save.status,200);assert.equal(state.appended[0][2].length,1);assert.equal(state.summaryRows.reduce((sum,r)=>sum+Number(r[8]),0),3000000);assert.equal(state.spwReleased,true);state.destination.push(...state.appended[0][2]);const again=await cutoff(route.POST);assert.equal(again.body.newCount,0)}finally{route.restore()}
});
test("latest SPW re-expands duplicate lines and never appends a corrected smaller snapshot",async()=>{
 const old=sale(),row=normalized(old);row[7]=2;row[8]=2000000;
 const expanded=cutoffSource.expandActiveSpwForCutoff([row],rawSnapshot([old,old]),[]);assert.equal(expanded.length,2);assert.equal(expanded[0][14],"Week 01 Q1");
 assert.throws(()=>cutoffSource.chooseCutoffRows([old,old,old],expanded,[old],()=>false),/belum cocok/);
 assert.throws(()=>cutoffSource.expandActiveSpwForCutoff([row],rawSnapshot([old]),[]),/belum cocok/);
});
test("closing scenario: 90 old lines + 60 new SPW lines, confirmed append only once",async()=>{
 const make=(n,total,start)=>Array.from({length:n},(_,i)=>sale({invoice:`INV-${start+i}`,article:`APP-${start+i}`,amount:i===n-1?total-Math.floor(total/n)*(n-1):Math.floor(total/n)}));
 const older=make(90,90000000,1),newer=make(60,60000000,91),all=[...older,...newer];
 const state={source:older,destination:[...older],appended:[],normalized:all.map(normalized),spw238:rawSnapshot(all)};const route=loadRoute(state);
 try{let preview=await cutoff(route.POST);assert.equal(preview.body.sourceCount,150);assert.equal(preview.body.sourceAmount,150000000);assert.equal(preview.body.newCount,60);assert.equal(preview.body.newAmount,60000000);assert.equal(preview.body.skippedCount,90);const saved=await cutoff(route.POST,{dryRun:false,planId:preview.body.planId});assert.equal(saved.status,200);assert.equal(state.appended[0][2].length,60);assert.equal(state.summaryRows.reduce((s,r)=>s+r[8],0),150000000);state.destination.push(...state.appended[0][2]);const repeat=await cutoff(route.POST);assert.equal(repeat.body.newCount,0);assert.equal(repeat.body.projectedAmount,150000000)}finally{route.restore()}
});
test("Vercel preview permits checking but cannot write real Data Copas",async()=>{
 const row=sale(),state={source:[row],destination:[],appended:[]},r=loadRoute(state),prior=process.env.VERCEL_ENV;process.env.VERCEL_ENV="preview";
 try{const check=await cutoff(r.POST);assert.equal(check.status,200);const write=await cutoff(r.POST,{dryRun:false,planId:check.body.planId});assert.equal(write.status,403);assert.equal(state.appended.length,0);assert.equal(state.spwReleased,undefined)}finally{r.restore();if(prior===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=prior}
});

test("voucher groups are excluded completely from Cut Off and reported separately",async()=>{
 const old=sale(),voucher=sale({invoice:"V-1",article:"ZZZMAPTVCR1",description:"MAP VOUCHER 100,000",qty:50,amount:5000000}),voucher2=sale({invoice:"V-2",article:voucher[4],description:voucher[5],qty:20,amount:2000000});
 const spw=rawSnapshot([old]).concat([[voucher[5],voucher[4]],[100000,voucher[3],voucher[8]],[100000,voucher2[3],voucher2[8]]]);
 const state={source:[old,voucher,voucher2],destination:[old,voucher,voucher2],appended:[],normalized:[normalized(old)],spw238:spw};const route=loadRoute(state);
 try{const res=await cutoff(route.POST);assert.equal(res.status,200);assert.equal(res.body.sourceAmount,old[8]);assert.equal(res.body.currentAmount,old[8]);assert.equal(res.body.newCount,0);assert.deepEqual(res.body.voucherExcluded,{count:2,amount:7000000,storedCount:2,storedAmount:7000000});assert.equal(state.appended.length,0)}finally{route.restore()}
});

test("old voucher ghost normalization can be safely read but not appended",async()=>{
 const old=sale(),voucher=sale({invoice:"V-1",article:"ZZZMAPTVCR1",description:"MAP VOUCHER 100,000",qty:50,amount:5000000}),voucher2=sale({invoice:"V-2",article:voucher[4],description:voucher[5],qty:20,amount:2000000});
 const spw=rawSnapshot([old]).concat([[voucher[5],voucher[4]],[100000,voucher[3],voucher[8]],[100000,voucher2[3],voucher2[8]]]);
 const ghost=normalized(sale({invoice:"V-2",article:"V-1",description:"100000",qty:20,amount:2000000}));
 const result=cutoffSource.expandActiveSpwForCutoff([normalized(old),ghost],spw,[]);assert.equal(result.length,1);assert.equal(result[0][3],old[3]);
});

test("conflict gives date, net delta and unmatched amounts even for qty-only differences",async()=>{
 const old=sale({qty:2}),incoming=sale({qty:1});
 const state={source:[old],destination:[old],appended:[],normalized:[normalized(incoming)],spw238:rawSnapshot([incoming])};const route=loadRoute(state);
 try{const res=await cutoff(route.POST);assert.equal(res.status,409);assert.equal(res.body.differences.length,1);const diff=res.body.differences[0];assert.equal(diff.date,"2026-09-30");assert.equal(diff.deltaAmount,0);assert.equal(diff.spw.qty,1);assert.equal(diff.copas.qty,2);assert.equal(diff.copasOnly.amount,1000000);assert.equal(diff.spwOnly.amount,1000000);const save=await cutoff(route.POST,{dryRun:false});assert.equal(save.status,409);assert.equal(state.appended.length,0);assert.equal(state.released,true)}finally{route.restore()}
});

test("monthly conflict lists all affected dates, including amount-only and qty-only differences",async()=>{
 const first=sale({date:"02-12-2026",invoice:"I-1",qty:2,amount:2000000}),second=sale({date:"13-12-2026",invoice:"I-2",amount:4000000});
 const firstNew=sale({date:first[0],invoice:first[3],qty:1,amount:first[8]}),secondNew=sale({date:second[0],invoice:second[3],amount:3000000});
 const state={source:[first,second],destination:[first,second],appended:[],normalized:[normalized(firstNew),normalized(secondNew)],spw238:rawSnapshot([firstNew]).concat(rawSnapshot([secondNew]))};
 const route=loadRoute(state);try{
 const res=await route.POST({json:async()=>({action:"cutoff",mode:"month",value:"2026-12",dryRun:true})});
 assert.equal(res.status,409);assert.deepEqual(res.body.differences.map(r=>[r.date,r.deltaAmount]),[["2026-12-02",0],["2026-12-13",-1000000]]);
 assert.equal(state.appended.length,0);
 }finally{route.restore()}
});

test("discounted SPW ratio fallback reconciles already-booked exact rows and does not append historical rows",async()=>{
 const prior=sale({qty:2,amount:1500000}),estimated=sale({qty:1,amount:1500000});
 const fresh=sale({invoice:"INV-NEW",article:"APP002",amount:2000000});
 const spw=rawSnapshot([estimated,fresh]);spw[3][0]=1000000; // 1.5 ratio, qty fallback to 1
 const state={source:[prior],destination:[prior],normalized:[normalized(estimated),normalized(fresh)],spw238:spw,appended:[]},r=loadRoute(state);
 try{
  const res=await cutoff(r.POST);assert.equal(res.status,200);assert.equal(res.body.qtyReconciled.length,1);
  assert.equal(res.body.qtyReconciled[0].spwQty,1);assert.equal(res.body.qtyReconciled[0].recordedQty,2);
  assert.equal(res.body.newCount,1);assert.equal(res.body.skippedCount,1);
  const write=await cutoff(r.POST,{dryRun:false,planId:res.body.planId});assert.equal(write.status,200);
  assert.deepEqual(state.appended[0][2].map(x=>x[3]),["INV-NEW"]);assert.equal(prior[7],2);
  const subsequent={...state,destination:[prior,...state.appended[0][2]],appended:[]};const second=loadRoute(subsequent);
  try{const check=await cutoff(second.POST);assert.equal(check.body.newCount,0);assert.equal(check.body.isBalanced,true);assert.equal(subsequent.appended.length,0)}finally{second.restore()}
 }finally{r.restore()}
});

