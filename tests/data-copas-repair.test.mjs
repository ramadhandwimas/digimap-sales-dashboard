import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";

const require=createRequire(import.meta.url);
const source=fs.readFileSync(new URL("../lib/data-copas-repair.ts",import.meta.url),"utf8");
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const loaded={exports:{}};
new Function("require","module","exports",code)(require,loaded,loaded.exports);
const {buildDataCopasRepairWrites,planDataCopasRepair}=loaded.exports;

const master=[
 ["Brand","SAP Article","SAP Description","Product Category","Type","Product Group","Core","","Vendor Code","PT Name","Brand Code","Brand Name"],
 ["SANDISK","SDXE10-500G-G25","Portable Drive","MEMORY","","ACCESSORIES","APPLE","","103961","DATASCRIP PT","SDX","SANDISK"],
 ["QOALA","KLA001","Protection","PROTEKSI","","VAS","APPLE","","105000","MITRA JASA PRATAMA PT","KLA","QOALA"],
];

function copas(article,overrides={}){
 const row=["20-09-2026","23014336","Nadiva","100050888",article,"Portable Drive","",1,2589000,"N/A","N/A","N/A","N/A","","Week 13 Q4","M238","Digimap"];
 for(const [column,value] of Object.entries(overrides))row[Number(column)]=value;
 return row;
}

test("repairs only N/A classification and fills a known blank vendor",()=>{
 const plan=planDataCopasRepair(master,[copas("SDXE10-500G-G25")]);
 assert.equal(plan.rowsWithNA,1);
 assert.equal(plan.candidates.length,1);
 assert.equal(plan.changedCells,5);
 assert.deepEqual(plan.candidates[0].changes,[
  {column:"J",field:"Product Category",from:"N/A",to:"MEMORY"},
  {column:"K",field:"Brand Name",from:"N/A",to:"SANDISK"},
  {column:"L",field:"Core Product",from:"N/A",to:"APPLE"},
  {column:"M",field:"Product Scheme",from:"N/A",to:"ACCESSORIES"},
  {column:"N",field:"Vendor",from:"",to:"DATASCRIP PT"},
 ]);
});

test("updates outdated Vendor and filled classification from Master",()=>{
 const row=copas("KLA001",{6:"Manual Type",9:"PROTEKSI",10:"Manual Brand",11:"APPLE",12:"VAS",13:"Old Vendor"});
 const plan=planDataCopasRepair(master,[row]);
 assert.equal(plan.rowsWithNA,0);
 assert.equal(plan.vendorRows,1);
 assert.deepEqual(plan.candidates[0].changes,[
  {column:"K",field:"Brand Name",from:"Manual Brand",to:"QOALA"},
  {column:"N",field:"Vendor",from:"Old Vendor",to:"MITRA JASA PRATAMA PT"},
 ]);
});

test("synchronizes filled but outdated Device classifications with Master",()=>{
 const stale=deviceRow();stale[6]="IPHONE 17";stale[9]="PHONE";stale[10]="APP";stale[11]="ANDROID";stale[12]="DEVICE";
 const plan=planDataCopasRepair([...master,appleDevice],[stale],"device");
 assert.equal(plan.staleRows,1);assert.equal(plan.rowsWithNA,0);assert.equal(plan.candidates.length,1);
 assert.deepEqual(plan.candidates[0].changes.map(change=>change.column),["J","K","L","M","G"]);
 assert.deepEqual(plan.candidates[0].changes.map(change=>change.to),["IPHONE","APPLE","APPLE","DEVICES","IPHONE 18 PRO"]);
});

test("lists N/A rows whose SAP Article is absent from Master",()=>{
 const plan=planDataCopasRepair(master,[copas("UNKNOWN")]);
 assert.equal(plan.candidates.length,0);
 assert.equal(plan.unresolvedNARows,1);
 assert.equal(plan.issues[0].reason,"missing-master");
});

test("blocks an article when duplicate Master rows have conflicting classifications",()=>{
 const duplicate=[...master,["OTHER","SDXE10-500G-G25","Duplicate","CASE","CASE","VAS","ANDROID","","999","OTHER PT","OTH","OTHER"]];
 const plan=planDataCopasRepair(duplicate,[copas("SDXE10-500G-G25")]);
 assert.equal(plan.candidates.length,0);
 assert.equal(plan.issues[0].reason,"conflicting-master");
});

