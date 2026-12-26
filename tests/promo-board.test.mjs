import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import * as XLSX from "xlsx";

const require=createRequire(import.meta.url);

function load(file,overrides={}){
  const source=fs.readFileSync(new URL(`../${file}`,import.meta.url),"utf8");
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const sandboxExports={exports:{}};
  new Function("require","module","exports",code)(name=>name in overrides?overrides[name]:require(name),sandboxExports,sandboxExports.exports);
  return sandboxExports.exports;
}

const parser=load("lib/promo-board-parser.ts");
const insights=load("lib/promo-board-insights.ts");
const catalogApi=load("lib/promo-board-catalog.ts");

function workbook(products,{date="27 September 2026",header=true,sheet="PRICE LIST APPLE DEVICE"}={}){
  const rows=[[`PRICE LIST APPLE DEVICE ${date}`]];
  if(header)rows.push(["SAP Article","SAPDescription","Category","Normal Price","Promotion Price","Remarks"]);
  rows.push(...products.map(product=>[
    product.sap,product.description||"iPhone 17 256GB Black","DEVICE",product.normal,product.promo,product.remarks||"Further Notice",
  ]));
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),sheet);
  return XLSX.write(wb,{type:"array",bookType:"xlsx"});
}

function parse(products,now="2026-09-27T05:00:00.000Z"){
  return parser.parsePromoWorkbook(workbook(products),"audit.xlsx",new Date(now));
}

test("future promo remains UPCOMING while latest Price List promo price stays authoritative",()=>{
  const result=parse([{sap:"FUTURE1",normal:14999000,promo:12999000,remarks:"1 - 31 Oktober 2026"}]);
  assert.equal(result.products[0].promoStatus,"UPCOMING");
  assert.equal(insights.activePromoPrice(result.products[0]),12999000);
});

test("expired promo keeps latest Price List promo price authoritative",()=>{
  const result=parse([{sap:"EXPIRED1",normal:12999000,promo:9999000,remarks:"1 - 20 September 2026"}]);
  assert.equal(insights.activePromoPrice(result.products[0]),9999000);
});

test("stored promo status is recalculated while latest Price List price stays authoritative",()=>{
  const uploaded=parse([{sap:"STALE1",normal:12999000,promo:9999000,remarks:"1 - 30 September 2026"}],"2026-09-20T05:00:00.000Z").products[0];
  assert.equal(uploaded.promoStatus,"ACTIVE");
  const refreshed=parser.refreshPromoStatus(uploaded,new Date("2026-10-01T05:00:00.000Z"));
  assert.equal(refreshed.promoStatus,"EXPIRED");
  assert.equal(insights.activePromoPrice(refreshed),9999000);
});

test("Indonesian text prices are parsed without dropping the SKU",()=>{
  const result=parse([{sap:"DOTTED1",normal:"Rp10.499.000",promo:"8.999.000",remarks:"Further Notice"}]);
  assert.equal(result.totalSku,1);
  assert.equal(result.products[0].normalPrice,10499000);
  assert.equal(result.products[0].promotionPrice,8999000);
});

test("identical pricelist content is recognized despite a different filename",()=>{
  const first=parse([{sap:"SAME1",normal:10499000,promo:8999000}]);
  const second={...parse([{sap:"SAME1",normal:10499000,promo:8999000}]),fileName:"renamed.xlsx"};
  assert.equal(insights.samePromoPriceList(first,second),true);
});

test("conflicting duplicate SAP blocks activation and does not silently keep the first row",()=>{
  const result=parse([
    {sap:"DUP1",normal:9999000,promo:7999000},
    {sap:"DUP1",normal:9999000,promo:6999000},
  ]);
  assert.equal(result.blockingErrors,1);
  assert.equal(result.products.some(product=>product.sapArticle==="DUP1"),false);
  assert.equal(result.issues[0].severity,"BLOCKING");
});

