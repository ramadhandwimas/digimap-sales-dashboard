import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildOverviewCategoryGroups} from "../lib/m238-category-products.ts";

const row=(article,name,type,qty,value,brand="APPLE",vendor="")=>[null,null,null,null,article,name,type,qty,value,null,brand,null,null,vendor];
const build=(rows,seed=[])=>buildOverviewCategoryGroups(rows,r=>String(r[6]),Number,seed);
test("device models aggregate identical SKU and preserve signed return totals",()=>{
 const rows=[row("A","iPhone 18 256GB","iPhone",3,600),row("A","iPhone 18 256GB","iPhone",-1,-200),row("B","iPhone 18 512GB","iPhone",1,300),row("C","iPad Air","iPad",1,150)];
 const groups=build(rows),iphone=groups.find(g=>g.label==="iPhone");
 assert.equal(iphone.qty,3);assert.equal(iphone.value,700);assert.equal(iphone.products.length,2);
 assert.deepEqual(iphone.products.find(p=>p.article==="A"),{id:"sku:A",name:"iPhone 18 256GB",article:"A",brand:"APPLE",vendor:"",qty:2,value:400});
 assert.equal(groups.reduce((s,g)=>s+g.value,0),850);
});
test("accessories match existing groups and retain products with or without SKU",()=>{
 const groups=build([row("A1","Adapter 35W","Adapter",2,400,"IBACKS","IBACKS"),row("","Adapter 35W","Adapter",1,200,"DINO","DINO"),row("","Adapter 35W","Adapter",-1,-200,"DINO","DINO"),row("C1","Case","Case",-1,-90,"DINO")]);
 const adapter=groups.find(g=>g.label==="Adapter");
 assert.equal(adapter.products.length,2);assert.equal(adapter.qty,2);assert.equal(adapter.value,400);
 assert.equal(groups.find(g=>g.label==="Case").products[0].value,-90);
});
test("VAS keeps seeded empty providers and reconciles product and provider totals",()=>{
 const groups=build([row("Q1","Qoala Protect","Qoala",2,400),row("Q2","Qoala Care","Qoala",1,150),row("T1","Halo iPhone","Telkomsel",2,300)],["Qoala","Telkomsel","XL","Indosat"]);
 assert.equal(groups.length,4);assert.deepEqual(groups.find(g=>g.label==="XL").products,[]);
 for(const group of groups){assert.equal(group.products.reduce((s,p)=>s+p.qty,0),group.qty);assert.equal(group.products.reduce((s,p)=>s+p.value,0),group.value)}
});
test("Home drill-down uses same period aggregate, exact tapped group and no extra requests",()=>{
 const route=readFileSync(new URL("../app/api/overview/route.ts",import.meta.url),"utf8");
 const app=readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 assert.match(route,/selected=periodRows\.filter\(r=>kind\(r\)===category\)/);
 assert.match(route,/buildOverviewCategoryGroups\(selected,row=>/);
 assert.match(app,/export function HomeScreen\(/);
 assert.match(app,/openCategoryDetail\(category,item\.label\)/);
 assert.match(app,/openCategoryDetail\(category\)/);
 assert.match(app,/categoryPick\?\.scope===categoryScope/);
 const sheet=app.slice(app.indexOf("function HomeCategoryDetailSheet("),app.indexOf("function HomeScreen("));
 assert.match(sheet,/groups\.find\(group=>group\.label===selection\.group\)/);
 assert.match(sheet,/Rincian produk belum tersedia/);
 assert.doesNotMatch(sheet,/\b(fetch|cachedJson|swrJson)\s*[<(]/);
});