test("accepts duplicate Master rows when their classifications are identical",()=>{
 const duplicate=[...master,["SANDISK","SDXE10-500G-G25","Duplicate","MEMORY","","ACCESSORIES","APPLE"]];
 const plan=planDataCopasRepair(duplicate,[copas("SDXE10-500G-G25")]);
 assert.equal(plan.candidates.length,1);
});

test("writes only classification columns and never includes Qty or Amount",()=>{
 const plan=planDataCopasRepair(master,[copas("SDXE10-500G-G25"),copas("SDXE10-500G-G25")]);
 const writes=buildDataCopasRepairWrites(plan.candidates,"Data Copas",500);
 assert.deepEqual(writes.map(write=>write.range),[
  "'Data Copas'!J2:J3",
  "'Data Copas'!K2:K3",
  "'Data Copas'!L2:L3",
  "'Data Copas'!M2:M3",
  "'Data Copas'!N2:N3",
 ]);
 assert.ok(writes.every(write=>!/[HI]\d/.test(write.range)));
});

test("splits long consecutive writes at the requested row limit",()=>{
 const plan=planDataCopasRepair(master,Array.from({length:5},()=>copas("SDXE10-500G-G25")));
 const writes=buildDataCopasRepairWrites(plan.candidates,"Data Copas",2).filter(write=>write.range.includes("!J"));
 assert.deepEqual(writes.map(write=>write.range),["'Data Copas'!J2:J3","'Data Copas'!J4:J5","'Data Copas'!J6:J6"]);
});


const appleDevice=["APPLE","APPMJRP4ID/A","IPHONE 18 PRO 256GB BLACK","IPHONE","IPHONE 18 PRO","DEVICES","APPLE"];
const deviceRow=()=>copas("APPMJRP4ID/A",{5:"IPHONE 18 PRO 256GB BLACK",6:"",9:"IPHONE",10:"APPLE",11:"APPLE",12:"DEVICES",13:""});

test("fills the screenshot's blank iPhone 18 Type from Master without requiring or adding Vendor",()=>{
 const plan=planDataCopasRepair([...master,appleDevice],[deviceRow()]);
 assert.equal(plan.rowsWithNA,0);assert.equal(plan.rowsWithBlankType,1);assert.equal(plan.typeRows,1);assert.equal(plan.vendorRows,0);
 assert.deepEqual(plan.candidates[0].changes,[{column:"G",field:"Type",from:"",to:"IPHONE 18 PRO"}]);
 assert.deepEqual(buildDataCopasRepairWrites(plan.candidates),[{range:"'Data Copas'!G2:G2",values:[["IPHONE 18 PRO"]]}]);
});

test("Apple supplier ambiguity does not block a device Type repair",()=>{
 const refs=[...master,appleDevice,["","","","","","","","","1","APPLE SUPPLIER A","APP","APPLE"],["","","","","","","","","2","APPLE SUPPLIER B","APP","APPLE"]];
 const plan=planDataCopasRepair(refs,[deviceRow()]);assert.equal(plan.typeRows,1);assert.equal(plan.unresolvedNARows,0);assert.equal(plan.vendorRows,0);
});

test("3PP uses supplier PT Name as Vendor, never as Type, and writes an N/A Vendor once",()=>{
 const row=copas("SDXE10-500G-G25",{6:"N/A",9:"MEMORY",10:"SANDISK",11:"APPLE",12:"ACCESSORIES",13:"N/A"});
 const plan=planDataCopasRepair(master,[row]);
 assert.deepEqual(plan.candidates[0].changes,[{column:"G",field:"Type",from:"N/A",to:""},{column:"N",field:"Vendor",from:"N/A",to:"DATASCRIP PT"}]);
 assert.equal(plan.typeRows,0);assert.equal(plan.vendorRows,1);assert.equal(plan.candidates[0].changes.filter(c=>c.column==="N").length,1);
});

test("preserves model-specific AirPods Type and leaves Apple accessory Vendor blank",()=>{
 const airpods=["APPLE","APPAIRPODS","AIRPODS PRO 3","AIRPODS","AirPods Pro Gen3","ACCESSORIES","APPLE"];
 const plan=planDataCopasRepair([...master,airpods],[copas("APPAIRPODS",{6:"",9:"AIRPODS",10:"APPLE",11:"APPLE",12:"ACCESSORIES",13:""})]);
 assert.deepEqual(plan.candidates[0].changes,[{column:"G",field:"Type",from:"",to:"AirPods Pro Gen3"}]);assert.equal(plan.vendorRows,0);
});

