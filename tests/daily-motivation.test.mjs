import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
function load(path, env = process.env) {
  const mod={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(new URL(path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function("module","exports","process",code)(mod,mod.exports,{env});
  return mod.exports;
}
const {dailyMotivation,motivationMessages,jakartaMotivationDate}=load("../lib/m238-daily-motivation.ts");
const roster=Array.from({length:33},(_,i)=>String(100000+i));
test("all configured store members receive distinct motivational lines every day",()=>{
 for(let n=0;n<90;n++){
  const date=new Date(Date.UTC(2026,11,26+n,2));
  const messages=roster.map(nik=>dailyMotivation(nik,roster,date).text);
  assert.equal(new Set(messages).size,roster.length);
 }
 assert.equal(new Set(motivationMessages).size,motivationMessages.length);
});
test("same staff, same Jakarta day and shuffled roster keep the same message",()=>{
 const dateA=new Date("2026-12-25T17:00:01Z"), dateB=new Date("2026-12-26T16:59:59Z");
 assert.deepEqual(dailyMotivation(roster[7],roster,dateA),dailyMotivation(roster[7],[...roster].reverse(),dateB));
});
test("motivation rotates at Jakarta midnight, including year boundaries",()=>{
 const a=new Date("2026-12-31T16:59:59Z"),b=new Date("2026-12-31T17:00:00Z");
 assert.equal(jakartaMotivationDate(a),"2026-12-31");
 assert.equal(jakartaMotivationDate(b),"2027-01-01");
 assert.notEqual(dailyMotivation(roster[0],roster,a).text,dailyMotivation(roster[0],roster,b).text);
});
test("design demo cannot bypass production login or unknown deployment context",()=>{
 for(const env of [{VERCEL_ENV:"production",NODE_ENV:"development"},{CONTEXT:"production",VERCEL_ENV:"preview"},{NODE_ENV:"production"},{}]){
  assert.equal(load("../lib/m238-login-preview.ts",env).isLoginDesignPreview(),false);
 }
 for(const env of [{VERCEL_ENV:"preview",NODE_ENV:"production"},{CONTEXT:"deploy-preview"},{NODE_ENV:"development"}]){
  assert.equal(load("../lib/m238-login-preview.ts",env).isLoginDesignPreview(),true);
 }
});
