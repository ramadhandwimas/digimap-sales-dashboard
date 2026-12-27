import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import ts from "typescript";import {createRequire} from "node:module";
const require=createRequire(import.meta.url),mods=new Map();
function load(path,mocks={}){const m={exports:{}};const raw=fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");new Function("require","module","exports",ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>Object.hasOwn(mocks,id)?mocks[id]:id.startsWith("@/lib/")?lib(id.slice(6)):id.startsWith("./")?lib(id.slice(2)):require(id),m,m.exports);return m.exports}
function lib(name){if(mods.has(name))return mods.get(name);const mod=load("lib/"+name+".ts");mods.set(name,mod);return mod}
const {TransactionQueueStore}=lib("transaction-queue-store"),{demoCatalog}=lib("transaction-queue-demo"),{jakartaDay}=lib("transaction-queue");
const staff=[{id:"S001",name:"Sales 1"},{id:"S002",name:"Sales 2"},{id:"C001",name:"Kasir 1"},{id:"C002",name:"Kasir 2"}],actors=Object.fromEntries(staff.map(s=>[s.id,{...s,cashier:s.id.startsWith("C")}]));
function setup(stockRows=demoCatalog.filter(p=>p.soh!=null).map(p=>({article:p.sku,description:p.name,qty:p.soh,soldQty:0,category:p.category})),allowedHosts=["m238.netlify.app"],readHosts=allowedHosts){let data=null,etag=0;const blob={async getWithMetadata(){return data?{data:structuredClone(data),etag:String(etag)}:null},async setJSON(key,newData,opt){if(opt.onlyIfNew&&data||opt.onlyIfMatch&&opt.onlyIfMatch!==String(etag))return{modified:false};data=structuredClone(newData);etag++;return{modified:true}}};
 const store=new TransactionQueueStore(blob),mocks={"@/lib/auth-session":{SESSION_COOKIE:"m238_session",verifySessionToken:t=>actors[t]?{nik:t,name:actors[t].name}:null},"@/lib/transaction-queue-server":{queueStorageReady:host=>allowedHosts.includes(host),queueCatalogReadReady:host=>readHosts.includes(host),queueStore:host=>{if(!allowedHosts.includes(host))throw Error("wrong host");return store},queueActor:async session=>actors[session.nik],queueCatalog:async()=>({products:demoCatalog,staff}),queueStock:async()=>({rows:stockRows,updated:jakartaDay().split("-").reverse().join("-")})},"next/server":{NextResponse:{json:(body,opts={})=>({body,status:opts.status??200,headers:opts.headers})}}};
 const route=load("app/api/transaction-queue/route.ts",mocks),catalogRoute=load("app/api/transaction-queue/catalog/route.ts",mocks);
 const request=(actor,body,origin="https://m238.netlify.app",host="m238.netlify.app")=>({cookies:{get:()=>({value:actor})},headers:{get:name=>name==="origin"?origin:null},nextUrl:{origin:"https://"+host,hostname:host,searchParams:new URLSearchParams()},json:async()=>body});
 const post=(actor,body,origin)=>route.POST(request(actor,body,origin));const get=actor=>route.GET(request(actor));return {post,get,route,request,catalogRoute}
}
const item=demoCatalog[0],draft={action:"create",id:"test-transaction-001",salesName:"Sales 1",salesCode:"S001",member:"MAP12345678",lines:[{id:item.id,qty:1,unitPrice:item.price}]};
test("queue API checks auth, cross-origin, matching Sales ID/name and authoritative price",async()=>{
 const {post,get}=setup();assert.equal((await get("invalid")).status,401);assert.equal((await post("S001",draft,"https://bad.example")).status,403);
 assert.equal((await post("S001",{...draft,salesName:"Sales 2"})).status,400);
 assert.equal((await post("S001",{...draft,lines:[{id:item.id,qty:1,unitPrice:1}]})).status,409);
 const order=(await post("S001",draft)).body.order;assert.equal(order.total,item.price);assert.equal(order.number,"A-001");
 assert.equal((await post("S001",draft)).body.order.number,"A-001");assert.equal((await get("S001")).body.orders.length,1);
});
test("separate cashier sees queued basket but masked MAP until claim; another sales/cashier cannot close",async()=>{
 const {post,get}=setup();const {order}= (await post("S001",draft)).body;
 assert.equal((await get("S002")).body.orders.length,0);assert.equal((await get("C001")).body.orders[0].member,"••••5678");
 const wrong=await post("S002",{action:"status",id:order.id,status:"checking",revision:1});assert.equal(wrong.status,409);
 const claim=await post("C001",{action:"status",id:order.id,status:"checking",revision:1});assert.equal(claim.body.order.member,"MAP12345678");
 assert.equal((await get("C002")).body.orders[0].member,"••••5678");
 assert.equal((await post("C002",{action:"status",id:order.id,status:"completed",revision:2,checked:[item.id]})).status,409);
 assert.equal((await post("C001",{action:"status",id:order.id,status:"completed",revision:2,checked:[]})).status,409);
 const closed=await post("C001",{action:"status",id:order.id,status:"completed",revision:2,checked:[item.id]});assert.equal(closed.body.order.status,"completed");assert.equal(closed.body.order.member,"••••5678");
 assert.equal((await get("S001")).body.orders[0].status,"completed")
});
test("production excludes anonymous demo route and requires authenticated transaction API",()=>{
 const proxy=fs.readFileSync(new URL("../proxy.ts",import.meta.url),"utf8");assert.ok(!proxy.includes('pathname === "/transaction-queue-preview"'));assert.ok(!fs.existsSync(new URL("../app/transaction-queue-preview/page.tsx",import.meta.url)));
});

test("summary returns anonymous store count to signed-in M238 accounts without order detail",async()=>{
 const {post,route,request}=setup();await post("S001",draft);
 const summary=async actor=>{const r=request(actor);r.nextUrl.searchParams.set("summary","1");return route.GET(r)};
 assert.equal((await summary("invalid")).status,401);
 const cashier=(await summary("C001")).body;assert.equal(cashier.scope,"store");assert.equal(cashier.waiting,1);assert.equal(cashier.orders,undefined);assert.equal(JSON.stringify(cashier).includes("MAP12345678"),false);
 assert.equal((await summary("S002")).body.waiting,1);assert.equal((await summary("S001")).body.waiting,1);assert.equal(cashier.oldest,null);assert.equal(JSON.stringify(cashier).includes("A-001"),false);
});

test("device stock checked on server under concurrent orders; active reservations released on cancel",async()=>{
 const {post}=setup([{article:item.sku,description:item.name,qty:1,soldQty:0,category:"IPHONE"}]);
 const second={...draft,id:"test-transaction-002",salesName:"Sales 2",salesCode:"S002"};
 assert.equal((await post("S001",{...draft,lines:[{...draft.lines[0],qty:2}]})).status,409);
 const results=await Promise.all([post("S001",draft),post("S002",second)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const order=results.find(r=>r.status===200).body.order,owner=order.createdBy;
 const retry=owner==="S001"?draft:second;
 assert.equal((await post(owner,retry)).body.order.number,order.number);
 await post(owner,{action:"status",id:order.id,status:"cancelled",revision:1});
 const other=owner==="S001"?"S002":"S001";
 assert.equal((await post(other,owner==="S001"?second:draft)).status,200);
});
test("unmatched or zero SOH cannot be forced through a modified request",async()=>{
 for(const rows of [[],[{article:item.sku,description:item.name,qty:0,soldQty:0,category:"IPHONE"}]]){
  const {post}=setup(rows);
  assert.equal((await post("S001",draft)).status,409);
 }
});

test("completing the sale must not make the last unit selectable against unchanged SOH",async()=>{
 const row={article:item.sku,description:item.name,qty:1,soldQty:0,category:"IPHONE"},rows=[row];
 const {post}=setup(rows);
 const second={...draft,id:"test-transaction-002",salesName:"Sales 2",salesCode:"S002"};
 const {order}=(await post("S001",draft)).body;
 assert.equal((await post("C001",{action:"status",id:order.id,status:"checking",revision:1})).status,200);
 assert.equal((await post("C001",{action:"status",id:order.id,status:"completed",revision:2,checked:[item.id]})).status,200);
 const duplicate=await post("S002",second);
 assert.equal(duplicate.status,409);assert.match(duplicate.body.error,/verifikasi stok POS/);
 rows[0]={...row,qty:0};assert.equal((await post("S002",second)).status,409);
});

test("portable release preserves authenticated stock catalog and shared last-unit check; previews denied",async()=>{
 const stockRows=[{article:item.sku,description:item.name,qty:1,soldQty:0,category:"IPHONE"}];
 const netlify="m238.netlify.app",vercel="m238-dashboard.vercel.app",preview="preview.example.test";
 const {route,request,catalogRoute}=setup(stockRows,[netlify,vercel]);
 const catalog=(actor,host)=>catalogRoute.GET(request(actor,{}, "https://"+host,host));
 const post=(actor,body,host)=>route.POST(request(actor,body,"https://"+host,host));
 assert.equal((await catalog("invalid",vercel)).status,401);
 assert.equal((await catalog("S001",preview)).status,403);
 const read=(r)=>r.body.products.find(p=>p.id===item.id);
 assert.equal(read(await catalog("S001",vercel)).availableStock,1);
 const created=await post("S001",draft,vercel);assert.equal(created.status,200);
 assert.equal(read(await catalog("S002",netlify)).availableStock,0);
 const order=created.body.order;
 assert.equal((await post("C001",{action:"status",id:order.id,status:"checking",revision:1},netlify)).status,200);
 assert.equal((await post("C001",{action:"status",id:order.id,status:"completed",revision:2,checked:[item.id]},netlify)).status,200);
 const pending=read(await catalog("S001",vercel));assert.equal(pending.soh,1);assert.equal(pending.availableStock,0);assert.equal(pending.stockPendingCheck,1);
 const second={...draft,id:"test-transaction-002",salesName:"Sales 2",salesCode:"S002"};
 assert.equal((await post("S002",second,vercel)).status,409);
});

test("official prices remain readable when the production queue is unconfigured; writes and preview remain blocked",async()=>{
 const host="m238-dashboard.vercel.app", preview="preview.example.test";
 const {route,request,catalogRoute}=setup([],[],[host]);
 const req=(actor,h,body={})=>request(actor,body,"https://"+h,h);
 assert.equal((await catalogRoute.GET(req("invalid",host))).status,401);
 assert.equal((await catalogRoute.GET(req("S001",preview))).status,403);
 const result=await catalogRoute.GET(req("S001",host));
 assert.equal(result.status,200);
 assert.equal(result.body.queueReady,false);
 assert.equal(result.body.stockReady,false);
 assert.equal(result.body.products.find(p=>p.id===item.id).price,item.price);
 assert.equal(result.body.products.find(p=>p.id===item.id).availableStock,null);
 assert.equal((await route.POST(req("S001",host,draft))).status,409);
 assert.equal((await route.GET(req("S001",host))).status,503);
});