test("missing Master Type or SAP is reported rather than declaring a blank device Type clean",()=>{
 const noType=[...appleDevice];noType[4]="";
 assert.equal(planDataCopasRepair([...master,noType],[deviceRow()]).issues[0].reason,"incomplete-master");
 assert.equal(planDataCopasRepair(master,[deviceRow()]).issues[0].reason,"missing-master");
});

test("repeated repair is a no-op and never writes sales, units, invoice or dates",()=>{
 const row=deviceRow(),m=[...master,appleDevice];
 const first=planDataCopasRepair(m,[row]);row[6]=first.candidates[0].changes[0].to;
 assert.equal(planDataCopasRepair(m,[row]).candidates.length,0);
 assert.ok(buildDataCopasRepairWrites(first.candidates).every(w=>/!G[0-9]/.test(w.range)));
});

test("an inapplicable device Vendor N/A does not block Type and is cleared as a placeholder",()=>{
 const row=deviceRow();row[13]="#N/A";
 const plan=planDataCopasRepair([...master,appleDevice],[row]);
 assert.equal(plan.typeRows,1);assert.equal(plan.vendorRows,0);assert.equal(plan.unresolvedNARows,0);
 assert.ok(plan.candidates[0].changes.some(c=>c.column==="G"&&c.to==="IPHONE 18 PRO"));
 assert.ok(plan.candidates[0].changes.some(c=>c.column==="N"&&c.to===""));
});

test("a blank 3PP Vendor without a supplier reference does not create a warning",()=>{
 const product=["NEWBRAND","NEW001","Case","CASE","","ACCESSORIES","APPLE"];
 const row=copas("NEW001",{6:"",9:"CASE",10:"NEWBRAND",11:"APPLE",12:"ACCESSORIES",13:""});
 const plan=planDataCopasRepair([...master,product],[row]);
 assert.equal(plan.candidates.length,0);assert.equal(plan.issues.length,0);
});

const scopedMaster=[...master,appleDevice,["XL","XXLAPPLE-PLT24","MPD APPLE PLATINUM 24M","PROTECTION","","VAS","APPLE"]];
const scopedRows=()=>[copas("XXLAPPLE-PLT24",{9:"PROTECTION",10:"XL",11:"APPLE",12:"VAS"}),deviceRow(),copas("SDXE10-500G-G25")];

test("device checks exclude VAS missing Vendor and keep original sheet row addresses",()=>{
 const plan=planDataCopasRepair(scopedMaster,scopedRows(),"device");
 assert.equal(plan.checkedRows,1);assert.equal(plan.issues.length,0);assert.equal(plan.vendorRows,0);
 assert.equal(plan.totalRowsWithNA,1);assert.equal(plan.outOfScopeNARows,1);
 assert.deepEqual(plan.candidates.map(r=>r.row),[3]);
 assert.deepEqual(buildDataCopasRepairWrites(plan.candidates),[{range:"'Data Copas'!G3:G3",values:[["IPHONE 18 PRO"]]}]);
});

test("reports N/A outside Device scope instead of declaring all Data Copas clean",()=>{
 const rows=[deviceRow(),copas("SDXE10-500G-G25"),copas("UNKNOWN",{9:"N / A",10:"N.A.",11:"#N/A!",12:"NOT AVAILABLE"})];
 rows[0][6]="IPHONE 18 PRO";
 const plan=planDataCopasRepair(scopedMaster,rows,"device");
 assert.equal(plan.rowsWithNA,0);
 assert.equal(plan.totalRowsWithNA,2);
 assert.equal(plan.outOfScopeNARows,2);
 assert.equal(plan.totalNACells,8);
 assert.equal(plan.outOfScopeSamples.length,2);
});

test("accessory and VAS checks ignore absent XL Vendor and exclude device Type",()=>{
 const plan=planDataCopasRepair(scopedMaster,scopedRows(),"accessory-vas");
 assert.equal(plan.checkedRows,2);assert.equal(plan.typeRows,0);assert.equal(plan.vendorRows,1);
 assert.deepEqual(plan.issues,[]);
 assert.deepEqual(plan.candidates.map(r=>r.row),[4]);
 const all=planDataCopasRepair(scopedMaster,scopedRows());
 assert.equal(all.checkedRows,3);assert.equal(all.typeRows,1);assert.equal(all.vendorRows,1);assert.equal(all.issues.length,0);
});