test("promo inside its date range is ACTIVE",()=>{
  const result=parse([{sap:"ACTIVE1",normal:14999000,promo:12999000,remarks:"1 September - 31 Oktober 2026"}]);
  assert.equal(result.products[0].promoStatus,"ACTIVE");
});

test("promo ending today stays valid with zero days remaining",()=>{
  const result=parse([{sap:"TODAY1",normal:14999000,promo:12999000,remarks:"1 - 27 September 2026"}]);
  assert.equal(result.products[0].promoStatus,"ENDING_SOON");
  assert.equal(result.products[0].daysRemaining,0);
});

test("Further Notice has no artificial end date",()=>{
  const result=parse([{sap:"FN1",normal:14999000,promo:12999000,remarks:"26 September 2026 - Further Notice"}]);
  assert.equal(result.products[0].promoStatus,"FURTHER_NOTICE");
  assert.equal(result.products[0].promoEndDate,null);
});

test("Further Notice without a row year uses the price-list heading year",()=>{
  const bytes=workbook([{sap:"FN-NOYEAR",normal:14999000,promo:12999000,remarks:"21 October - further notice"}],{date:"23 October 2026"});
  const result=parser.parsePromoWorkbook(bytes,"PRICE LIST DIGIMAP (23 October 2026 - Further Notice).xlsx",new Date("2026-10-24T00:00:00.000Z"));
  assert.equal(result.products[0].promoStartDate,"2026-10-21");
  assert.equal(result.products[0].promoEndDate,null);
  assert.equal(result.products[0].promoStatus,"FURTHER_NOTICE");
  assert.equal(result.blockingErrors,0);
});

test("unknown period is reviewable but not blocking",()=>{
  const result=parse([{sap:"UNKNOWN1",normal:14999000,promo:12999000,remarks:"Sampai pemberitahuan toko"}]);
  assert.equal(result.products[0].promoStatus,"UNKNOWN");
  assert.equal(result.blockingErrors,0);
  assert.equal(result.issues[0].severity,"WARNING");
});

test("invalid calendar date is blocking instead of rolling into another month",()=>{
  const result=parse([{sap:"DATEBAD1",normal:14999000,promo:12999000,remarks:"31 Februari 2026"}]);
  assert.equal(result.blockingErrors,1);
  assert.equal(result.products[0].promoStatus,"UNKNOWN");
});

test("cross-month Indonesian and English dates are parsed",()=>{
  const id=parse([{sap:"CROSS1",normal:14999000,promo:12999000,remarks:"26 September - 3 Oktober 2026"}]);
  const en=parse([{sap:"CROSS2",normal:14999000,promo:12999000,remarks:"26 September - 3 Oct 2026"}]);
  assert.equal(id.products[0].promoEndDate,"2026-10-03");
  assert.equal(en.products[0].promoEndDate,"2026-10-03");
});

test("cross-year period preserves both years",()=>{
  const result=parse([{sap:"YEAR1",normal:14999000,promo:12999000,remarks:"20 Desember 2026 - 5 Januari 2027"}]);
  assert.equal(result.products[0].promoStartDate,"2026-12-20");
  assert.equal(result.products[0].promoEndDate,"2027-01-05");
  assert.equal(result.products[0].promoStatus,"UPCOMING");
});

test("start date after end date blocks activation",()=>{
  const result=parse([{sap:"REVERSE1",normal:14999000,promo:12999000,remarks:"20 Oktober - 5 Oktober 2026"}]);
  assert.equal(result.blockingErrors,1);
  assert.match(result.issues[0].reason,/melewati/);
});

for(const [label,normal,promo] of [
  ["numeric",10499000,8999000],
  ["comma","10,499,000","8,999,000"],
  ["rupiah","Rp 10.499.000","Rp8.999.000"],
  ["hidden whitespace","Rp\u00a010\u200b.499.000","8 999 000"],
])test(`price parser accepts ${label} values`,()=>{
  const result=parse([{sap:`PRICE-${label}`,normal,promo}]);
  assert.equal(result.products[0].normalPrice,10499000);
  assert.equal(result.products[0].promotionPrice,8999000);
});

