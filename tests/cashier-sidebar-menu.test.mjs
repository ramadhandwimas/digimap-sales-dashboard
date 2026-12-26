import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import React from "react";
import {act,create} from "react-test-renderer";
import ts from "typescript";
const require=createRequire(import.meta.url);
const source=fs.readFileSync(new URL("../components/cashier-sidebar-menu.tsx",import.meta.url),"utf8");
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
const loaded={exports:{}};
new Function("require","module","exports",code)(require,loaded,loaded.exports);
const Menu=loaded.exports.default;
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const label=node=>node.props["data-menu-label"]||node.findAllByType("span").at(0)?.children.join("");
const buttons=view=>view.root.findAllByType("button");
const button=(view,name)=>buttons(view).find(node=>label(node)===name);
test("classic cashier shows seven rows initially and expands just one subgroup",async()=>{
 let view;const selections=[];
 await act(async()=>{view=create(React.createElement(Menu,{onSelect:item=>selections.push(item)}))});
 try{
  assert.deepEqual(buttons(view).map(label),["Antrean Transaksi","Daily Summary","Mading","Upload Data","Data Penjualan","Data Master","Cetak"]);
  await act(async()=>button(view,"Data Penjualan").props.onClick());
  assert.equal(button(view,"Data Penjualan").props["aria-expanded"],true);
  assert.ok(button(view,"Upload SPW"));assert.ok(button(view,"BNPL & Trade-In"));assert.ok(button(view,"Clear SPW (Admin)"));
  assert.equal(button(view,"Perbarui Master Device"),undefined);
  await act(async()=>button(view,"Data Master").props.onClick());
  assert.equal(button(view,"Upload SPW"),undefined);assert.ok(button(view,"Perbarui Master Device"));assert.ok(button(view,"Perbarui Master VAS"));assert.ok(button(view,"Perbaiki Data Copas"));
  await act(async()=>button(view,"Perbaiki Data Copas").props.onClick());assert.equal(selections.at(-1).key,"cashier-copas-repair");
  await act(async()=>button(view,"Cetak").props.onClick());assert.equal(button(view,"Perbaiki Data Copas"),undefined);
  await act(async()=>button(view,"Price Ticket").props.onClick());assert.equal(selections.at(-1).href,"/price-ticket?from=kasir");
  await act(async()=>button(view,"Tom & Jerry").props.onClick());assert.equal(selections.at(-1).href,"/tom-jerry");
  await act(async()=>button(view,"Cetak").props.onClick());assert.equal(buttons(view).length,7);
  await act(async()=>button(view,"Upload Data").props.onClick());assert.equal(selections.at(-1).href,"/price-upload?from=kasir");
  await act(async()=>button(view,"Antrean Transaksi").props.onClick());assert.equal(selections.at(-1).href,"/transaction-queue?from=kasir&view=queue");
 } finally {await act(async()=>view.unmount())}
});