test("scope follows Master group even when Copas has a stale group, and keeps unknown groups in general checks",()=>{
 const rows=[copas("XXLAPPLE-PLT24",{12:"DEVICES"}),copas("UNKNOWN"),copas("SDXE10-500G-G25",{12:"DEVICES"})];
 assert.equal(planDataCopasRepair(scopedMaster,rows,"device").checkedRows,0);
 assert.equal(planDataCopasRepair(scopedMaster,rows,"accessory-vas").checkedRows,2);
 assert.equal(planDataCopasRepair(scopedMaster,rows).checkedRows,3);
});

const xlProduct=(brand="XL APPLE",article="XXLAPPLE-PLT24")=>[brand,article,"MPD APPLE PLATINUM 24M","PROVIDER","","VAS","APPLE"];
const xlSale=(article="XXLAPPLE-PLT24",vendor="")=>copas(article,{6:"",9:"PROVIDER",10:"XL APPLE",11:"APPLE",12:"VAS",13:vendor});
const xlReference=["","","","","","","","","001","XL SUPPLIER PT","XXL","XXL"];

test("XL Apple VAS uses the XXL supplier PT Name for blank, N/A and outdated Vendors",()=>{
 for(const brand of ["XL APPLE","XL Apple","XL","XXL","XXLAPPLE"]){
  for(const vendor of ["","N/A","Old Vendor"]){
   const plan=planDataCopasRepair([...master,xlProduct(brand),xlReference],[xlSale(undefined,vendor)],"accessory-vas");
   assert.equal(plan.issues.length,0);assert.equal(plan.vendorRows,1);
   assert.deepEqual(plan.candidates[0].changes,[{column:"N",field:"Vendor",from:vendor,to:"XL SUPPLIER PT"}]);
   const fixed=xlSale(undefined,"XL SUPPLIER PT");
   assert.equal(planDataCopasRepair([...master,xlProduct(brand),xlReference],[fixed]).candidates.length,0);
  }
 }
});

test("XL Apple can resolve XXL Brand Code and SKU prefix without changing brand, Type or category",()=>{
 const reference=[...xlReference];reference[11]="XL Axiata";
 const plan=planDataCopasRepair([...master,xlProduct("APPLE SERVICE"),reference],[xlSale()]);
 assert.equal(plan.issues.length,0);assert.deepEqual(plan.candidates[0].changes.map(c=>c.column),["N"]);
 assert.equal(plan.candidates[0].changes[0].to,"XL SUPPLIER PT");
 assert.equal(planDataCopasRepair([...master,xlProduct(),reference],[xlSale()],"device").checkedRows,0);
});

test("XL Apple ignores missing XXL supplier but retains review for conflicting references",()=>{
 const product=xlProduct();
 assert.equal(planDataCopasRepair([...master,product],[xlSale()]).issues.length,0);
 const conflicting=[...xlReference];conflicting[9]="DIFFERENT SUPPLIER PT";conflicting[11]="XL APPLE";
 const plan=planDataCopasRepair([...master,product,xlReference,conflicting],[xlSale()]);
 assert.equal(plan.candidates.length,0);assert.equal(plan.issues[0].reason,"conflicting-master");
});

test("unavailable Vendor is preserved silently while other classifications can be repaired",()=>{
 const product=["NEWBRAND","NEW001","Case","CASE","","ACCESSORIES","APPLE"];
 for(const vendor of ["","N/A","Existing Vendor"]){
  const row=copas("NEW001",{6:"",9:"CASE",10:"NEWBRAND",11:"APPLE",12:"ACCESSORIES",13:vendor});
  const clean=planDataCopasRepair([...master,product],[row]);
  assert.equal(clean.issues.length,0);assert.equal(clean.candidates.length,0);assert.equal(clean.rowsWithNA,0);
  row[9]="N/A";
  const repaired=planDataCopasRepair([...master,product],[row]);
  assert.equal(repaired.issues.length,0);assert.deepEqual(repaired.candidates[0].changes,[{column:"J",field:"Product Category",from:"N/A",to:"CASE"}]);
  const supplier=["","","","","","","","","9","NEW VENDOR PT","NEW","NEWBRAND"];
  const updated=planDataCopasRepair([...master,product,supplier],[row]);
  assert.equal(updated.vendorRows,1);assert.ok(updated.candidates[0].changes.some(c=>c.column==="N"&&c.to==="NEW VENDOR PT"));
 }
});

