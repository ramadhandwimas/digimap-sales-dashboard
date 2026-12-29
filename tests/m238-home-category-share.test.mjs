import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildHomeCategoryShare} from "../lib/m238-home-category-share.ts";

const groups=[{label:"Qoala",qty:262,value:586020000},{label:"Telkomsel",qty:176,value:337295200},{label:"XL",qty:67,value:73999500},{label:"Indosat",qty:8,value:6000000}];
const input={categoryLabel:"VAS",groupLabel:null,periodLabel:"Desember 2026",unit:"qty",qty:513,total:1003314700,groups,mode:"summary"};
test("real screenshot example reconciles total and categories",()=>{
 const share=buildHomeCategoryShare(input);
 assert.equal(share.messages.length,1);
 assert.match(share.fullText,/PENJUALAN VAS/);
 assert.match(share.fullText,/Rp1\.003\.314\.700 \| 513 qty/);
 assert.match(share.fullText,/Qoala — 262 qty \| Rp586\.020\.000/);
 assert.match(share.fullText,/Indosat — 8 qty \| Rp6\.000\.000/);
});
test("detail sends selected group, exact products, SKU and negative returns",()=>{
 const share=buildHomeCategoryShare({...input,groupLabel:"Qoala",qty:1,total:600,groups:[{label:"Qoala",qty:1,value:600,products:[{id:"1",article:"X1",name:"Proteksi A",brand:"",vendor:"",qty:2,value:1000},{id:"2",article:"X2",name:"Proteksi B",brand:"",vendor:"",qty:-1,value:-400}]}],mode:"products"});
 assert.match(share.fullText,/PENJUALAN QOALA/);
 assert.match(share.fullText,/Proteksi A \[X1\] — 2 qty \| Rp1\.000/);
 assert.match(share.fullText,/Proteksi B \[X2\] — -1 qty \| -Rp400/);
 assert.doesNotMatch(share.fullText,/Telkomsel/);
});
test("long product lists are partitioned without dropping anything, each WA URL is short",()=>{
 const products=Array.from({length:150},(_,i)=>({id:String(i),article:`SKU-${i}`,name:`Product ${i} Case iPhone Burgundy`,brand:"",vendor:"",qty:1,value:100}));
 const share=buildHomeCategoryShare({...input,categoryLabel:"Accessories",groupLabel:null,qty:150,total:15000,groups:[{label:"Case",qty:150,value:15000,products}],mode:"products"});
 assert.ok(share.messages.length>1);
 for(const message of share.messages){assert.ok(encodeURIComponent(message).length<=1800,message.length.toString());assert.match(message,/Desember 2026/)}
 for(const product of products){assert.equal(share.messages.filter(message=>message.includes("["+product.article+"]")).length,1)}
});
test("share uses current group and all period products, never only displayed search results",()=>{
 const app=readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 const sheet=app.slice(app.indexOf("function HomeCategoryDetailSheet("),app.indexOf("export function HomeScreen("));
 assert.match(sheet,/groups:selectedGroups,mode:effectiveMode/);
 assert.match(sheet,/periodLabel:overview.label/);
 assert.match(sheet,/https:\/\/wa\.me\/\?text=/);
 assert.match(sheet,/navigator.clipboard.writeText\(sharePayload.fullText\)/);
 assert.doesNotMatch(sheet,/buildHomeCategoryShare\([^;]+filtered/);
});
