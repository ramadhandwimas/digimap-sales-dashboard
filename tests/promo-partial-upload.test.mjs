import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const source=fs.readFileSync(new URL("../lib/promo-partial-upload.ts",import.meta.url),"utf8"),mod={exports:{}};
new Function("exports",ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
const {planPartialUpload}=mod.exports;
const item=(sapArticle,price)=>({sapArticle,price});
const bad=(sapArticle,code="INVALID_PERIOD",severity="BLOCKING")=>({sapArticle,code,severity});
test("partial upload updates valid items, preserves every excluded or absent active row and never adds a bad new SKU",()=>{
 const prior=[item("CONFLICT",100),item("ABSENT",101),item("CLEAN",102),item("ZERO",103)];
 const result=planPartialUpload([item(" conflict ",500),item("NEW-BAD",600),item("CLEAN",202),item("NEW-GOOD",300),item("ZERO",0)],[bad("CONFLICT"),bad("NEW-BAD")],{id:"active-version",products:prior},p=>!p.price);
 assert.deepEqual(result.products,[prior[0],prior[1],item("CLEAN",202),prior[3],item("NEW-GOOD",300)]);
 assert.deepEqual(result.summary,{baseId:"active-version",valid:2,kept:2,skipped:1,untouched:1});
});
test("partial upload stops when the base is missing, has ambiguous SKUs, a blocked item cannot be identified, or no valid incoming row remains",()=>{
 const active={id:"v1",products:[item("A",100)]};
 for(const value of [
  planPartialUpload([item("A",150)],[bad("B")],null),
  planPartialUpload([item("B",150)],[bad("B")],active),
  planPartialUpload([item("A",150)],[bad("")],active),
  planPartialUpload([item("A",150)],[bad("B")],{id:"v1",products:[item("A",100),item("a",110)]}),
  planPartialUpload([item("A",150),item("a",160)],[bad("B")],active),
 ])assert.equal(value,null);
});
