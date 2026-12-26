import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
const req=createRequire(import.meta.url);
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const modules=new Map();
const load=p=>{
 if(modules.has(p))return modules.get(p).exports;
 const mod={exports:{}};modules.set(p,mod);
 const code=ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function("require","module","exports",code)(id=>{
  if(id.endsWith(".module.css"))return {default:new Proxy({}, {get:(_,key)=>String(key)})};
  if(id.startsWith("@/"))return load(id.slice(2)+".ts");
  if(id.startsWith("./"))return load(p.substring(0,p.lastIndexOf("/")+1)+id.slice(2)+".ts");
  return req(id);
 },mod,mod.exports);
 return mod.exports;
};
const {default:Picker}=load("components/transaction-device-picker.tsx");
const product=(color,available,capacity="256GB")=>({id:"D:"+color+capacity,sku:"SKU-"+color+capacity,name:"MacBook Air M5 "+color,brand:"Apple",category:"Device",price:18999000,soh:available,availableStock:available,deviceMeta:{lob:"Mac",model:"MacBook Air",chip:"M5",size:"13 inch",ram:"16GB",capacity,color}});
const render=products=>renderToStaticMarkup(React.createElement(Picker,{products,onAdd(){},onStockRefresh(){},stockUpdated:"Contoh"}));
test("single MacBook configuration uses a short spec summary, not five selection groups",()=>{
 const html=render([product("Midnight",5)]);
 assert.equal((html.match(/<fieldset/g)||[]).length,2);
 for(const spec of ["M5","13 inch","16GB","256GB","Midnight"])assert.ok(html.includes(spec));
 assert.equal((html.match(/5 tersedia/g)||[]).length,1);
 assert.match(html,/Rp/);assert.match(html,/Tambah ke Keranjang/);
});
test("only meaningful options render; unavailable SKU is disabled and stock is explicit",()=>{
 const html=render([product("Midnight",5),product("Silver",0),product("Midnight",2,"512GB")]);
 assert.match(html,/<legend>Konfigurasi \(RAM \/ SSD\)<\/legend>/);
 assert.match(html,/<legend>Warna<\/legend>/);
 assert.match(html,/aria-label="Warna Silver · Stok 0" disabled/);
 assert.doesNotMatch(html,/<legend>(Chip|RAM|Ukuran)<\/legend>/);
 assert.match(render([product("Midnight",0)]),/class="primaryWide" disabled/);
});
test("checkout cannot cover picker and device top-level categories are not duplicated",()=>{
 const css=read("components/transaction-queue.module.css"),queue=read("components/transaction-queue.tsx");
 assert.match(css,/\.posLayout\[data-picker-open=true\] \.posCheckout\{position:static/);
 assert.match(queue,/data-picker-open=\{pickerOpen\?"true":undefined\}/);
 assert.match(queue,/!\(category==="Device"&&!query.trim\(\)\)\?<div className=\{styles.chips\}/);
});
test("all product families follow model, configuration and color, retaining exact original SKU",()=>{
 const {uniformPickerView,uniformPickerMeta}=load("lib/transaction-device-picker.ts");
 const {demoCatalog}=load("lib/transaction-queue-demo.ts");
 const mac=uniformPickerView(demoCatalog,{lob:"Mac",model:"MacBook Air · 13 inch · M5",fields:{configuration:"16GB · 512GB",color:"Midnight"}});
 assert.equal(mac.selected.sku,"TEST-MAC-512");
 assert.equal(mac.selected.deviceMeta.ram,"16GB");
 assert.deepEqual(mac.fields.map(f=>f.key),["configuration","color"]);
 assert.ok(mac.models.includes("MacBook Air · 15 inch · M5"));
 const ipad=uniformPickerView(demoCatalog,{lob:"iPad",model:"iPad 11",fields:{configuration:"128GB · Cellular",color:"Silver"}});
 assert.equal(ipad.selected.sku,"TEST-IPAD-CELL");
 assert.deepEqual(ipad.fields.map(f=>f.key),["configuration","color"]);
 const watch=uniformPickerView(demoCatalog,{lob:"Watch",model:"Apple Watch Series 11",fields:{configuration:"46mm · GPS",color:"Silver"}});
 assert.equal(watch.selected.sku,"TEST-WATCH-46");
 assert.deepEqual(watch.fields.map(f=>f.key),["configuration","color"]);
 const pods=uniformPickerView(demoCatalog,{lob:"AirPods",model:"AirPods 5",fields:{configuration:"WC"}});
 assert.equal(pods.selected.sku,"TEST-MKFT4");
 assert.deepEqual(pods.fields.map(f=>f.key),["configuration"]);
 const original=product("Midnight",5);
 const named=uniformPickerMeta({...original,deviceMeta:{...original.deviceMeta,model:"MacBook Air 13 M5",configuration:"16GB/256GB"}});
 assert.equal(named.model,"MacBook Air 13 M5");
 assert.equal(named.configuration,"16GB · 256GB");
});
