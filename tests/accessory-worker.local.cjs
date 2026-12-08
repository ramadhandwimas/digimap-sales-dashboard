const {Miniflare}=require("miniflare"),{MockAgent}=require("undici"),assert=require("node:assert/strict"),{createHmac,generateKeyPairSync}=require("node:crypto"),fs=require("node:fs"),path=require("node:path");
const dir=path.resolve("dist/server"),files=fs.readdirSync(dir,{recursive:true}).filter(f=>f!=="index.js"&&/\.(js|css|json)$/.test(f)&&!f.startsWith(".")).sort();
const {privateKey}=generateKeyPairSync("rsa",{modulusLength:2048,privateKeyEncoding:{type:"pkcs8",format:"pem"},publicKeyEncoding:{type:"spki",format:"pem"}});
const active="acc_1793525294810_1b570d25",previous="acc_1791703668488_4a6a0da8",qty=4175;
const mock=new MockAgent();mock.disableNetConnect();const ranges=[];
mock.get("https://oauth2.googleapis.com").intercept({path:"/token",method:"POST"}).reply(200,{access_token:"fixture-token"}).persist();
mock.get("https://sheets.googleapis.com").intercept({path:/\/values:batchGet\?/}).reply(200,({path})=>{
 const req=new URL(path,"https://sheets.googleapis.com"),q=req.searchParams.get("ranges");ranges.push(q);
 if(req.searchParams.getAll("ranges").length===2&&q.includes("Promo ACC Price Lists")){
  const meta=[[previous,active],["QA-old.xlsx","QA-new.xlsx"],["2026-10-11","2026-11-01"],["2026-10-11T08:00:00Z","2026-11-01T08:00:00Z"],[7988,qty],[7988,qty],[3,2],[2,1]];
  const ids=[[...Array.from({length:7988},()=>previous),"orphan",...Array.from({length:qty},()=>active),"orphan"]];
  return JSON.stringify({valueRanges:[{values:meta},{values:ids}]});
 }
 if(req.searchParams.getAll("ranges").length===2&&q.includes("Promo Price Lists")){
  return JSON.stringify({valueRanges:[{values:[["device-qa"],["Devices.xlsx"],["2026-11-23"],["2026-11-23T08:00:00Z"],[2],[2]]},{values:[["old","device-qa","device-qa"]]}]});
 }
 if(q.includes("Promo Products")&&q.includes("A3:S4"))return JSON.stringify({valueRanges:[{values:[
  ["device-qa","QA-IP1","iPhone 17","iPhone","DEVICE",12999000,11999000,1000000,7.7,"",null,null,"","",null,null,"UNKNOWN","EXPIRED"],
  ["device-qa","QA-IP2","iPhone 16","iPhone","DEVICE",10999000,0,0,0]]}]});
 const values=q.includes("ACC Price Lists")?[[previous,"QA-old.xlsx","2026-10-11","2026-10-11T08:00:00Z",7988,7988,3,2],[active,"QA-new.xlsx","2026-11-01","2026-11-01T08:00:00Z",qty,qty,2,1]]:q.includes("A2:A")?[[...Array.from({length:7988},()=>previous),"orphan",...Array.from({length:qty},()=>active),"orphan"]]:q.includes("A7991:N12165")?Array.from({length:qty},(_,i)=>[active,"Supplier","QA",i?"SKU"+i:"JBL50036398282","",i?"Synthetic Product "+i:"Speaker Black","Speaker",5999000,4999000,3999000,3999000,"","",i?"":"050036398282"]):[];
 return JSON.stringify({valueRanges:[{values}]});
}).persist();
const mf=new Miniflare({modules:["index.js",...files].map(f=>({type:f.endsWith(".js")?"ESModule":"Text",path:dir+"/"+f})),modulesRoot:dir,compatibilityDate:"2026-05-22",compatibilityFlags:["nodejs_compat"],bindings:{GOOGLE_SERVICE_ACCOUNT_EMAIL:"qa@example.invalid",GOOGLE_PRIVATE_KEY:privateKey,DASHBOARD_AUTH_SECRET:"local-qa"},fetchMock:mock});
const payload=Buffer.from(JSON.stringify({nik:"QA",name:"Simulasi",exp:Math.floor(Date.now()/1000)+600})).toString("base64url");
const cookie="m238_session="+payload+"."+createHmac("sha256","local-qa").update(payload).digest("base64url");
(async()=>{try{
 const base=(await mf.ready).origin+"/api/promo-board-accessories";
 let r=await mf.dispatchFetch(base+"?view=manifest");assert.equal(r.status,401);
 const get=(q)=>mf.dispatchFetch(base+"?"+q,{headers:{cookie}});
 r=await get("view=manifest");assert.equal(r.status,200);let j=await r.json();assert.equal(j.active.id,active);assert.equal(j.active.totalSku,qty);assert.equal(j.history.length,1);assert.equal(j.active.products,undefined);assert.equal(ranges.length,1);
 r=await get("view=rows&which=active&id="+previous);assert.equal(r.status,409);
 r=await get("view=rows&which=garbage&id="+active);assert.equal(r.status,400);
 r=await get("view=rows&which=active&id="+active);assert.equal(r.status,200,r.status===200?undefined:await r.text());j=await r.json();
 assert.equal(j.valueRanges[0].values.length,qty);assert.equal(j.valueRanges[0].values[0][10],3999000);assert.equal(j.valueRanges[0].values[0][13],"050036398282");
 assert.ok(ranges.some(r=>r.includes("A7991:N12165")));assert.equal(ranges.filter(r=>r.includes(":N")).length,1);
 const start=ranges.length;
 r=await get("view=catalog");assert.equal(r.status,200,r.status===200?undefined:await r.text());j=await r.json();
 assert.equal(j.active.id,active);assert.equal(j.sheet.valueRanges[0].values.length,qty);
 assert.deepEqual(ranges.slice(start),["'Promo ACC Price Lists'!A2:I","'Promo ACC Products'!A7991:N12165"]);
 const beforeDevice=ranges.length;
 const deviceUrl=(await mf.ready).origin+"/api/promo-board?view=catalog";
 r=await mf.dispatchFetch(deviceUrl,{headers:{cookie}});assert.equal(r.status,200,r.status===200?undefined:await r.text());j=await r.json();
 assert.equal(j.active.products.length,2);assert.equal(j.active.products[0].promotionPrice,11999000);assert.equal(j.active.products[0].promoStatus,"ACTIVE");
 assert.deepEqual(ranges.slice(beforeDevice),["'Promo Price Lists'!A2:G","'Promo Products'!A3:S4"]);
 console.log("PASS Worker: both price tabs use 2 Sheets calls; Accessories opens in 1 browser request");
 console.log("PASS Worker: 4,175 current Accessories SKUs streamed, no preview data, orphan rows and unchecked ranges excluded");
}finally{await mf.dispose();await mock.close()}})().catch(error=>{console.error(error);process.exitCode=1});
