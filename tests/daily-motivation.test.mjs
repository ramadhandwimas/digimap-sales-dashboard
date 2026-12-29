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
const {loginMotivation,motivationMessages,jakartaMotivationDate,LOGIN_MOTIVATION_COOKIE,LOGIN_MOTIVATION_COOKIE_AGE}=load("../lib/m238-daily-motivation.ts");
test("each successful login in the same day rotates through all 48 quotes without repetition",()=>{
 const now=new Date("2026-12-30T03:00:00Z");
 let previous,first;const seen=new Set();
 for(let i=0;i<motivationMessages.length;i++){
  const message=loginMotivation(previous,now,()=>0.37);
  first??=message;
  assert.equal(message.day,"2026-12-30");
  assert.ok(!seen.has(message.text));
  seen.add(message.text);previous=String(message.index);
 }
 assert.equal(seen.size,motivationMessages.length);
 assert.equal(loginMotivation(previous,now).text,first.text);
 assert.equal(new Set(motivationMessages).size,motivationMessages.length);
});
test("the same previous quote changes even when randomized start is not used",()=>{
 const date=new Date("2026-12-25T17:00:01Z");
 const first=loginMotivation(undefined,date,()=>0);
 const second=loginMotivation(String(first.index),date,()=>0);
 assert.notEqual(first.text,second.text);assert.equal(second.index,1);
});
test("rotation continues across Jakarta midnight and year boundary",()=>{
 const a=new Date("2026-12-31T16:59:59Z"),b=new Date("2026-12-31T17:00:00Z");
 assert.equal(jakartaMotivationDate(a),"2026-12-31");
 assert.equal(jakartaMotivationDate(b),"2027-01-01");
 const first=loginMotivation(undefined,a,()=>0.5),next=loginMotivation(String(first.index),b,()=>0.5);
 assert.notEqual(first.text,next.text);assert.equal(next.index,first.index+1);
});
test("invalid cookie falls back to a valid first quote; cookie stores only an index",()=>{
 for(const value of ["","NaN","-1","9000","1.5","<bad>"])assert.equal(loginMotivation(value,new Date(),()=>0.5).index,24);
 assert.equal(LOGIN_MOTIVATION_COOKIE,"m238_login_motivation");
 assert.equal(LOGIN_MOTIVATION_COOKIE_AGE,365*86400);
});
test("welcome does not label motivation as a daily quote",()=>{
 const ui=fs.readFileSync(new URL("../app/login/login-experience.tsx",import.meta.url),"utf8");
 assert.match(ui,/Motivation for You/);assert.doesNotMatch(ui,/Today’s Motivation|dayLabel/);
 assert.match(ui,/demoPreviousMotivation\.current/);
});
test("design demo cannot bypass production login or unknown deployment context",()=>{
 for(const env of [{VERCEL_ENV:"production",NODE_ENV:"development"},{CONTEXT:"production",VERCEL_ENV:"preview"},{NODE_ENV:"production"},{}]){
  assert.equal(load("../lib/m238-login-preview.ts",env).isLoginDesignPreview(),false);
 }
 for(const env of [{VERCEL_ENV:"preview",NODE_ENV:"production"},{CONTEXT:"deploy-preview"},{NODE_ENV:"development"}]){
  assert.equal(load("../lib/m238-login-preview.ts",env).isLoginDesignPreview(),true);
 }
});
