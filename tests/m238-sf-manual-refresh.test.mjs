import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {stripTypeScriptTypes} from "node:module";
let code=stripTypeScriptTypes(fs.readFileSync(new URL("../lib/m238-intraday-join.ts",import.meta.url),"utf8"),{mode:"transform"});
code=code.replace(/\bexport\s+function\s+/g,"function ");
const {reconcileSfRefresh}=new Function(code+"\nreturn {reconcileSfRefresh};")();
const date="2026-12-28",daily=(traffic,capturedAt="2026-12-28T10:00:00Z",d=date)=>({date:d,store:"M238",source:"StoreForce Dashboard Daily",sourcePeriod:"Today",traffic,capturedAt,provenance:"authorized direct source",asOf:null});
const read=(sfDaily,d=date)=>({mode:"live",date:d,sf:null,spw:null,sfDaily,warning:null});
test("newly published SF snapshot replaces same-date data",()=>{
 const r=reconcileSfRefresh(read(daily(107)),read(daily(528,"2026-12-28T11:00:00Z")),date);
 assert.equal(r.outcome,"updated");assert.equal(r.read.sfDaily.traffic,528);
});
test("same snapshot reports unchanged, not a false update",()=>{
 const a=read(daily(107));const r=reconcileSfRefresh(a,a,date);
 assert.equal(r.outcome,"unchanged");assert.equal(r.read.sfDaily.traffic,107);
});
test("network or missing SF Daily preserve the last verified total",()=>{
 const a=read(daily(107));
 for(const b of [null,read(null)]){const r=reconcileSfRefresh(a,b,date);assert.equal(r.outcome,"unavailable");assert.equal(r.read.sfDaily.traffic,107);assert.match(r.read.warning,/data terakhir/i)}
});
test("older snapshot cannot replace newer, including downward corrections",()=>{
 const a=read(daily(528,"2026-12-28T11:00:00Z"));
 assert.equal(reconcileSfRefresh(a,read(daily(107)),date).read.sfDaily.traffic,528);
 assert.equal(reconcileSfRefresh(a,read(daily(510,"2026-12-28T12:00:00Z")),date).read.sfDaily.traffic,510);
});
test("previous or mismatched day cannot leak into a new date",()=>{
 const a=read(daily(632,"2026-12-27T20:00:00Z","2026-12-27"),"2026-12-27");
 assert.equal(reconcileSfRefresh(a,null,date).read,null);
 assert.equal(reconcileSfRefresh(null,a,date).read,null);
});
test("zero is a valid observed total, absent snapshot is not zero",()=>{
 assert.equal(reconcileSfRefresh(null,read(daily(0)),date).read.sfDaily.traffic,0);
 assert.equal(reconcileSfRefresh(null,read(null),date).outcome,"unavailable");
});
test("logo alone animates and calls the real fresh data handler, with cooldown",()=>{
 const card=fs.readFileSync(new URL("../components/intraday-traffic-card.tsx",import.meta.url),"utf8");
 const hook=fs.readFileSync(new URL("../components/use-intraday-traffic.ts",import.meta.url),"utf8");
 assert.match(card,/src="\/storeforce-refresh-mark\.png"/);
 assert.match(card,/control\.busy\?"motion-safe:animate-spin"/);
 assert.match(card,/await control\.refresh\(\)/);
 assert.match(card,/5\*60\*1000/);
 assert.doesNotMatch(card,/Perbarui sumber traffic/);
 assert.match(hook,/cache:"no-store"/);
 assert.match(hook,/reconcileSfRefresh\(lastRead\.current,next,date\)/);
 assert.doesNotMatch(hook,/setRead\(null\)/);
});