test("recommends a missing Kora pricelist article from a consistent historical article family",()=>{
 const old=copas("KOATGF-IP17PM",{5:"TEMPERED GLASS 2.5D FOR IP17 PRO MAX",6:"",9:"SCREEN PROTEKTOR",10:"KORA",11:"APPLE",12:"ACCESSORIES",13:"KORA VENDOR PT"});
 const current=copas("KOATGF-IP18PM",{5:"TEMPERED GLASS 2.5D FOR IP18 PRO MAX",6:"N/A",9:"N/A",10:"N/A",11:"N/A",12:"N/A",13:"N/A"});
 const plan=planDataCopasRepair(master,[old,current]);
 assert.equal(plan.recommendationRows,1);assert.equal(plan.unresolvedNARows,0);assert.equal(plan.candidates.length,1);
 assert.equal(plan.candidates[0].suggested,true);assert.equal(plan.candidates[0].referenceArticle,"KOATGF-IP17PM");
 assert.deepEqual(plan.candidates[0].changes,[
  {column:"G",field:"Type",from:"N/A",to:""},
  {column:"J",field:"Product Category",from:"N/A",to:"SCREEN PROTEKTOR"},
  {column:"K",field:"Brand Name",from:"N/A",to:"KORA"},
  {column:"L",field:"Core Product",from:"N/A",to:"APPLE"},
  {column:"M",field:"Product Scheme",from:"N/A",to:"ACCESSORIES"},
  {column:"N",field:"Vendor",from:"N/A",to:"KORA VENDOR PT"},
 ]);
});

test("does not recommend when the same article family has conflicting historical classifications",()=>{
 const screen=copas("KOATGF-IP17PM",{9:"SCREEN PROTEKTOR",10:"KORA",11:"APPLE",12:"ACCESSORIES",13:"KORA VENDOR PT"});
 const caseRow=copas("KOATGF-IP16",{9:"CASE",10:"KORA",11:"APPLE",12:"ACCESSORIES",13:"KORA VENDOR PT"});
 const current=copas("KOATGF-IP18PM");
 const plan=planDataCopasRepair(master,[screen,caseRow,current]);
 assert.equal(plan.recommendationRows,0);assert.equal(plan.candidates.length,0);assert.equal(plan.issues.at(-1).reason,"missing-master");
});

