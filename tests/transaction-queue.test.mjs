import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";
const mods=new Map();
function load(name){if(mods.has(name))return mods.get(name).exports;const mod={exports:{}};mods.set(name,mod);new Function("module","exports","require",ts.transpileModule(fs.readFileSync(new URL("../lib/"+name+".ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports,request=>load(request.replace(/^\.\//,"")));return mod.exports}
const {addLine,totalLines,validateDraft,transition,maskMember}=load("transaction-queue"),{createQueueLookup}=load("transaction-queue-match"),{demoCatalog}=load("transaction-queue-demo"),{TransactionQueueStore}=load("transaction-queue-store");
test("scan matches full SAP, brand prefix alias, UPC zero and confirmed UPC",()=>{
 const scan=createQueueLookup(demoCatalog);
 for(const [code,sku] of [["100000000001","TEST-IP18PM-BG"],["8992765524148","T0RRIPH1863PBK1"],["RIPH1863PBK1","T0RRIPH1863PBK1"],["702322291","ZAG702322291"],["UAG114573114097","UAQ114573114097"],["050036407533","JBL50036407533"],["6970517490745","MOKMWC-265-EU-TI"]])assert.equal(scan(code).product?.sku,sku,code);
 assert.equal(scan("1234567890123").product,undefined)
});
test("mixed basket totals device, acc, protection, provider and duplicates",()=>{
 let lines=[];for(const [index,qty] of [[0,1],[2,2],[7,1],[8,1]])for(let n=0;n<qty;n++)lines=addLine(lines,demoCatalog[index]);
 assert.equal(lines.length,4);assert.equal(lines[1].qty,2);assert.equal(totalLines(lines),29499000+1279000*2+1999000+150000);
 assert.equal(validateDraft({salesName:"Sales Demo",salesCode:"S001",member:"DEMO1234",lines}).total,34206000);
 assert.throws(()=>validateDraft({salesName:"Sales Demo",salesCode:"",member:"",lines}));
 assert.throws(()=>addLine([],{...demoCatalog[8],price:null}));assert.equal(addLine([],{...demoCatalog[8],price:null},150000)[0].manualPrice,true)
});
test("cashier claims, owner cannot complete, other cashier cannot overwrite, closed retains masked MAP",()=>{
 const actor={id:"sales",name:"Sales",cashier:false},cashier={id:"kasir",name:"Kasir",cashier:true},other={id:"other",name:"Other",cashier:true};
 const now=new Date().toISOString(),order={id:"x",number:"A-001",createdAt:now,updatedAt:now,createdBy:actor.id,salesName:actor.name,salesCode:"S1",member:"DEMO1234",lines:addLine([],demoCatalog[0]),total:29499000,status:"waiting",revision:1};
 assert.throws(()=>transition(order,actor,"checking",1,now));
 const claimed=transition(order,cashier,"checking",1,now);assert.equal(claimed.status,"checking");assert.throws(()=>transition(claimed,other,"completed",2,now));assert.throws(()=>transition(claimed,cashier,"completed",1,now));const closed=transition(claimed,cashier,"completed",2,now);assert.equal(closed.member,"••••1234");assert.equal(maskMember(""),"Non-member");assert.throws(()=>transition(closed,cashier,"waiting",3,now))
});
test("simultaneous sales get distinct order numbers via conditional store updates",async()=>{
 let value=null,etag=0;const store={async getWithMetadata(){return value?{data:structuredClone(value),etag:String(etag)}:null},async setJSON(key,data,options){if((options.onlyIfNew&&value)||("onlyIfMatch" in options&&options.onlyIfMatch!==String(etag)))return{modified:false};value=structuredClone(data);etag++;return{modified:true}}};const q=new TransactionQueueStore(store);
 const ids=await Promise.all(Array.from({length:5},()=>q.update("2026-12-24",day=>day.next++)));assert.deepEqual(ids.sort(),[1,2,3,4,5]);assert.equal((await q.read("2026-12-24")).queue.next,6)
});
test("device recommendations distinguish Pro and Pro Max, never automatically add accessories",()=>{
 const {iphoneModels,accessoryRecommendations,qoalaRecommendation,validateQoalaAttachment}=load("transaction-queue-recommendations");
 assert.deepEqual(iphoneModels("IP18/17 PRO PLASMA BK"),["18PRO","17PRO"]);
 assert.deepEqual(iphoneModels("iPhone 18 Pro Max 256 Black"),["18PROMAX"]);
 const pm=demoCatalog[0],pro=demoCatalog[1],pmRecs=accessoryRecommendations(pm,demoCatalog),proRecs=accessoryRecommendations(pro,demoCatalog);
 assert.ok(pmRecs.some(x=>x.product.sku==="TEST-PM-CASE"));assert.ok(!pmRecs.some(x=>x.product.sku==="T0RRIPH1863PBK1"));
 assert.ok(proRecs.some(x=>x.product.sku==="T0RRIPH1863PBK1"));assert.ok(!proRecs.some(x=>x.product.sku==="TEST-PM-CASE"));
 const quote=qoalaRecommendation(pm,demoCatalog);assert.equal(quote.name,"Platinum");assert.equal(quote.premium,2645000);assert.equal(quote.product.sku,"KLAPLATINUM(24-35)");
 const cart=addLine(addLine([],pm),quote.product);assert.equal(totalLines(cart),32144000);assert.doesNotThrow(()=>validateQoalaAttachment(cart));
 assert.throws(()=>validateQoalaAttachment(addLine(cart,quote.product)));
 const wrong=demoCatalog.find(p=>p.sku==="KLADIAMOND(24-25)");assert.throws(()=>validateQoalaAttachment(addLine(addLine([],pm),wrong)));
 assert.equal(qoalaRecommendation({...pm,name:"AirPods 5",price:3059000},demoCatalog),null);
});
test("device picker uses model, capacity, color and price per exact article; ambiguous SKU requires selection",()=>{
 const {pickerView,pickerMeta}=load("transaction-device-picker");
 const burgundy=pickerView(demoCatalog,{lob:"iPhone",model:"iPhone 18 Pro Max",fields:{capacity:"256GB",color:"Burgundy"}});
 assert.equal(burgundy.selected.sku,"TEST-IP18PM-BG");assert.equal(burgundy.selected.price,29499000);
 const black=pickerView(demoCatalog,{lob:"iPhone",model:"iPhone 18 Pro Max",fields:{capacity:"256GB",color:"Black"}});
 assert.equal(black.selected.price,26999000);
 const bigger=pickerView(demoCatalog,{lob:"iPhone",model:"iPhone 18 Pro Max",fields:{capacity:"512GB",color:"Burgundy"}});
 assert.equal(bigger.selected.price,34499000);
 const duplicate={...burgundy.selected,id:"D:OTHER",sku:"OTHER",price:29999000};
 assert.equal(pickerView([...demoCatalog,duplicate],{lob:"iPhone",model:"iPhone 18 Pro Max",fields:{capacity:"256GB",color:"Burgundy"}}).selected,undefined);
 assert.equal(pickerView([...demoCatalog,duplicate],{lob:"iPhone",model:"iPhone 18 Pro Max",fields:{capacity:"256GB",color:"Burgundy"},skuId:"D:OTHER"}).selected.price,29999000);
 const ap=pickerView(demoCatalog,{lob:"AirPods",model:"AirPods 5",fields:{variant:"WC"}});assert.equal(ap.selected.price,3059000);
 assert.equal(pickerMeta({...ap.selected,sku:"APPMKFU4ID/A",deviceMeta:{lob:"AirPods",model:"AirPods 5"}}).variant,"Biasa");
 const mac=pickerView(demoCatalog,{lob:"Mac"});assert.equal(mac.selected.deviceMeta.chip,"M5");
});

test("SOH is per exact SKU, unknown and zero are distinct, reserved units excluded from available",()=>{
 const {applyQueueStock}=load("transaction-queue-stock"),{stockLimit,stockLabel}=load("transaction-queue");
 const p=demoCatalog[0],other={...p,id:"D:OTHER",sku:"OTHER"};
 const rows=[{article:p.sku.replaceAll("-",""),qty:2,description:p.name,category:"IPHONE",soldQty:0}];
 const active={status:"waiting",lines:[{product:p,qty:1}]};
 const [available,unknown]=applyQueueStock([p,other],rows,[active]);
 assert.equal(available.soh,2);assert.equal(available.availableStock,1);assert.equal(unknown.soh,null);
 assert.equal(stockLimit(unknown),0);assert.match(stockLabel(unknown),/belum terbaca/);
 assert.throws(()=>addLine([],unknown));
 const cart=addLine([],available);assert.throws(()=>addLine(cart,available),/Stok tersedia 1/);
 const soldOut={...p,soh:0,availableStock:0};assert.throws(()=>addLine([],soldOut),/Stok tersedia 0/);
 const [cancelled]=applyQueueStock([p],rows,[{...active,status:"cancelled"}]);assert.equal(cancelled.availableStock,2);
 const [ambiguous]=applyQueueStock([p],[...rows,{...rows[0],qty:3}]);assert.equal(ambiguous.soh,null);
 const {pickerView}=load("transaction-device-picker");
 const view=pickerView(demoCatalog,{lob:"iPhone",model:"iPhone 18 Pro Max",fields:{capacity:"256GB"}});
 const colors=view.fields.find(f=>f.key==="color");assert.equal(colors.stock.Black.canChoose,false);assert.equal(colors.stock.Silver.unknown,true);assert.equal(colors.stock.Glacier.available,1);
});

test("completed last unit stays pending until a later dated SOH, then zero or replenishment is respected",()=>{
 const {applyQueueStock,stockReportDays}=load("transaction-queue-stock"),{stockLabel,stockLimit}=load("transaction-queue");
 const product=demoCatalog.find(p=>p.sku==="TEST-IP18PM-GL"),row={article:product.sku,qty:1,description:product.name,category:"IPHONE",soldQty:0};
 const completed={status:"completed",updatedAt:"2026-12-25T08:30:00Z",lines:[{product,qty:1}]};
 const [pending]=applyQueueStock([product],[row],[completed],"25-12-2026");
 assert.equal(pending.soh,1);assert.equal(pending.availableStock,0);assert.equal(pending.stockPendingCheck,1);
 assert.match(stockLabel(pending),/cek POS/);assert.throws(()=>addLine([],pending),/verifikasi stok POS/);
 const [zero]=applyQueueStock([product],[{...row,qty:0}],[completed],"25-12-2026");
 assert.equal(stockLimit(zero),0);assert.equal(stockLabel(zero),"Stok habis");
 const [freshZero]=applyQueueStock([product],[{...row,qty:0}],[completed],"26-12-2026");assert.equal(stockLimit(freshZero),0);
 const [replenished]=applyQueueStock([product],[{...row,qty:2}],[completed],"26-12-2026");
 assert.equal(replenished.availableStock,2);assert.equal(replenished.stockPendingCheck,0);
 assert.equal(stockLimit(replenished),2);
 const [sameDayReplenishment]=applyQueueStock([product],[{...row,qty:2}],[completed],"25-12-2026");
 assert.equal(sameDayReplenishment.soh,2);assert.equal(sameDayReplenishment.availableStock,1);assert.equal(sameDayReplenishment.stockPendingCheck,1);
 assert.deepEqual(stockReportDays("24-12-2026","2026-12-25"),["2026-12-24","2026-12-25"]);
 for(const d of ["","31-11-2026","26-12-2026","01-12-2026"])assert.throws(()=>stockReportDays(d,"2026-12-25"));
});
