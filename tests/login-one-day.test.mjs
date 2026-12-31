import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {createRequire} from "node:module";
const req=createRequire(import.meta.url);
function load(file,mods={},Clock=Date){
 const module={exports:{}},js=ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports","Date",js)(id=>id in mods?mods[id]:req(id),module,module.exports,Clock);return module.exports;
}
let now=Date.parse("2026-12-08T02:00:00Z");
class Clock extends Date{static now(){return now}}
const auth=load("lib/auth-session.ts",{},Clock);
test("one successful login works after idle and across midnight, then expires exactly at 24 hours",()=>{
 const start=now,t=auth.createSessionToken("fixture","Synthetic",false);
 assert.equal(auth.SESSION_MAX_AGE_SECONDS,86400);assert.equal(auth.sessionCookieOptions.maxAge,86400);assert.equal(auth.sessionCookieOptions.sameSite,"strict");assert.ok(auth.sessionCookieOptions.httpOnly);
 for(const age of [16*60,13*3600,86399]){
  now=start+age*1000;
  const session=auth.verifySessionToken(t);
  assert.equal(session.nik,"fixture");assert.equal(session.exp-start/1000,86400);
 }
 now=start+86400000;assert.equal(auth.verifySessionToken(t),null);
});
test("SPV role upgrade keeps the exact original expiry instead of adding another day",()=>{
 const start=now,t=auth.createSessionToken("fixture","Synthetic",false);
 const original=auth.verifySessionToken(t);now=start+6*3600000;
 const upgraded=auth.createSessionToken(original.nik,original.name,true,original.exp);
 assert.equal(auth.verifySessionToken(upgraded).exp,original.exp);
 assert.equal(auth.verifySessionToken(upgraded).isSpv,true);
 assert.equal(auth.existingSessionCookieOptions(original.exp).maxAge,18*3600);
 now=original.exp*1000;assert.equal(auth.verifySessionToken(upgraded),null);
});
test("session check reuses the signed cookie without rolling expiry, exposing staff details or reading Google Sheets",async()=>{
 let warmed=0;
 const NextResponse={json:(body,init={})=>({body,status:init.status||200,headers:init.headers})};
 const route=load("app/api/auth/login/route.ts",{
  "next/server":{NextResponse},"next/cache":{unstable_cache:fn=>fn},
  "@/lib/google-sheets":{getSheetRangesFresh:async()=>{warmed++;throw Error("unexpected")}},
  "@/lib/auth-session":auth,
  "@/lib/m238-daily-motivation":load("lib/m238-daily-motivation.ts")
 });
 const token=auth.createSessionToken("fixture","Synthetic",true);
 const result=await route.GET({cookies:{get:()=>({value:token})}});
 assert.deepEqual(result.body,{ok:true,signedIn:true});assert.equal(warmed,0);
 assert.equal(result.headers["cache-control"],"private, no-store");
});
test("manual logout clears the same strict cookie and the login page only returns to dashboard pages",async()=>{
 const result=load("app/api/auth/logout/route.ts",{
  "next/server":{NextResponse:{redirect:(url,status)=>({url,status,headers:new Headers(),cookies:{set:(...args)=>{result.cookie=args}}})}},
  "@/lib/auth-session":auth
 });
 const r=await result.POST({url:"https://example.invalid/api/auth/logout"});assert.equal(r.status,303);assert.equal(r.url.pathname,"/login");
 assert.deepEqual(result.cookie,[auth.SESSION_COOKIE,"",{...auth.sessionCookieOptions,maxAge:0}]);
 const {loginReturnPath}=load("lib/m238-login-return.ts");
 assert.equal(loginReturnPath("/promo-board?filter=all"),"/promo-board?filter=all");
 for(const bad of ["https://example.invalid","//example.invalid","/\\example.invalid","/../login","/api/auth/logout","/login/","/api/","/\nevil"])assert.equal(loginReturnPath(bad),"/");
});
test("no client idle timer forcibly logs out an open Dashboard",()=>{
 assert.doesNotMatch(fs.readFileSync(new URL("../app/layout.tsx",import.meta.url),"utf8"),/IdleLogout/);
});