test("identical duplicate SAP is merged with an informational issue",()=>{
  const result=parse([{sap:"DUP-SAME",normal:9999000,promo:7999000},{sap:"DUP-SAME",normal:9999000,promo:7999000}]);
  assert.equal(result.products.length,1);
  assert.equal(result.blockingErrors,0);
  assert.equal(result.issues[0].severity,"INFO");
});

test("same filename with changed content is a real update",()=>{
  const first=parse([{sap:"CHANGE1",normal:10499000,promo:8999000}]);
  const second=parse([{sap:"CHANGE1",normal:10499000,promo:7999000}]);
  assert.equal(insights.samePromoPriceList(first,second),false);
});

test("SOH missing remains unknown instead of becoming zero",()=>{
  const result=parse([{sap:"SOH-MISSING",normal:10499000,promo:8999000}]);
  const item=catalogApi.buildPromoCatalog(result.products,[])[0];
  assert.equal(item.totalSoh,null);
  assert.equal(item.stockStatus,"UNKNOWN");
});

test("SOH matching uses the exact normalized SAP and never another SKU",()=>{
  const result=parse([{sap:"APP-001/A",normal:10499000,promo:8999000},{sap:"APP-001/B",normal:10499000,promo:8999000,description:"iPhone 17 256GB White"}]);
  const items=catalogApi.buildPromoCatalog(result.products,[{article:"APP-001/A",description:"Black",qty:3,soldQty:0,category:"IPHONE"}]);
  const variants=items.flatMap(item=>item.stockVariants);
  assert.equal(variants.find(item=>item.product.sapArticle==="APP-001/A").soh,3);
  assert.equal(variants.find(item=>item.product.sapArticle==="APP-001/B").soh,null);
});

test("MacBook Neo color codes are not confused with the -IND region suffix",()=>{
  const result=parse([
    {sap:"APPMHFA4ID/A",description:"MBN 13 SLV/8GB/256GB-IND",normal:13499000,promo:12999000},
    {sap:"APPMHFD4ID/A",description:"MBN 13 CIT/8GB/256GB-IND",normal:13499000,promo:12999000},
    {sap:"APPMHFF4ID/A",description:"MBN 13 IND/8GB/256GB-IND",normal:13499000,promo:12999000},
    {sap:"APPMHFH4ID/A",description:"MBN 13 BLS/8GB/256GB-IND",normal:13499000,promo:12999000},
  ]);
  const colors=catalogApi.buildPromoCatalog(result.products,[])
    .flatMap(item=>item.stockVariants.map(variant=>variant.color));
  assert.deepEqual(colors,["Silver","Citrus","Indigo","Blush"]);
  const catalog=catalogApi.buildPromoCatalog(result.products,[]);
  assert.deepEqual([...new Set(catalog.map(item=>item.model))],["MacBook Neo"]);
  assert.deepEqual([...new Set(catalog.map(item=>item.size))],["13"]);
  assert.ok(catalog.every(item=>item.friendlyName.startsWith("MacBook Neo 13")));
});

test("Apple Watch Series 12 uses the chassis color token instead of the band color",()=>{
  const result=parse([
    {sap:"AW12-SG",description:"APPLE WATCH 12 42 SG AL NB SB SM GPS-IND",normal:7999000,promo:7999000},
    {sap:"AW12-BK",description:"APPLE WATCH 12 42 BK AL BK SB SM GPS-IND",normal:7999000,promo:7999000},
    {sap:"AW12-LG",description:"APPLE WATCH 12 42 LG AL S SB SM GPS-IND",normal:7999000,promo:7999000},
    {sap:"AW12-DB",description:"APPLE WATCH 12 42 DB AL OL SB SM GPS-IND",normal:7999000,promo:7999000},
  ]);
  const catalog=catalogApi.buildPromoCatalog(result.products,[]);
  assert.deepEqual([...new Set(catalog.map(item=>item.model))],["Apple Watch Series 12"]);
  assert.deepEqual(catalog.flatMap(item=>item.stockVariants.map(variant=>variant.color)),[
    "Space Gray","Black","Light Gold","Deep Blue",
  ]);
});

