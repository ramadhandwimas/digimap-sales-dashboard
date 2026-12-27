import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const req=createRequire(import.meta.url);
function load(path,overrides={}){
 const src=fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};new Function("require","module","exports",js)(id=>id in overrides?overrides[id]:req(id),m,m.exports);return m.exports;
}
const invoices=load("lib/copas-invoices.ts");
const cutoff=load("lib/m238-cutoff-source.ts",{"./copas-invoices":invoices,"./m238-fast-sales":{},"./m238-week-periods":{}});
const row=(qty=1,invoice="DEMO-ETP-1",amount=150000)=>["2026-12-02","DEMO100","Staff Demo",invoice,"DEMO-ARTICLE","Aksesoris contoh","",qty,amount,"","","","","","","M238","Digimap"];
test("same nominal and different qty emits exact occurrence review, no append",()=>{
 assert.throws(()=>cutoff.chooseCutoffRows([row(2)],[row(1)],[row(2)],()=>false),err=>{
  assert.equal(err.differences[0].deltaAmount,0);
  const detail=err.differences[0].lineReview;
  assert.deepEqual(detail.spwVsCopas.rows[0],{invoice:"DEMO-ETP-1",article:"DEMO-ARTICLE",description:"Aksesoris contoh",staffId:"DEMO100",qty:1,amount:150000,occurrences:1});
  assert.equal(detail.copas.rows[0].qty,2);assert.equal(detail.raw.rows[0].qty,2);return true;
 });
});
test("occurrence review preserves duplicate mismatches without claiming RAW is different when identical",()=>{
 const spw=[row(1),row(1)],copas=[row(2),row(2)];
 assert.throws(()=>cutoff.chooseCutoffRows(spw,spw,copas,()=>false),err=>{
  const g=err.differences[0].lineReview;assert.equal(g.copas.rows[0].occurrences,2);assert.equal(g.spwVsCopas.rows[0].occurrences,2);assert.equal(g.raw.rows.length,0);assert.equal(g.spwVsRaw.rows.length,0);return true;
 });
 assert.deepEqual(cutoff.chooseCutoffRows(spw,spw,spw,()=>false),spw);
});
test("bounded response discloses truncated groups",()=>{
 const records=Array.from({length:151},(_,i)=>row(2,"DEMO-"+i));
 assert.throws(()=>cutoff.chooseCutoffRows([], [row(1)],records,()=>false),err=>{
  assert.equal(err.differences[0].lineReview.copas.rows.length,150);assert.equal(err.differences[0].lineReview.copas.omitted,1);return true;
 });
});

test("known discounted SPW estimated qty matches one exact historical occurrence without changing either source",()=>{
 const active=row(1),legacy=row(2),saved=row(2);
 const {rows,reconciled}=cutoff.reconcileBookedSpwQty([active],[legacy],[saved],new Set([active]),()=>false);
 assert.equal(reconciled.length,1);assert.equal(rows[0][7],2);assert.equal(active[7],1);assert.equal(legacy[7],2);assert.equal(saved[7],2);
 assert.deepEqual(cutoff.chooseCutoffRows([legacy],rows,[saved],()=>false),[legacy]);
});
test("never reuses historical qty for exact ratio, missing source, differing quantity/amount, duplicates, different staff or excluded invoice",()=>{
 const active=row(1),old=row(2),saved=row(2),check=(a,l,b,u=new Set(a),excluded=()=>false)=>cutoff.reconcileBookedSpwQty(a,l,b,u,excluded).reconciled.length;
 assert.equal(check([active],[old],[saved],new Set()),0);
 assert.equal(check([active],[old],[]),0);
 assert.equal(check([active],[row(3)],[saved]),0);
 assert.equal(check([active],[old],[row(2,"DEMO-ETP-1",149999)]),0);
 assert.equal(check([active,active.slice()],[old],[saved]),0);
 assert.equal(check([active],[old,old.slice()],[saved]),0);
 const other=saved.slice();other[1]="OTHER";assert.equal(check([active],[old],[other]),0);
 assert.equal(check([active],[old],[saved],new Set([active]),()=>true),0);
});
