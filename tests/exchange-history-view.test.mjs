import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";import {createRequire} from "node:module";const req=createRequire(import.meta.url),mods=new Map();
function load(file){if(mods.has(file))return mods.get(file).exports;const m={exports:{}};mods.set(file,m);new Function("require","module","exports",ts.transpileModule(fs.readFileSync(new URL("../lib/"+file+".ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>id.startsWith("./")?load(id.slice(2)):req(id),m,m.exports);return m.exports}
const {buildExchangeHistory}=load("exchange-history-view");
const detail=(q,art,orig=3)=>["op","2026-12-05","actor","CONFIRMED","partial","2026-12-01","M238","S","10001",art,100,orig,orig*100,q,q*100,art,"formula"];
const source=(inv,day,store="M238")=>[day,"S","Sales",inv,"ART","Item","Device",2,400,"","","","","","",store];
const log=(reason,inv)=>["operation"+inv,"2026-12-06","actor",reason,2,"hash",...source(inv,"2026-12-01")];
test("groups partial lines, zero quantities and prior/current legacy evidence without duplicate sources",()=>{
 const state={details:[detail(2,"A"),detail(0,"B")],legacy:["10002","10003","10004"],history:[["2026-12","10005","2027-01-01"],["2026-11","10006"]]};
 const sources=[[source("10002","2026-12-03"),source("10003","2026-11-03")],[source("10002","2026-12-03")]];
 const data=buildExchangeHistory("2026-12",state,[log("cancel","10007"),log("exchange","10008")],sources);
 assert.deepEqual(data.pending,["10004"]);assert.equal(data.rows.length,5);
 const item=data.rows.find(r=>r.invoice==="10001");assert.equal(item.status,"Exchange sebagian");assert.equal(item.items[1].status,"No Exchange (barang tetap dihitung)");
 assert.equal(data.rows.find(r=>r.invoice==="10002").items.length,1);assert.equal(data.rows.find(r=>r.invoice==="10002").items[0].exchangeQty,null);
 assert.equal(data.rows.find(r=>r.invoice==="10005").date,null);
 assert.equal(data.rows.find(r=>r.invoice==="10007").status,"Cancel");
 assert.equal(data.rows.find(r=>r.invoice==="10008").status,"Exchange (Log)");
 assert.equal(buildExchangeHistory("2026-11",state,[],sources).rows.length,2);
});
test("history route is authenticated GET-only and UI remains inside existing Kasir exchange screen",()=>{
 const read=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8");
 const route=read("app/api/exchange-history/route.ts"),ui=read("components/exchange-detail-input.tsx");
 assert.match(route,/verifySessionToken/);assert.match(route,/export async function GET/);assert.doesNotMatch(route,/export async function POST|acquireCopasLock|sheetRequestOnce/);
 assert.match(read("components/exchange-invoice-input.tsx"),/<ExchangeHistoryView disabled=/);assert.match(ui,/type="month"/);assert.match(ui,/api\/exchange-history\?period=/);
});

test("UI requests selected month and renders/filter invoice histories without POST",async()=>{
 const React=(await import("react")).default,{act,create}=await import("react-test-renderer");globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const old=globalThis.fetch,calls=[];let view;
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return{ok:true,json:async()=>({period:"2026-11",rows:[{key:"one",invoice:"10001",date:"2026-11-03",store:"M238",status:"Cancel",source:"Log",confirmedBy:"Cashier",items:[{article:"A",description:"Charger",salesName:"Staff Name",salesId:"S123",confirmedBy:"Cashier",originalQty:2,exchangeQty:null,amount:200,status:"Cancel"}]}],pending:["10002"]})}};
 const module={exports:{}};
 new Function("require","module","exports",ts.transpileModule(fs.readFileSync(new URL("../components/exchange-detail-input.tsx",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(req,module,module.exports);
 const text=n=>typeof n==="string"?n:Array.isArray(n)?n.map(text).join(""):n?.children?text(n.children):"";
 try{await act(async()=>{view=create(React.createElement(module.exports.ExchangeHistoryView))});await act(async()=>view.root.findByProps({"aria-label":"Bulan riwayat exchange"}).props.onChange({target:{value:"2026-11"}}));await act(async()=>view.root.findByProps({"aria-label":"Cek Riwayat Exchange"}).props.onClick());assert.equal(calls[0].url,"/api/exchange-history?period=2026-11");assert.equal(calls[0].options.method,undefined);assert.match(text(view.toJSON()),/10001/);assert.match(text(view.toJSON()),/2026-11-03/);assert.match(text(view.toJSON()),/Cancel/);assert.match(text(view.toJSON()),/Charger/);assert.match(text(view.toJSON()),/Sales\/pemilik transaksi: Staff Name/);assert.match(text(view.toJSON()),/Dikonfirmasi oleh: Cashier/);await act(async()=>view.root.findByProps({"aria-label":"Cari invoice riwayat"}).props.onChange({target:{value:"888"}}));assert.doesNotMatch(text(view.toJSON()),/10001/)}finally{if(view)await act(async()=>view.unmount());globalThis.fetch=old}
});

test("sales identity exact matching and separate confirmation, archive and log actors",()=>{
 const match=(id,name,article="A",day="2026-12-01",store="M238")=>{const row=source("10001",day,store);row[1]=id;row[2]=name;row[4]=article;row[15]=store;return row};
 const dA=detail(2,"A"),dB=detail(0,"B");dA[2]="Cashier One";dB[7]="OLD-ID";dB[2]="Cashier Two";
 const ar=source("10005","2026-12-02");const pending=source("10002","2026-12-03");
 const data=buildExchangeHistory("2026-12",{details:[dA,dB],legacy:["10002"],history:[["2026-12","10005","2027-01-01","Archive Operator"]]},[log("cancel","10007")],[[match("S","Correct Sales"),match("S","Wrong Store","A","2026-12-01","M255"),match("S","Wrong Day","A","2026-12-02"),match("X","Wrong ID"),ar,pending],[match("S","Correct Sales")]]);
 const row=data.rows.find(r=>r.invoice==="10001");assert.equal(row.items[0].salesName,"Correct Sales");assert.equal(row.items[0].description,"Item");assert.equal(row.items[0].confirmedBy,"Cashier One");assert.equal(row.items[1].salesId,"OLD-ID");assert.equal(row.items[1].salesName,null);assert.equal(row.confirmedBy,null);
 const archived=data.rows.find(r=>r.invoice==="10005");assert.equal(archived.confirmedBy,"Archive Operator");assert.equal(archived.items[0].salesName,"Sales");
 const pendingRow=data.rows.find(r=>r.invoice==="10002");assert.equal(pendingRow.confirmedBy,null);assert.equal(pendingRow.items[0].salesName,"Sales");assert.equal(pendingRow.items[0].exchangeQty,null);
 const logged=data.rows.find(r=>r.invoice==="10007");assert.equal(logged.items[0].salesName,"Sales");assert.equal(logged.confirmedBy,"actor");
 const conflict=buildExchangeHistory("2026-12",{details:[dA],legacy:[],history:[]},[],[[match("S","One")],[match("S","Another")]]);assert.equal(conflict.rows[0].items[0].salesName,null);assert.equal(conflict.rows[0].items[0].salesId,"S");
});

test("compile uses read-only history then separately previews and explicitly confirms archive; pending never included",async()=>{
 const React=(await import("react")).default,{act,create}=await import("react-test-renderer");globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const old=globalThis.fetch,calls=[];let view;
 const history={period:"2025-11",rows:[{key:"one",invoice:"10001",date:"2025-11-03",store:"M238",status:"No Exchange / Pending (Kolom Y)",source:"RAW SalesPerson · Kolom Y",confirmedBy:null,items:[{article:"A",description:"Charger",salesName:"Staff Name",salesId:"S123",confirmedBy:null,originalQty:2,exchangeQty:null,amount:200,status:"Tidak diketahui"}]}],pending:["10002"]};
 globalThis.fetch=async(url,options)=>{calls.push({url,options});const body=options.body?JSON.parse(options.body):null;return{ok:true,json:async()=>body?.action==="check"?{planId:"review",invoices:["10001"],newInvoices:["10001"],alreadyArchived:0,clearRows:[2],pending:["10002"],kept:[]}:body?.action==="archive"?{message:"Arsip tersimpan"}:history}};
 const module={exports:{}};
 new Function("require","module","exports",ts.transpileModule(fs.readFileSync(new URL("../components/exchange-detail-input.tsx",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(req,module,module.exports);
 const text=n=>typeof n==="string"?n:Array.isArray(n)?n.map(text).join(""):n?.children?text(n.children):"";
 const button=label=>view.root.findAllByType("button").find(b=>text(b).includes(label));
 try{await act(async()=>{view=create(React.createElement(module.exports.ExchangeHistoryView,{enableArchive:true}))});assert.match(calls[0].url,/api\/exchange-history\?period=20\d{2}-\d{2}/);assert.equal(calls[0].options.method,undefined);calls.length=0;await act(async()=>view.root.findByProps({"aria-label":"Bulan riwayat exchange"}).props.onChange({target:{value:"2025-11"}}));await act(async()=>view.root.findByProps({"aria-label":"Cek Riwayat Exchange"}).props.onClick());
 assert.equal(calls.length,1);assert.equal(calls[0].options.method,undefined);assert.match(text(view.toJSON()),/Staff Name/);assert.match(text(view.toJSON()),/Charger/);assert.match(text(view.toJSON()),/Invoice tercatat/);assert.equal(button("Konfirmasi Arsip"),undefined);
 await act(async()=>button("Tinjau daftar untuk arsip").props.onClick());assert.equal(calls.length,2);assert.equal(JSON.parse(calls[1].options.body).action,"check");assert.equal(JSON.parse(calls[1].options.body).includeUnmatched,false);assert.match(text(view.toJSON()),/tetap di Y/);assert.match(text(view.toJSON()),/belum disimpan/);
 await act(async()=>button("Konfirmasi Arsip").props.onClick());assert.equal(JSON.parse(calls[2].options.body).action,"archive");assert.equal(JSON.parse(calls[2].options.body).planId,"review");assert.equal(JSON.parse(calls[2].options.body).includeUnmatched,false);assert.equal(calls[3].options.method,undefined);
 }finally{if(view)await act(async()=>view.unmount());globalThis.fetch=old}
 const route=fs.readFileSync(new URL("../app/api/exchange-archive/route.ts",import.meta.url),"utf8");assert.match(route,/if\(body.action==="archive"\)\{await acquireCopasLock/);assert.match(route,/isLoginDesignPreview\(\)\|\|!isPromoProduction/);assert.match(route,/body.includeUnmatched===true/);
});
