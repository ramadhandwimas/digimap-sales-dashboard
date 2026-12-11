import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

function load(file,mocks){
 const module={exports:{}};
 const js=ts.transpileModule(fs.readFileSync(new URL("../"+file,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports",js)(id=>{assert.ok(id in mocks,id);return mocks[id]},module,module.exports);
 return module.exports;
}
const day="2025-01-01";
const sale=(date,store,scheme,amount,article,description,category,brand)=>{
 const row=[];Object.assign(row,{0:date,1:"staff1",2:"Staff 1",3:"inv1",4:article,5:description,6:"ITEM",7:1,8:amount,9:category,10:brand,12:scheme,14:"Week 1 Q2",15:store});return row;
};
const device=sale(day,"M238","DEVICES",10000,"SKU1","iPhone","IPHONE","APPLE");
const vas=sale(45658,"M238","VAS",3000,"QOALA","Qoala","VAS","QOALA");
const foreign=sale(day,"M996","DEVICES",999999,"SKU2","iPhone","IPHONE","APPLE");

for(const route of ["staff","lob","vas"])test(route+" detail: M238 only, date serial and text, no active sales reads",async()=>{
 const calls=[];
 const getSheetRanges=async(id,ranges)=>{
  calls.push(ranges);
  if(calls.length===1)return [[[day],[45658],["2025-01-02"],[day]]];
  return [[device,vas],[foreign]];
 };
 const archive=load("lib/m238-archive-day.ts",{"./google-sheets":{getSheetRanges}});
 const handler=load("app/api/daily-"+route+"-detail/route.ts",{"@/lib/m238-archive-day":archive,"@/lib/google-sheets":{getSheetRanges},"next/server":{NextResponse:{json:(body,options)=>({body,status:options?.status??200})}}});
 process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL="fixture@example.test";process.env.GOOGLE_PRIVATE_KEY="fixture";
 const reply=await handler.GET({nextUrl:new URL("https://example.test/?date="+day)});
 assert.equal(reply.status,200);
 assert.equal(reply.body.source,"Data Copas Archive 2025");
 assert.equal(reply.body.staff.length,1);
 const output=JSON.stringify(reply.body);
 assert.equal(output.includes("999999"),false);
 assert.ok(output.includes(route==="vas"?"3000":"10000"));
 assert.deepEqual(calls,[["'Data Copas Archive 2025'!A2:A32755"],["'Data Copas Archive 2025'!A2:S3","'Data Copas Archive 2025'!A5:S5"]]);
});
