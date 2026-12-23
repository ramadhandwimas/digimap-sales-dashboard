import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
const require=createRequire(import.meta.url);
const load=(path,mocks={})=>{
 const module={exports:{}};
 new Function("require","module","exports",ts.transpileModule(fs.readFileSync(new URL("../"+path,import.meta.url),"utf8"),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(id=>mocks[id]??require(id),module,module.exports);
 return module.exports;
};
const base={fileName:"acc.xlsx",totalSku:1,products:[],warnings:[],blockingErrors:0,issues:[]};
test("ACC staff can activate on Netlify production; preview sites cannot write",async()=>{
 let blocker=false,saves=0,reads=0,saved;
 const valid={sapArticle:"VALID",brand:"BRAND",category:"CAT",activePrice:123};
 const old={sapArticle:"CONFLICT",brand:"BRAND",category:"CAT",activePrice:100};
 const active={id:"active-123",products:[old]};
 const part=load("lib/promo-partial-upload.ts");
 const route=load("app/api/promo-board-accessories/route.ts",{
  "next/server":{NextResponse:{json:(body,{status})=>({body,status})}},
  "@/lib/auth-session":{SESSION_COOKIE:"fixture",verifySessionToken:v=>v?{isSpv:v==="spv"}:null},
  "@/lib/promo-board-accessory":{parseAccessoryPriceWorkbook:()=>blocker?{...base,products:[valid,{...old,activePrice:155}],blockingErrors:1,issues:[{severity:"BLOCKING",sapArticle:"CONFLICT"}]}:base,compareAccessoryPriceLists:()=>({}),sameAccessoryPriceList:()=>false},
  "@/lib/promo-board-accessory-store":{readAccessorySnapshots:async()=>{reads++;return[active]},saveAccessorySnapshot:async(_credentials,data)=>{saves++;saved=data;return{id:"fixture"}}},
  "@/lib/accessory-pricelist-store":{MASTER_ID:"fixture"},"@/lib/promo-board-catalog":{},"@/lib/promo-board-fast-snapshot":{},
  "@/lib/promo-partial-upload":part,
  "@/lib/accessory-master-validation":{validateAccessoryProducts:async(products)=>({products,audit:{totalBrand:1,mappingProblems:[]}})},
 });
 const cred=[process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,process.env.GOOGLE_PRIVATE_KEY,process.env.VERCEL_ENV];
 process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="fixture@example.invalid";process.env.GOOGLE_PRIVATE_KEY="fixture";delete process.env.VERCEL_ENV;
 const live="m238.netlify.app";
 const call=(host,mode,role="spv",baseId)=>{const form=new FormData();if(baseId){form.append("partial","valid-only");form.append("baseId",baseId)}form.append("mode",mode);form.append("file",new File(["fixture"],"acc.xlsx"));return route.POST({headers:new Headers(),nextUrl:new URL("https://"+host),formData:async()=>form,cookies:{get:()=>({value:role})}})};
 try{
  assert.equal((await call("fixture-"+live,"activate")).status,403);
  assert.equal((await call(live,"activate","staff")).status,200);
  assert.equal((await call(live,"activate","")).status,401);
  saves=0;reads=0;
  blocker=true;
  const blocked=await call(live,"preview","staff");assert.equal(blocked.body.previewOnly,false);assert.equal(blocked.body.preview.blockingErrors,1);
  assert.equal((await call(live,"activate")).status,409);assert.equal(reads,1);assert.equal(saves,0);
  assert.equal(blocked.body.partial.kept,1);
  assert.equal((await call(live,"activate","spv","stale")).status,409);
  assert.equal(saves,0);
  assert.equal((await call(live,"activate","staff","active-123")).status,200);
  assert.deepEqual(saved.products,[old,valid]);
  blocker=false;
  assert.equal((await call(live,"activate")).status,200);assert.equal(saves,2);
 }finally{["GOOGLE_SERVICE_ACCOUNT_EMAIL","GOOGLE_PRIVATE_KEY","VERCEL_ENV"].forEach((name,i)=>{if(cred[i]===undefined)delete process.env[name];else process.env[name]=cred[i]})}
});

test("Accessories opens a native picker without loading the catalog, and lists actual blocking prices",async()=>{
 const React=require("react"),renderer=require("react-test-renderer");
 const component=load("components/promo-board-accessories.tsx",{
  "@/lib/promo-board-accessory-client":{peekActiveAccessory:()=>undefined},
  "@/lib/promo-board-client":{},"@/lib/accessory-pos-scan":{},"./accessory-pos-scan.module.css":{},"@/lib/accessory-barcode-match":{},
 }).default;
 const prev=globalThis.fetch,act=globalThis.IS_REACT_ACT_ENVIRONMENT;
 const posts=[];let root;
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 globalThis.fetch=async(url,{method,body})=>{
  posts.push([url,method,body.get("mode")]);
  return {ok:true,json:async()=>({preview:{...base,blockingErrors:1,issues:[{severity:"BLOCKING",row:11,sapArticle:"TEST001",reason:"Dua harga aktif berbeda."}]}})};
 };
 try{
  await renderer.act(async()=>{root=renderer.create(React.createElement(component,{mode:"upload"}))});
  assert.equal(posts.length,0);
  const input=root.root.findByProps({"aria-label":"Pilih file pricelist Accessories"});
  assert.equal(input.props.type,"file");assert.doesNotMatch(input.props.className,/hidden/);
  await renderer.act(async()=>input.props.onChange({currentTarget:{files:[new File(["x"],"acc.xlsx")]}}));
  assert.deepEqual(posts,[["/api/promo-board-accessories","POST","preview"]]);
  assert.match(JSON.stringify(root.toJSON()),/TEST001/);
  assert.equal(root.root.findAllByType("button").find(b=>b.children.includes("Aktifkan")).props.disabled,true);
 }finally{if(root)await renderer.act(async()=>root.unmount());globalThis.fetch=prev;globalThis.IS_REACT_ACT_ENVIRONMENT=act}
});
