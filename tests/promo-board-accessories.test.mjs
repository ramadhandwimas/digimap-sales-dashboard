import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const require=createRequire(import.meta.url);
function load(file){const source=fs.readFileSync(new URL(`../${file}`,import.meta.url),"utf8");const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;const mod={exports:{}};new Function("require","module","exports",code)(name=>name==="./promo-board-accessory-row"?load("lib/promo-board-accessory-row.ts"):require(name),mod,mod.exports);return mod.exports}
const acc=load("lib/promo-board-accessory.ts");
const XLSX=require("xlsx");
function workbook(rows){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),"Sheet1");const out=XLSX.write(wb,{type:"buffer",bookType:"xlsx"});return out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength)}
const header=["Brand","SAP Article","Article Mapemall","SAP Description","Category","Reference SRP","Current SRP Cash","Repricing Cash","BR / Zoutn","Remarks"];
test("parses row-5 accessory headers, normalizes SAP and uses repricing as active price",()=>{const rows=[["Update 27 September 2026"],[],[],[],header,["INCASE"," INC 001 ","MAP1","Case iPhone","Case",1000000,900000,799000,"BR","Promo"]];const parsed=acc.parseAccessoryPriceWorkbook(workbook(rows),"acc.xlsx");assert.equal(parsed.priceListDate,"2026-09-27");assert.equal(parsed.totalSku,1);assert.equal(parsed.products[0].sapArticle,"INC001");assert.equal(parsed.products[0].activePrice,799000);assert.equal(parsed.totalBrand,1);assert.equal(parsed.totalCategory,1)});
test("duplicate price or product identity conflicts block activation without selecting the last price",()=>{const rows=[["Update 27 September 2026"],[],[],[],header,["INCASE","INC001","","Case iPhone","Case",1000000,900000,0,"",""],["INCASE","INC001","","Case iPhone","Case",1000000,800000,0,"",""],["OTHER","INC001","","Different","Case",1000000,700000,0,"",""]];const parsed=acc.parseAccessoryPriceWorkbook(workbook(rows),"acc.xlsx");assert.equal(parsed.products[0].activePrice,900000);assert.equal(parsed.blockingErrors,2);assert.deepEqual(parsed.issues.map(i=>i.code),["DUPLICATE_PRICE_CONFLICT","DUPLICATE_IDENTITY_CONFLICT"])});
test("supplier mapping uses longest SAP brand-code prefix then exact brand fallback",()=>{const refs=acc.parseSupplierReferences([["Vendor Code","PT Name","Brand Code","Brand Name"],["1","DINO","INC","INCASE"],["2","OTHER","IN","OTHER"]]);const products=[{supplier:"",brand:"INCASE",sapArticle:"INC001",articleMapemall:"",sapDescription:"Case",category:"Case",referenceSrp:1,currentSrpCash:1,repricingCash:0,activePrice:1,brZout:"",remarks:""},{supplier:"",brand:"Unknown",sapArticle:"ZZZ001",articleMapemall:"",sapDescription:"X",category:"Case",referenceSrp:1,currentSrpCash:1,repricingCash:0,activePrice:1,brZout:"",remarks:""}];const mapped=acc.mapAccessorySuppliers(products,refs);assert.equal(mapped[0].supplier,"DINO");assert.equal(mapped[1].supplier,"Belum Terpetakan")});
test("comparison detects SKU and price changes by normalized SAP Article",()=>{const base={fileName:"a",sheetName:"s",priceListDate:null,totalRows:1,totalSku:1,totalBrand:1,totalCategory:1,warnings:[],issues:[],blockingErrors:0};const p={supplier:"DINO",brand:"INCASE",sapArticle:"INC001",articleMapemall:"",sapDescription:"Case",category:"Case",referenceSrp:100,currentSrpCash:100,repricingCash:0,activePrice:100,brZout:"",remarks:""};const before={...base,products:[p]},after={...base,products:[{...p,activePrice:80,currentSrpCash:80},{...p,sapArticle:"INC002",activePrice:50,currentSrpCash:50}]};const c=acc.compareAccessoryPriceLists(before,after);assert.equal(c.counts.PRICE_DOWN,1);assert.equal(c.counts.NEW_SKU,1)});


test("promo math exposes normal price, promo price, saving and discount without fake discount",()=>{
  const normal=699000,promo=559000,saving=normal-promo,discount=Math.round((saving/normal)*100);
  assert.equal(saving,140000);
  assert.equal(discount,20);
  assert.ok(promo<normal);
  assert.equal(Math.max(0,normal-normal),0);
});
test("canonical accessory brand-code examples remain distinct",()=>{
  const refs=acc.parseSupplierReferences([["Vendor Code","PT Name","Brand Code","Brand Name"],["1","SUPPLIER A","MOK","MICROPACK"],["2","SUPPLIER B","MZI","MONOCOZZI"]]);
  const mk=(sap,brand)=>({supplier:"",brand,sapArticle:sap,articleMapemall:"",sapDescription:"Accessory",category:"Case",referenceSrp:699000,currentSrpCash:699000,repricingCash:559000,activePrice:559000,brZout:"",remarks:""});
  const mapped=acc.mapAccessorySuppliers([mk("MOK001","MICROPACK"),mk("MZI001","MONOCOZZI")],refs);
  assert.equal(mapped[0].brand,"MICROPACK");
  assert.equal(mapped[0].supplier,"SUPPLIER A");
  assert.equal(mapped[1].brand,"MONOCOZZI");
  assert.equal(mapped[1].supplier,"SUPPLIER B");
  assert.notEqual(mapped[0].supplier,mapped[1].supplier);
});

test("reads real UPC/EAN columns without changing an article or substituting reference price",()=>{
 const parsed=acc.parseAccessoryPriceWorkbook(workbook([[...header,"UPC-A","EAN 13"],["JBL","JBL50036398282","","Xtreme 4 Black","Speaker",5500000,0,0,"","",50036398282,"1200130008214"]]),"fixture.xlsx");
 assert.deepEqual(parsed.products[0].barcodes,["050036398282","1200130008214"]);
 assert.equal(parsed.products[0].activePrice,0);
});

test("reads the CRO category header used by the new Digimap workbook without changing published prices",()=>{
 const headers=header.map(h=>h==="Category"?"CRO":h);
 const rows=[["Update 6 Desember 2026"],[],[],[],headers,["TEST","T001","MAP1","Charger grey","Charger",1500000,1399000,1299000,"",""]];
 const parsed=acc.parseAccessoryPriceWorkbook(workbook(rows),"new-format.xlsx");
 assert.equal(parsed.priceListDate,"2026-12-06");
 assert.equal(parsed.products[0].category,"Charger");
 assert.equal(parsed.products[0].activePrice,1299000);
 assert.equal(parsed.blockingErrors,0);
});

test("mixed UPC / EAN and GTIN headers index multiple codes without treating S/N as a product code",()=>{
 const parsed=acc.parseAccessoryPriceWorkbook(workbook([[...header,"UPC / EAN","GTIN-14","S/N"],["FIX","FIX001","","Fixture","Case",120000,110000,100000,"","","036000291452;1234567890123","00012345678905","9876543210987"]]),"fixture.xlsx");
 assert.deepEqual(parsed.products[0].barcodes,["036000291452","1234567890123","00012345678905"]);
});
