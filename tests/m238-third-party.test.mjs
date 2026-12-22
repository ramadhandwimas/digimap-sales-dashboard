import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const load=(path,mocks={})=>{
 const module={exports:{}};
 const src=fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports",js)(k=>mocks[k],module,module.exports);
 return module.exports;
};
const helper=load("lib/m238-third-party.ts");
const row=({date="2026-12-07", vendor="",brand="",article="NEW-1",type="Case",store="M238",scheme="ACCESSORIES",qty=1,value=25,week="Week 10 Q1"}={})=>[date,"TEST","Nama Simulasi","INV",article,type,type,qty,value,"",brand,"",scheme,vendor,week,store];
function harness(initial){
 let rows=initial,reads=0,fresh=0;
 const route=load("app/api/product-focus-3pp/route.ts",{
  "next/server":{NextResponse:{json:(body,options)=>({body,...options})}},
  "@/lib/google-sheets":{getSheetRanges:async()=>{reads++;return [rows]},getSheetRangesFresh:async()=>{fresh++;return [rows]}},
  "@/lib/m238-third-party":helper,
 });
 process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="sandbox@example.invalid";
 process.env.GOOGLE_PRIVATE_KEY="fixture";
 return {get:(q="mode=month&month=2026-12")=>route.GET({nextUrl:new URL("https://example.invalid/?"+q)}),set:r=>{rows=r},calls:()=>({reads,fresh})};
}
test("vendor and product added after Cut Off are included, without editing code or target list",async()=>{
 const h=harness([row({vendor:"DINO",brand:"NOMAD",qty:2,value:50})]);
 const a=(await h.get()).body.thirdParty;
 assert.equal(a.suppliers.find(x=>x.supplier==="Dino").brands[0].name,"NOMAD");
 h.set([row({vendor:"  Galaxy  Ion ",brand:"SanDisk",qty:3,value:90}),row({vendor:"galaxy ion",brand:"SANDISK",qty:-1,value:-30})]);
 const cached=(await h.get()).body.thirdParty;
 assert.equal(cached.suppliers.some(x=>x.supplier==="GALAXY ION"),false);
 const b=(await h.get("mode=month&month=2026-12&refresh=1")).body.thirdParty;
 assert.deepEqual(h.calls(),{reads:1,fresh:1});
 const fresh=b.suppliers.filter(x=>x.supplier==="GALAXY ION");
 assert.equal(fresh.length,1);assert.equal(fresh[0].brands.length,1);
 assert.deepEqual([fresh[0].qty,fresh[0].value,fresh[0].staff[0].value],[2,60,60]);
 assert.deepEqual(b.total,{qty:2,value:60});
});
test("only M238 accessory sales in the selected date are grouped; explicit vendor controls brand",async()=>{
 const h=harness([
  row({vendor:"DINO",brand:"Sudio"}),
  row({vendor:"HASTAG",brand:"TORRAS"}),
  row({vendor:"Vendor Baru",brand:"",type:"Case Baru",article:"X2"}),
  row({vendor:"Vendor Baru",brand:"Galaxy",store:"M996"}),
  row({vendor:"Vendor Baru",brand:"Plan",scheme:"VAS"}),
  row({vendor:"Vendor Lain",brand:"Case",date:"2026-12-08"}),
  row({vendor:"#N/A",brand:"APPLE"}),
  row({vendor:"",brand:"LYCUS",article:"LYC1"}),
 ]);
 const a=(await h.get("mode=range&from=2026-12-07&to=2026-12-07")).body.thirdParty;
 assert.equal(a.suppliers.find(x=>x.supplier==="Dino").brands[0].name,"Sudio");
 assert.equal(a.suppliers.find(x=>x.supplier==="IGA").qty,0);
 assert.equal(a.suppliers.find(x=>x.supplier==="Torras").qty,1);
 assert.equal(a.suppliers.find(x=>x.supplier==="Omega").qty,1);
 assert.equal(a.suppliers.find(x=>x.supplier==="VENDOR BARU").brands[0].details[0].article,"X2");
 assert.equal(a.suppliers.some(x=>x.supplier==="VENDOR LAIN"),false);
 assert.deepEqual(a.total,{qty:4,value:100});
});
test("future-year Data Copas period is available and new vendor targets keep existing names",async()=>{
 const h=harness([row({date:"2027-01-02",vendor:"Vendor Baru",brand:"Generic"})]);
 assert.equal((await h.get("mode=month&month=2027-01")).body.thirdParty.suppliers.at(-1).supplier,"VENDOR BARU");
 assert.deepEqual(helper.thirdPartyTargets({Iga:{target:20},"vendor baru":{target:100}}),{IGA:20,"VENDOR BARU":100});
});

test("desktop Third Party renders a discovered vendor, products, and its saved target",async()=>{
 const {createRequire}=await import("node:module");
 const require=createRequire(import.meta.url),React=require("react"),renderer=require("react-test-renderer");
 const m={exports:{}};
 const src=fs.readFileSync(new URL("../components/product-focus-3pp-final-page.tsx",import.meta.url),"utf8");
 const code=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const photo=load("lib/m238-third-party-picture.ts");
 const FakePhoto=({data})=>React.createElement("output",{"data-period":data.periodLabel,"data-mode":data.mode,"data-vendor":data.supplier||"all","data-total":data.total.value});
 new Function("require","module","exports",code)(id=>id==="@/lib/m238-third-party"?helper:id==="@/lib/m238-third-party-picture"?photo:id==="@/components/m238-third-party-photo"?{default:FakePhoto}:require(id),m,m.exports);
 const originalFetch=globalThis.fetch,priorAct=globalThis.IS_REACT_ACT_ENVIRONMENT;
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const h=harness([row({vendor:"Galaxy Ion",brand:"SanDisk",type:"Flash Drive Simulasi",qty:2,value:40000})]);
 const [monthly,weekly]=[(await h.get()).body,(await h.get("mode=week&week=Week%2010%20Q1")).body];
 globalThis.fetch=async url=>({ok:true,json:async()=>String(url).startsWith("/api/manual-target")?{targets:{"galaxy ion":{target:50000}},staff:[]}:String(url).includes("mode=week")?weekly:monthly});
 let root;
 try{
  await renderer.act(async()=>{root=renderer.create(React.createElement(m.exports.default));});
  const vendor=root.root.findAllByType("button").find(x=>x.findAllByType("div").some(n=>n.children.includes("GALAXY ION")));
  assert.ok(vendor,"new vendor button is present");
  await renderer.act(async()=>vendor.props.onClick());
  const page=JSON.stringify(root.toJSON());
  assert.match(page,/Flash Drive Simulasi/);
  assert.match(page,/50\.000/);
  assert.deepEqual(root.root.findAllByType("output").map(x=>[x.props["data-mode"],x.props["data-vendor"],x.props["data-total"]]),[["week","all",40000],["week","GALAXY ION",40000]]);
  const bulan=root.root.findAllByType("button").find(x=>x.children.includes("Bulan"));
  await renderer.act(async()=>bulan.props.onClick());
  assert.deepEqual(root.root.findAllByType("output").map(x=>[x.props["data-mode"],x.props["data-vendor"],x.props["data-total"]]),[["month","all",40000],["month","GALAXY ION",40000]]);

 }finally{if(root)await renderer.act(async()=>root.unmount());globalThis.fetch=originalFetch;globalThis.IS_REACT_ACT_ENVIRONMENT=priorAct;}
});
