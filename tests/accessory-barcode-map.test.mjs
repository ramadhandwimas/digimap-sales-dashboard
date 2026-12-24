import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";

const require=createRequire(import.meta.url);
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="test@example.com";
process.env.GOOGLE_PRIVATE_KEY="test-key";
delete process.env.VERCEL_ENV;
delete process.env.CONTEXT;
const productionModule={exports:{}};
new Function("module","exports",ts.transpileModule(fs.readFileSync(new URL("../lib/promo-partial-upload.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(productionModule,productionModule.exports);
function loadRoute(sheets){
 const source=fs.readFileSync(new URL("../app/api/accessory-barcode-map/route.ts",import.meta.url),"utf8");
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const loadedModule={exports:{}};
 const mocks={
  "next/server":{NextResponse:{json:(body,options={})=>({body,...options})}},
  "@/lib/auth-session":{SESSION_COOKIE:"session",verifySessionToken:()=>({name:"Dwimas",nik:"22008157"})},
  "@/lib/accessory-pricelist-store":{MASTER_ID:"master"},
  "@/lib/google-sheets":sheets,
  "@/lib/promo-partial-upload":productionModule.exports,
 };
 new Function("require","module","exports",code)(name=>name in mocks?mocks[name]:require(name),loadedModule,loadedModule.exports);
 return loadedModule.exports;
}
const request=(body,origin=null)=>({cookies:{get:()=>({value:"ok"})},headers:{get:()=>origin},nextUrl:{origin:"https://preview.example"},json:async()=>body});

test("preview barcode map reads the latest UPC mapping",async()=>{
 let readRange="",writes=0;
 const route=loadRoute({ensureSheet:async()=>{writes++},getSheetRangesFresh:async(_id,ranges)=>{readRange=ranges[0];return [[["840171753325","KTSKS057336"],["840171753325","KTSKS057337"]]]},appendSheetValues:async()=>{}});
 const result=await route.GET(request(null));
 assert.equal(readRange,"'ACC Barcode Map Preview'!A2:B");assert.equal(writes,0);
 assert.equal(result.body.map["840171753325"],"KTSKS057337");
 assert.equal(result.body.isolated,true);
});

test("a learned UPC is appended without guessing another article",async()=>{
 let written;
 const route=loadRoute({ensureSheet:async()=>{},getSheetRangesFresh:async()=>[[]],appendSheetValues:async(...args)=>{written=args}});
 const result=await route.POST(request({barcode:"8 401717 53325",sapArticle:"KTSKS057336"}));
 assert.equal(result.body.barcode,"840171753325");
 assert.deepEqual(written[2][0].slice(0,2),["840171753325","KTSKS057336"]);
});

test("non-numeric labels cannot be stored as UPC mappings",async()=>{
 const route=loadRoute({ensureSheet:async()=>{},getSheetRangesFresh:async()=>[[]],appendSheetValues:async()=>{throw Error("must not write")}});
 const result=await route.POST(request({barcode:"JBLXTREME4BLKAS",sapArticle:"JBL50036398282"}));
 assert.equal(result.status,400);
});

test("main Cloudflare worker uses the production mapping and refuses to overwrite an existing match",async()=>{
 const route=loadRoute({ensureSheet:async()=>{throw Error("must not write")},getSheetRangesFresh:async(_id,[range])=>{assert.equal(range,"'ACC Barcode Map'!A2:B");return [[["0050036398282","JBL50036398282"]]]},appendSheetValues:async()=>{throw Error("must not write")}});
 const req=request({barcode:"050036398282",sapArticle:"JBL-OTHER"});req.nextUrl.hostname="m238-digimap-pim2-dashboard.ramadhandwimas13.workers.dev";
 const result=await route.POST(req);assert.equal(result.status,409);
});


test("canonical Netlify reads the confirmed production map, not the empty preview map",async()=>{
 let rangeSeen="";
 const route=loadRoute({ensureSheet:async()=>{throw Error("must not write")},getSheetRangesFresh:async(_id,[range])=>{rangeSeen=range;return [[["6970517490745","MOKMWC-265-EU-TI"]]]},appendSheetValues:async()=>{throw Error("must not write")}});
 const req=request(null);
 req.nextUrl.hostname="m238.netlify.app";
 const result=await route.GET(req);
 assert.equal(rangeSeen,"'ACC Barcode Map'!A2:B");
 assert.equal(result.body.map["6970517490745"],"MOKMWC-265-EU-TI");
 assert.equal(result.body.isolated,false);
});

test("confirmed Netlify barcode associations are shared with production; deploy previews stay isolated",async()=>{
 let target="";
 const route=loadRoute({ensureSheet:async(_id,tab)=>{target=tab},getSheetRangesFresh:async()=>[[]],appendSheetValues:async(_id,range)=>{assert.equal(range,"'"+target+"'!A:D")}});
 const req=request({barcode:"6970517490745",sapArticle:"MOKMWC-265-EU-TI"});
 req.nextUrl.hostname="m238.netlify.app";
 assert.equal((await route.POST(req)).body.isolated,false);
 assert.equal(target,"ACC Barcode Map");
 req.nextUrl.hostname="deploy-preview-153--m238.netlify.app";
 assert.equal((await route.POST(req)).body.isolated,true);
 assert.equal(target,"ACC Barcode Map Preview");
});
