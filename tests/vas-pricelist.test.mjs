import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const require=createRequire(import.meta.url),XLSX=require("xlsx");
function load(name,local={}){
 const source=fs.readFileSync(new URL(`../lib/${name}.ts`,import.meta.url),"utf8"),module={exports:{}};
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 new Function("require","module","exports",code)(id=>Object.hasOwn(local,id)?local[id]:require(id),module,module.exports);
 return module.exports;
}
const parser=load("vas-pricelist",{"./accessory-pricelist":load("accessory-pricelist")});
const master=[["Brand","SAP Article","SAP Description","Product Category","Type","Product Group","Core"]];
const h=["Brand","SAP Article","SAP Description","Reference SRP","Current SRP Cash","Repricing Cash","BR","Remarks"];
function sample(rows=[]){
 const w=XLSX.utils.book_new(),add=(name,items)=>XLSX.utils.book_append_sheet(w,XLSX.utils.aoa_to_sheet(items),name);
 add("Repricing ",[["Update"],[],h,...rows]);
 add("B18G24 - Qoala (4 Dec - 31 Dec)",[h.filter(c=>c!=="Repricing Cash"),["Qoala","KLAQA001","Promo contoh",250000,250000,"","Valid sesuai file"]]);
 add("TAMAT - Event Article",[h,["Telkomsel","TSLEXPIRED","Promo lama",90000,90000,90000]]);
 add("NEW Indosat Articles",[["OLD SAP NAME","SRP","NEW ARTICLE","SRP"],["IDTOLD",1,"Nama baru",1]]);
 add("Sheet2",[h,["XL","XXLUNVERIFIED","Tab bantu",99000,99000,99000]]);
 return XLSX.write(w,{type:"array",bookType:"xlsx"});
}
test("reads active VAS sheets without Category, excludes expired, trade-in and code-mapping sheets",()=>{
 const parsed=parser.parseVasPricelist(sample([
  ["Telkomsel"," TSL QA 001","Halo",100000,100000,110000],
  ["XXL","XXLQA001","MyPrio",99000,99000,99000],
  ["Indosat","IDTQA001","Paket Platinum",90000,"90.000","90,000"],
 ]));
 const plan=parser.planVasPricelist(parsed,master);
 assert.deepEqual(plan.entries.map(r=>r.provider),["TELKOMSEL","XL","INDOSAT","QOALA"]);
 assert.deepEqual(plan.entries.map(r=>r.repricing),[110000,99000,90000,null]);
 assert.deepEqual(plan.rows.map(r=>[r[1],r[3],r[5]]),[["TSLQA001","PROVIDER","VAS"],["XXLQA001","PROVIDER","VAS"],["IDTQA001","PROVIDER","VAS"],["KLAQA001","PROTEKSI","VAS"]]);
 assert.deepEqual(plan.skipped,["TAMAT - Event Article","NEW Indosat Articles","Sheet2"]);
 assert.equal(parser.planVasPricelist(parsed,[...master,...plan.rows]).rows.length,0);
});
test("preserves Accessories, detects conflicts and suspicious prices instead of correcting them",()=>{
 const p=parser.planVasPricelist(parser.parseVasPricelist(sample([
  ["XXL","XXL001","Contoh XL",100000,100000,100],
  ["Telkomsel","TSL001","Konflik",100000,100000,100000],
  ["Telkomsel","TSL001","Konflik",100000,100000,150000],
  ["XL","IDT001","Salah merek",50000,50000,50000],
  ["Indosat","IDTOLD","Sudah ada",100000,100000,100000],
 ])),[...master,["Contoh","IDTOLD","Accessories existing","CHARGER","","ACCESSORIES","APPLE"]]);
 assert.deepEqual(p.rows.map(r=>r[1]),["KLAQA001"]);
 assert.equal(p.entries.find(r=>r.article==="XXL001").repricing,100);
 assert.equal(p.entries.filter(r=>r.status==="review").length,4);
});
if(process.env.VAS_PRIVATE_FIXTURE)test("the supplied workbook parses without changing the legacy parser",()=>{
 const b=fs.readFileSync(process.env.VAS_PRIVATE_FIXTURE);const p=parser.parseVasPricelist(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 const plan=parser.planVasPricelist(p,master);
 assert.equal(p.rows.length,448);assert(plan.rows.length>350);
 assert(plan.entries.some(r=>r.status==="review"&&r.reason.includes("jauh di bawah")));
 assert(plan.skipped.some(x=>x.startsWith("TAMAT")));
 console.log(JSON.stringify({read:p.rows.length,unique:plan.entries.length,review:plan.entries.filter(r=>r.status==="review").length,providerCounts:Object.fromEntries([...new Set(p.rows.map(r=>r.provider))].map(k=>[k,p.rows.filter(r=>r.provider===k).length]))}));
});
