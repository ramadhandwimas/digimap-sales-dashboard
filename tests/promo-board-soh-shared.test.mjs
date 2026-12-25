import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const mods=new Map();
function load(name){if(mods.has(name))return mods.get(name);const m={exports:{}};new Function("module","exports","require",ts.transpileModule(fs.readFileSync(new URL("../lib/"+name+".ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>id==="./google-sheets"?{getSheetRanges:async(...args)=>{assert.equal(args[5],true);return input}}:load(id.slice(2)));mods.set(name,m.exports);return m.exports}
const input=[[["25-12-2026"]],[],[["SKU1","Phone",0],["SKU2","Phone",1],["SKU3","Phone",""],["SKU4","Phone","n/a"],["SKU5","Phone DEMO",6]],[],[],[],[]];
test("shared Pricelist SOH parser distinguishes known zero from invalid and missing quantity",async()=>{
 const {parsePromoSoh,readPromoSoh}=load("promo-board-soh"),s=await readPromoSoh("test","test",true);
 assert.deepEqual(s,parsePromoSoh(input));assert.equal(s.updated,"25-12-2026");assert.deepEqual(s.rows.map(r=>[r.article,r.qty]),[["SKU1",0],["SKU2",1]]);
});
