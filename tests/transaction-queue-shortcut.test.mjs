import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import {createRequire} from "node:module";import React from "react";import {act,create} from "react-test-renderer";import ts from "typescript";
const req=createRequire(import.meta.url);
const source=name=>fs.readFileSync(new URL("../"+name,import.meta.url),"utf8");
function load(name,mocks={}){const m={exports:{}};new Function("require","module","exports",ts.transpileModule(source(name),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(id=>mocks[id]??(id.endsWith(".css")?{}:req(id)),m,m.exports);return m.exports.default}
test("one-tap cart icon links protected transaction queue in mobile and desktop header",async()=>{
 const Icon=load("components/transaction-queue-shortcut.tsx");let view;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 try{await act(async()=>{view=create(React.createElement(Icon))});const link=view.root.findByType("a");assert.equal(link.props.href,"/transaction-queue");assert.equal(link.props["aria-label"],"Buka Antrean Transaksi");
 assert.match(source('components/mobile-dashboard-app.tsx'),/TransactionQueueShortcut count=\{[^}]+\}\/><button/);
 assert.ok(source("components/mobile-dashboard-app.tsx").includes('aria-label="Share"'));
 assert.match(source("components/dashboard-v3.tsx"),/<TransactionQueueShortcut desktop\/>/);
 assert.match(source("components/transaction-queue-shortcut.module.css"),/\.mobile/);
 }finally{if(view)await act(async()=>view.unmount())}
});
test("home preview cart opens the actual transaction demo via hash navigation",async()=>{
 const Icon=load("components/transaction-queue-shortcut.tsx");
 const Page=load("components/transaction-queue-preview-home.tsx",{"./transaction-queue":()=>React.createElement("div",{"data-test":"queue-demo"}),"./transaction-queue-shortcut":Icon});
 const handlers=new Map(),oldLocation=globalThis.location,oldWindow=globalThis.window;
 globalThis.location={hash:""};globalThis.window={scrollTo(){},addEventListener:(k,h)=>handlers.set(k,h),removeEventListener:k=>handlers.delete(k)};
 let view;try{await act(async()=>{view=create(React.createElement(Page))});assert.equal(view.root.findByProps({"aria-label":"Buka Antrean Transaksi"}).props.href,"#antrean");globalThis.location.hash="#antrean";await act(async()=>handlers.get("hashchange")());assert.ok(view.root.findByProps({"data-test":"queue-demo"}));globalThis.location.hash="";await act(async()=>handlers.get("hashchange")());assert.ok(view.root.findByProps({"aria-label":"Buka Antrean Transaksi"}))}
 finally{if(view)await act(async()=>view.unmount());globalThis.location=oldLocation;globalThis.window=oldWindow}
});

test("cart shows active queue count only when positive and opens queue detail when tapped",async()=>{
 const Icon=load("components/transaction-queue-shortcut.tsx");let view;
 try{await act(async()=>{view=create(React.createElement(Icon,{count:2}))});const link=view.root.findByType("a");assert.equal(link.props.href,"/transaction-queue?view=queue");assert.match(link.props["aria-label"],/2 antrean aktif/);assert.equal(view.root.findByType("span").props.children[0],2);await act(async()=>view.update(React.createElement(Icon,{count:0})));assert.equal(view.root.findByType("a").props.href,"/transaction-queue");assert.equal(view.root.findAllByType("span").length,0)}finally{if(view)await act(async()=>view.unmount())}
});