test("new Mac mini M6 rows are parsed as their own type with configuration",()=>{
  const result=parse([
    {sap:"APPMHQK4ID/A",description:"MAC MINI/M6/12CCPU/12CGPU/16GB/256GB",normal:10999000,promo:10999000},
    {sap:"APPMHQL4ID/A",description:"MAC MINI/M6/12CCPU/12CGPU/16GB/512GB",normal:13999000,promo:13999000},
    {sap:"APPMHQM4ID/A",description:"MAC MINI/M6/12CCPU/12CGPU/24GB/512GB",normal:16999000,promo:16999000},
  ]);
  const catalog=catalogApi.buildPromoCatalog(result.products,[]);
  assert.deepEqual([...new Set(catalog.map(item=>item.model))],["Mac mini M6"]);
  assert.deepEqual([...new Set(catalog.map(item=>item.chip))],["M6"]);
  assert.ok(catalog.every(item=>item.configuration==="12C CPU • 12C GPU"));
  assert.deepEqual(catalog.map(item=>item.ram),["16GB","16GB","24GB"]);
});

test("iPhone 18 series colors follow the product descriptions",()=>{
  const result=parse([
    {sap:"18PRO-BURGUNDY",description:"IPHONE 18 PRO 256GB BURGUNDY",normal:27499000,promo:27499000},
    {sap:"18PM-GLACIER",description:"IPHONE 18 PRO MAX 512GB GLACIER",normal:32999000,promo:32999000},
    {sap:"DUO-WHITE",description:"IPHONE DUO 256GB STAR WHITE",normal:19999000,promo:19999000},
    {sap:"DUO-SKY",description:"IPHONE DUO 256GB NIGHT SKY",normal:19999000,promo:19999000},
  ]);
  const colors=catalogApi.buildPromoCatalog(result.products,[])
    .flatMap(item=>item.stockVariants.map(variant=>variant.color));
  assert.deepEqual(colors.sort(),["Burgundy","Glacier","Night Sky","Star White"].sort());
});

test("active Apple AirPods, Pencil and Keyboard prices join exact SOH articles into Device catalog",()=>{
  const accessories=[
    {brand:"APPLE",sapArticle:"AP-AIR",sapDescription:"AIRPODS PRO 3",category:"Earphone",referenceSrp:4499000,currentSrpCash:4499000,repricingCash:3899000,activePrice:3899000,remarks:"",brZout:""},
    {brand:"APPLE",sapArticle:"AP-PENCIL",sapDescription:"APPLE PENCIL PRO-ITP",category:"Stylus",referenceSrp:2899000,currentSrpCash:2899000,repricingCash:0,activePrice:2899000,remarks:"",brZout:""},
    {brand:"APPLE",sapArticle:"AP-KEY",sapDescription:"IPAD MAGIC KEYBOARD 13 BLACK-ITS",category:"Keyboard",referenceSrp:7849000,currentSrpCash:7849000,repricingCash:0,activePrice:7849000,remarks:"",brZout:""},
    {brand:"APPLE",sapArticle:"NO-STOCK",sapDescription:"APPLE PENCIL (USB-C)",category:"Stylus",referenceSrp:1699000,currentSrpCash:1699000,repricingCash:0,activePrice:1699000,remarks:"",brZout:""},
    {brand:"MICROPACK",sapArticle:"THIRD-PARTY",sapDescription:"KEYBOARD BT",category:"Keyboard",referenceSrp:1000000,currentSrpCash:1000000,repricingCash:0,activePrice:1000000,remarks:"",brZout:""},
  ];
  const soh=[
    {article:"AP-AIR",description:"AIRPODS PRO 3",qty:30,soldQty:0,category:"AIRPODS, PENCIL & KEYBOARD"},
    {article:"AP-PENCIL",description:"APPLE PENCIL PRO-ITP",qty:40,soldQty:0,category:"AIRPODS, PENCIL & KEYBOARD"},
    {article:"AP-KEY",description:"IPAD MAGIC KEYBOARD 13 BLACK-ITS",qty:7,soldQty:0,category:"AIRPODS, PENCIL & KEYBOARD"},
  ];
  const merged=catalogApi.mergeFirstPartyAccessoryProducts([],accessories,soh);
  const catalog=catalogApi.buildPromoCatalog(merged,soh);
  assert.deepEqual(catalog.map(item=>item.lob).sort(),["AirPods","Keyboard","Pencil"].sort());
  assert.deepEqual(catalog.map(item=>item.totalSoh).sort((a,b)=>a-b),[7,30,40]);
  assert.equal(catalog.find(item=>item.lob==="AirPods").group.promotionPrice,3899000);
  assert.equal(catalog.find(item=>item.lob==="Pencil").model,"Apple Pencil Pro");
  assert.equal(catalog.find(item=>item.lob==="Keyboard").model,"iPad Magic Keyboard 13");
});