test("missing SAP gets ranked Master references but never becomes an automatic write",()=>{
 const refs=[...master,
  ["TORRAS","TOR410-IPH18PM-BK","TORRAS IPHONE 18 PRO MAX CASE BLACK","CASE","","ACCESSORIES","APPLE"],
  ["TORRAS","TOR410-IPH18PM-GL","TORRAS IPHONE 18 PRO MAX CASE GLACIER","CASE","","ACCESSORIES","APPLE"],
  ["OTHER","Z888888","UNRELATED HDMI CABLE","CABLE","","ACCESSORIES","APPLE"]];
 const row=copas("TOR410-IPH18PM-BX",{5:"TORRAS IPHONE 18 PRO MAX CASE BLACK"});
 const plan=planDataCopasRepair(refs,[row],"all",true);
 assert.equal(plan.masterSuggestionRows,1);
 assert.equal(plan.issues[0].masterSuggestions[0].article,"TOR410-IPH18PM-BK");
 assert.equal(plan.issues[0].masterSuggestions[0].category,"CASE");
 assert.equal(plan.issues[0].masterSuggestions[0].brand,"TORRAS");
 assert.ok(plan.issues[0].masterSuggestions.length<=3);
 assert.equal(plan.candidates.length,0);
 assert.deepEqual(buildDataCopasRepairWrites(plan.candidates),[]);
 assert.equal(planDataCopasRepair(refs,[row],"all",false).masterSuggestionRows,0);
});
test("normalized SAP formatting suggests the original Master code and does not rewrite the transaction SAP",()=>{
 const plan=planDataCopasRepair(master,[copas("SDXE10 500G G25")],"all",true);
 assert.equal(plan.issues[0].masterSuggestions[0].article,"SDXE10-500G-G25");
 assert.equal(plan.issues[0].masterSuggestions[0].strength,"strong");
 assert.equal(plan.candidates.length,0);
});
test("descriptions can suggest another article while unrelated descriptions do not fabricate candidates",()=>{
 const refs=[...master,["APPLE","APPMJX4ID/A","IPHONE 18 PRO MAX BLACK 256GB","IPHONE","IPHONE 18 PRO MAX","DEVICES","APPLE"]];
 const rows=[copas("MISSING-123",{5:"IPHONE 18 PRO MAX BLACK 256GB"}),copas("ZZZ-999",{5:"UNRELATED UNKNOWN ITEM"})];
 const plan=planDataCopasRepair(refs,rows,"all",true);
 assert.equal(plan.issues[0].masterSuggestions[0].article,"APPMJX4ID/A");
 assert.equal(plan.issues[1].masterSuggestions,undefined);
 assert.equal(plan.candidates.length,0);
});
test("known brand and scheme block misleading cross-category suggestions; repeated issues stay consistent",()=>{
 const refs=[...master,["TORRAS","TOR-8877-BLK","TORRAS SLIM CASE BLACK","CASE","","ACCESSORIES","APPLE"],["TORRAS","TOR-8878-BLK","TORRAS SLIM CASE BLACK","PROTEKSI","","VAS","APPLE"]];
 const row=copas("TOR-8879-BLK",{5:"TORRAS SLIM CASE BLACK",10:"TORRAS",12:"ACCESSORIES"});
 const plan=planDataCopasRepair(refs,[row,row],"accessory-vas",true);
 assert.equal(plan.masterSuggestionRows,2);
 assert.deepEqual(plan.issues[0].masterSuggestions.map(x=>x.article),["TOR-8877-BLK"]);
 assert.deepEqual(plan.issues[0].masterSuggestions,plan.issues[1].masterSuggestions);
 assert.equal(plan.candidates.length,0);
});
test("advisory suggestions are enabled only for dry run and do not enter the plan ID/write path",()=>{
 const route=fs.readFileSync(new URL("../app/api/data-upload-ops/route.ts",import.meta.url),"utf8");
 const ui=fs.readFileSync(new URL("../components/data-copas-repair.tsx",import.meta.url),"utf8");
 assert.match(route,/planDataCopasRepair\(master\|\|\[\],copas\|\|\[\],scope,dryRun\)/);
 assert.match(route,/masterSuggestionRows:plan.masterSuggestionRows/);
 assert.match(ui,/Saran artikel dari Master/);
 assert.match(ui,/Saran tidak masuk tombol perbaikan otomatis/);
});

test("UI shows Master article suggestions and no apply button for advisory-only issues",async()=>{
 const React=require("react"),{act,create}=require("react-test-renderer");
 const src=fs.readFileSync(new URL("../components/data-copas-repair.tsx",import.meta.url),"utf8");
 const transpiled=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const ui={exports:{}};new Function("require","module","exports",transpiled)(id=>id==="./copas-voucher-cleanup"?{default:()=>React.createElement("voucher-cleanup")}:require(id),ui,ui.exports);
 const plan=planDataCopasRepair(master,[copas("SDXE10 500G G25")],"all",true);
 const response={...plan,repairRows:plan.candidates.length,repairItems:plan.candidates,repairItemsTotal:0,planId:"test-plan"};
 const beforeFetch=globalThis.fetch;const beforeAct=globalThis.IS_REACT_ACT_ENVIRONMENT;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const calls=[];globalThis.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));return {ok:true,json:async()=>response}};
 let view;
 const rendered=node=>typeof node==="string"?node:Array.isArray(node)?node.map(rendered).join(""):node?.children?rendered(node.children):"";
 try{
   await act(async()=>{view=create(React.createElement(ui.exports.default))});
   await act(async()=>{view.root.findAllByType("button").find(b=>rendered(b).includes("Cek Data Copas")).props.onClick();await new Promise(r=>setImmediate(r))});
   const output=rendered(view.toJSON());
   assert.match(output,/Saran artikel dari Master/);
   assert.match(output,/SDXE10-500G-G25/);
   assert.match(output,/Saran tidak masuk tombol perbaikan otomatis/);
   assert.equal(view.root.findAllByType("button").some(b=>rendered(b).includes("Baris Sekarang")),false);
   assert.deepEqual(calls,[{action:"repair-copas",scope:"all",dryRun:true}]);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=beforeFetch;globalThis.IS_REACT_ACT_ENVIRONMENT=beforeAct}
});
