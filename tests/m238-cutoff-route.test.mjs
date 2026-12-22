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


function sale({date="30-09-2026",id="25011589",name="Rifo Arvian Ario",invoice="INV-1",article="APP001",description="iPhone",qty=1,amount=1000000}={}){
 return [date,id,name,invoice,article,description,"",qty,amount,"IPHONE","APPLE","APPLE","DEVICES","","Week 13 Q4","M238","Digimap"];
}

function loadRoute(state){
 const sandboxExports={exports:{}};
 const next={NextResponse:{json:(body,init={})=>({body,status:init.status??200,headers:init.headers??{},json:async()=>body})}};
 const metadata=[{title:"Data Copas Exchange Log"},{title:"Data Copas",sheetId:11,gridProperties:{rowCount:100,columnCount:26}}];
 const header=["Date","Sales ID","Sales Name","Invoice","SAP Article","SAP Description","Type","Qty","Amount","Product Category","Brand Name","Core Product","Product Scheme","Vendor","Week","Store","Concept"];
 const sheets={
  getSheetRangesFresh:async()=>[state.source,[state.badHeader?[]:header,...state.destination],state.master],
  getSheetRanges:async()=>[[],[]],
  batchWriteRanges:async()=>{},
  clearAndWrite:async()=>{},
 };
 const summary={buildSummaryFromRawValues:async()=>[],refreshDailySummaryPeriods:async()=>{},upsertDailySummaryRows:async()=>{}};
 const repair={buildDataCopasRepairWrites:()=>[],planDataCopasRepair:()=>({checkedRows:0,rowsWithNA:0,naRepairRows:0,vendorRows:0,candidates:state.repairCandidates||[],changedCells:0,unresolvedNARows:0,issues:[]})};
 const customRequire=(id)=>{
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