test("mobile form fields keep a 16px font to prevent iOS focus zoom",()=>{
  const css=fs.readFileSync(new URL("../app/globals.css",import.meta.url),"utf8");
  assert.match(css,/input:not\(\[type=["']?file["']?\]\)[\s\S]*font-size:\s*16px\s*!important/);
});

test("mobile Promo Board explains incomplete and unread SOH without hiding content behind navigation",()=>{
  const board=fs.readFileSync(new URL("../components/promo-board-v9.tsx",import.meta.url),"utf8");
  const panel=fs.readFileSync(new URL("../components/mobile-promo-panel.tsx",import.meta.url),"utf8");
  assert.match(board,/Stok Belum Lengkap/);
  assert.match(board,/SOH belum terbaca/);
  assert.match(board,/dari \{typeStock\.totalVariants\} varian terbaca/);
  assert.match(panel,/padding-bottom:calc\(120px \+ env\(safe-area-inset-bottom\)\)/);
});

test("desktop sidebar keeps Upload Data separate from cart pricelist without fallback duplication",()=>{
 const dashboard=fs.readFileSync(new URL("../components/dashboard-v3.tsx",import.meta.url),"utf8");
 const fallback=fs.readFileSync(new URL("../components/m238-promo-board-navigation.tsx",import.meta.url),"utf8");
 assert.match(dashboard,/<CashierSidebarMenu/);
 assert.match(fs.readFileSync(new URL("../components/cashier-sidebar-menu.tsx",import.meta.url),"utf8"),/key: "price-upload"[\s\S]*label: "Upload Data"[\s\S]*href: "\/price-upload\?from=kasir"/);
 assert.doesNotMatch(fs.readFileSync(new URL("../components/responsive-dashboard-entry.tsx",import.meta.url),"utf8"),/<M238PromoBoardNavigation/);
});

test("missing required header fails closed",()=>{
  assert.throws(()=>parser.parsePromoWorkbook(workbook([{sap:"NOHEADER",normal:1,promo:1}],{header:false}),"bad.xlsx"),/Header/);
});

function routeWith({authenticated=true,spv=false,snapshots=[],save=async()=>({id:"saved",uploadedAt:"now"})}={}){
  return load("app/api/promo-board/route.ts",{
    "next/server":{NextResponse:{json:(body,options={})=>({body,status:options.status??200,headers:options.headers})}},
    "@/lib/auth-session":{SESSION_COOKIE:"session",verifySessionToken:()=>authenticated?{nik:"test",isSpv:spv}:null},
    "@/lib/promo-board-parser":parser,
    "@/lib/promo-board-insights":insights,
    "@/lib/promo-partial-upload":load("lib/promo-partial-upload.ts"),
    "next/cache":{unstable_cache:fn=>fn,revalidateTag:()=>{}},
    "@/lib/promo-board-store":{readPromoSnapshots:async()=>snapshots,readActivePromoCatalog:async()=>snapshots[0]??null,savePromoSnapshot:save},
  });
}

function promoRequest({mode="preview",file,origin="https://m238.netlify.app",contentLength,host="https://m238.netlify.app",baseId,correctionBaseId}={}){
  const headers=new Headers({origin});
  if(contentLength!=null)headers.set("content-length",String(contentLength));
  return{
    cookies:{get:()=>({value:"session"})},headers,nextUrl:new URL(host),
    formData:async()=>{const form=new FormData();if(file)form.set("file",file);form.set("mode",mode);if(correctionBaseId)form.set("correctionBaseId",correctionBaseId);if(baseId){form.set("partial","valid-only");form.set("baseId",baseId)}return form;},
  };
}

function excelFile(products,name="prices.xlsx"){
  return new File([workbook(products)],name,{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}

async function withCredentials(run){
  const oldEmail=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,oldKey=process.env.GOOGLE_PRIVATE_KEY;
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="test";process.env.GOOGLE_PRIVATE_KEY="test";
  try{return await run()}finally{
    if(oldEmail===undefined)delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;else process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL=oldEmail;
    if(oldKey===undefined)delete process.env.GOOGLE_PRIVATE_KEY;else process.env.GOOGLE_PRIVATE_KEY=oldKey;
  }
}

test("preview is read-only",async()=>withCredentials(async()=>{
  let saves=0;const route=routeWith({save:async()=>{saves++;return{id:"saved",uploadedAt:"now"}}});
  const response=await route.POST(promoRequest({file:excelFile([{sap:"PREVIEW1",normal:10499000,promo:8999000}])}));
  assert.equal(response.status,200);assert.equal(response.body.preview.totalSku,1);assert.equal(saves,0);
}));

test("GET returns compact history summaries while keeping server-side comparison",async()=>withCredentials(async()=>{
  const previous={...parse([{sap:"HISTORY1",normal:10499000,promo:8999000}]),id:"old",uploadedAt:"2026-09-26T00:00:00.000Z"};
  const active={...parse([{sap:"HISTORY1",normal:10499000,promo:7999000}]),id:"new",uploadedAt:"2026-09-27T00:00:00.000Z"};
  const route=routeWith({snapshots:[active,previous]});
  const response=await route.GET({cookies:{get:()=>({value:"session"})}});
  assert.equal(response.status,200);
  assert.equal(response.body.history[0].products,undefined);
  assert.equal(response.body.comparison.counts.PROMO_PRICE_DOWN,1);
}));

test("identical activation is a no-op and does not create a snapshot",async()=>withCredentials(async()=>{
  const active=parse([{sap:"IDENTICAL1",normal:10499000,promo:8999000}]);let saves=0;
  const route=routeWith({snapshots:[active],save:async()=>{saves++;return{id:"saved",uploadedAt:"now"}}});
  const response=await route.POST(promoRequest({mode:"activate",file:excelFile([{sap:"IDENTICAL1",normal:10499000,promo:8999000}],"renamed.xlsx")}));
  assert.equal(response.status,200);assert.equal(response.body.noChange,true);assert.equal(saves,0);
}));

test("activation with a blocking conflict is rejected without writing",async()=>withCredentials(async()=>{
  let saves=0;const route=routeWith({save:async()=>{saves++;return{id:"saved",uploadedAt:"now"}}});
  const file=excelFile([{sap:"BLOCK1",normal:10499000,promo:8999000},{sap:"BLOCK1",normal:10499000,promo:7999000}]);
  const response=await route.POST(promoRequest({mode:"activate",file}));
  assert.equal(response.status,409);assert.equal(response.body.preview.blockingErrors,1);assert.equal(saves,0);
}));

test("Device staff applies valid updates while retaining old price and dates for a rejected SKU",async()=>withCredentials(async()=>{
  const active={...parse([{sap:"KEEP1",normal:300,promo:280}]),id:"base"},host="https://m238.ramadhandwimas13.workers.dev";
  let saved;
  const request=(mode,baseId)=>promoRequest({mode,baseId,host,origin:host,file:excelFile([{sap:"KEEP1",normal:600,promo:550,remarks:"Promo 26 November 2026 - 13 Januari 2026"},{sap:"VALID1",normal:300,promo:299}])});
  const route=routeWith({spv:true,snapshots:[active],save:async(_auth,catalog)=>{saved=catalog;return{id:"saved",uploadedAt:"now"}}});
  assert.equal((await route.POST(request("preview"))).body.partial.kept,1);
  assert.equal((await route.POST(request("activate","stale"))).status,409);
  assert.equal(saved,undefined);
  assert.equal((await routeWith({snapshots:[active]}).POST(request("activate","base"))).status,200);
  assert.equal((await route.POST(request("activate","base"))).status,200);
  assert.deepEqual(saved.products[0],active.products[0]);
  assert.equal(saved.products[1].promotionPrice,299);
}));

test("product rows written without metadata never become a visible active snapshot",async()=>{
  const calls=[];
  const store=load("lib/promo-board-store.ts",{
    "@/lib/promo-snapshot-ranges":load("lib/promo-snapshot-ranges.ts"),
    "@/lib/promo-board-fast-snapshot":load("lib/promo-board-fast-snapshot.ts"),
    "@/lib/google-sheets":{ensureSheets:async()=>{},getSheetRangesFresh:async()=>[[],[]],appendSheetValues:async(_id,range)=>{calls.push(range);if(range.includes("Promo Price Lists"))throw new Error("metadata failed")}},
    "@/lib/promo-board-parser":parser,
    "@/lib/accessory-pricelist-store":{MASTER_ID:"master"},
  });
  const parsed=parse([{sap:"COMMIT1",normal:10499000,promo:8999000}]);
  await assert.rejects(store.savePromoSnapshot({email:"e",key:"k"},parsed),/metadata failed/);
  assert.ok(calls[0].includes("Promo Products"));assert.ok(calls.at(-1).includes("Promo Price Lists"));
  assert.deepEqual(await store.readPromoSnapshots({email:"e",key:"k"}),[]);
});

test("non-Excel upload is rejected",async()=>withCredentials(async()=>{
  const route=routeWith();
  const response=await route.POST(promoRequest({file:new File(["text"],"prices.txt")}));
  assert.equal(response.status,400);
}));

test("upload larger than 8 MB is rejected before parsing",async()=>withCredentials(async()=>{
  const route=routeWith();
  const response=await route.POST(promoRequest({file:new File([new Uint8Array(8*1024*1024+1)],"large.xlsx")}));
  assert.equal(response.status,413);
}));

test("unauthenticated request is rejected before reading the upload",async()=>withCredentials(async()=>{
  const route=routeWith({authenticated:false});
  const response=await route.POST({cookies:{get:()=>undefined}});
  assert.equal(response.status,401);
}));

test("cross-origin upload is rejected",async()=>withCredentials(async()=>{
  const route=routeWith();
  const response=await route.POST(promoRequest({origin:"https://evil.test",file:excelFile([{sap:"ORIGIN1",normal:1,promo:1}])}));
  assert.equal(response.status,403);
}));

test("supplied real pricelist fixture parses read-only without blocking errors",{skip:!process.env.PROMO_BOARD_FIXTURE},()=>{
  const bytes=fs.readFileSync(process.env.PROMO_BOARD_FIXTURE);
  const result=parser.parsePromoWorkbook(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"fixture.xlsx",new Date("2026-09-27T05:00:00.000Z"));
  assert.equal(result.sheetName,"PRICE LIST APPLE DEVICE");
  assert.equal(result.priceListDate,"2026-09-26");
  assert.equal(result.totalSku,1034);
  assert.equal(result.blockingErrors,0);
});

test("Netlify staff can preview and activate confirmed recurring year typo, but preview host cannot write",async()=>withCredentials(async()=>{
 const correct={sap:"KEEP1",normal:300,promo:280,remarks:"Promo 26 November 2026 - 13 Januari 2027"};
 const input={...correct,normal:400,promo:350,remarks:"Promo 26 November 2026 - 13 Januari 2026"};
 const active={...parse([correct]),id:"base",warnings:["0 SKU valid diproses; 1 SKU bermasalah tetap memakai data lama; 0 SKU baru belum ditambahkan."]};
 let saved;
 const route=routeWith({snapshots:[active],save:async(_auth,catalog)=>{saved=catalog;return{id:"saved",uploadedAt:"now"}}});
 const file=excelFile([input]);
 const pre=await route.POST(promoRequest({file}));
 assert.equal(pre.status,200);assert.equal(pre.body.correctedCount,1);assert.equal(pre.body.preview.blockingErrors,0);assert.equal(pre.body.preview.products[0].promoEndDate,"2027-01-13");
 assert.equal(pre.body.preview.products[0].promotionPrice,350);
 assert.equal((await route.POST(promoRequest({mode:"activate",file}))).status,409);
 assert.equal((await route.POST(promoRequest({mode:"activate",file,correctionBaseId:"stale"}))).status,409);
 assert.equal((await route.POST(promoRequest({mode:"activate",file,host:"https://deploy-preview-153--m238.netlify.app",origin:"https://deploy-preview-153--m238.netlify.app",correctionBaseId:"base"}))).status,403);
 assert.equal(saved,undefined);
 assert.equal((await route.POST(promoRequest({mode:"activate",file,correctionBaseId:"base"}))).status,200);
 assert.equal(saved.products[0].promoEndDate,"2027-01-13");assert.equal(saved.products[0].promotionPrice,350);
 assert.equal(saved.warnings.some(w=>w.includes("SKU valid diproses;")),false);
 const wrong=excelFile([{...input,remarks:"Promo 26 November 2026 - 14 Januari 2026"}]);
 const unresolved=await route.POST(promoRequest({file:wrong}));
 assert.equal(unresolved.body.correctedCount,0);assert.equal(unresolved.body.preview.blockingErrors,1);
}));

test("Apple Watch SE2 source section resolves generation, never reads 40/44mm as generation",()=>{
  const rows=[
   ["SE0","APPLE WATCH SE 40 ST AL ST SB SM GPS-IND","Apple Watch SE Gen 2 New Article","Apple Watch SE 2","40mm","Starlight"],
   ["SE1","APPLE WATCH SE 44 SI AL SB SB ML GPS-SOA","AW SE2 2025","Apple Watch SE 2","44mm","Silver"],
   ["SE2","APPLE WATCH SE 2 44 STAR AL ST SP GPS-IND","Apple Watch SE Gen 2","Apple Watch SE 2","44mm","Starlight"],
   ["SE3","APPLE WATCH SE 3 40 M AL N SB ML GPS 2027","Watch SE 3","Apple Watch SE 3","40mm","Midnight"],
   ["S9","APPLE WATCH S9 45 PI AL LP SB SM GPS-IND","Watch S9","Apple Watch Series 9","45mm","Pink"],
   ["S12","APPLE WATCH SERIES 12 46MM SPACE GRAY AL NB SB SM GPS-IND","Watch Series 12","Apple Watch Series 12","46mm","Space Gray"],
   ["U4","APPLE WATCH ULTRA4 49 BK TI BK TML S-IND","AW ULTRA 4 2026","Apple Watch Ultra 4","49mm","Black Titanium"],
  ];
  for(const [sapArticle,sapDescription,section,model,size,color] of rows){
    const result=catalogApi.parsePromoSku({sapArticle,sapDescription,section,category:"Apple Watch"});
    assert.deepEqual([result.model,result.size,result.color],[model,size,color],sapDescription);
  }
});
