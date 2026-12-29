import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildHomeCategoryPicturePages} from "../lib/m238-home-category-picture.ts";
const products=Array.from({length:70},(_,i)=>({id:String(i),name:"Product "+i,article:"SKU"+i,brand:"",vendor:"",qty:1,value:100}));
const data={categoryLabel:"VAS",groupLabel:"Qoala",periodLabel:"Desember 2026",qty:70,total:7000,unit:"qty",groups:[{label:"Qoala",qty:70,value:7000,products}],mode:"products"};
test("photo pages preserve every product and repeat group heading",()=>{
 const pages=buildHomeCategoryPicturePages(data);assert.ok(pages.length>1);
 assert.deepEqual(pages.flatMap(page=>page.rows.filter(r=>r.kind==="product").map(r=>r.product.id)),products.map(p=>p.id));
 for(const page of pages){assert.equal(page.rows[0].kind,"group");assert.equal(page.rows[0].group.label,"Qoala")}
 assert.equal(pages[1].rows[0].continued,true);
});
test("selected Telkomsel-sized category (19 packages) fits the approved single card",()=>{
 const selected={...data,groupLabel:"Telkomsel",qty:19,total:1900,groups:[{label:"Telkomsel",qty:19,value:1900,products:products.slice(0,19)}]};
 const pages=buildHomeCategoryPicturePages(selected);
 assert.equal(pages.length,1);
 assert.equal(pages[0].rows.length,20);
 assert.deepEqual(pages[0].rows.filter(r=>r.kind==="product").map(r=>r.product.id),selected.groups[0].products.map(p=>p.id));
});
test("measured tall rows split safely and preserve all records",()=>{
 const selected={...data,qty:19,total:1900,groups:[{label:"Qoala",qty:19,value:1900,products:products.slice(0,19)}]};
 const pages=buildHomeCategoryPicturePages(selected,row=>row.kind==="product"?400:56);
 assert.ok(pages.length>1);
 for(const page of pages){assert.equal(page.rows[0].kind,"group");assert.ok(page.rows.reduce((h,row)=>h+(row.kind==="product"?400:56),0)<=3500)}
 assert.deepEqual(pages.flatMap(page=>page.rows.filter(r=>r.kind==="product").map(r=>r.product.id)),selected.groups[0].products.map(p=>p.id));
});
test("summary shows categories and excludes SKU-level rows",()=>{
 const pages=buildHomeCategoryPicturePages({...data,mode:"summary"});assert.equal(pages.length,1);assert.deepEqual(pages[0].rows,[{kind:"summary",group:data.groups[0]}]);
});
test("empty category retains explicit empty row and no fabricated products",()=>{
 const pages=buildHomeCategoryPicturePages({...data,qty:0,total:0,groups:[{label:"Qoala",qty:0,value:0,products:[]}]});
 assert.deepEqual(pages[0].rows.map(r=>r.kind),["group","empty"]);
});
test("image share uses browser file share + PNG fallback; exact share input drives preview invalidation",()=>{
 const app=readFileSync(new URL("../components/mobile-dashboard-app.tsx",import.meta.url),"utf8");
 const sheet=app.slice(app.indexOf("function HomeCategoryDetailSheet("),app.indexOf("export function HomeScreen("));
 assert.match(sheet,/photos\?\.input===shareInput/);
 assert.match(sheet,/makeHomeCategoryPictures\(shareInput\)/);
 assert.match(sheet,/navigator\.share\(\{files,title:/);
 assert.match(sheet,/download=\{currentPhotos\[photoIndex\]\.file\.name\}/);
 assert.match(sheet,/URL\.revokeObjectURL\(url\)/);
});
