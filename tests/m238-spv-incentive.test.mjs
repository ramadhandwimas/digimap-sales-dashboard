import test from "node:test";
import assert from "node:assert/strict";
import {calculateSpvIncentive} from "../lib/m238-spv-incentive.ts";
const fixture=(device,accessories,vas,target={device:60,accessories:30,vas:10,amount:100})=>({period:"2026-12",target,summary:{device,accessories,vas,amount:device+accessories+vas}});
test("93 points: cumulative category value = Rp2,790,000",()=>{
 const result=calculateSpvIncentive(fixture(60,24,9));
 assert.equal(result.points,93);assert.equal(result.total,2790000);assert.equal(result.eligible,true);
 assert.deepEqual(result.rows.map(r=>r.contribution),[1800000,720000,270000]);
});
test("85 exact points qualifies and 84.99 does not",()=>{
 assert.equal(calculateSpvIncentive(fixture(60,15,10)).total,2550000);
 const below=calculateSpvIncentive(fixture(60,14.99,10));assert.equal(below.eligible,false);assert.equal(below.total,0);
});
test("overachievement cannot compensate underperforming category",()=>{
 const result=calculateSpvIncentive(fixture(100,20,5));assert.equal(result.points,85);assert.equal(result.total,2550000);assert.equal(result.storeAchievement,125);
});
test("incentive never exceeds Rp3m; negative sales do not create negative points",()=>{
 assert.equal(calculateSpvIncentive(fixture(120,60,20)).total,3000000);
 assert.equal(calculateSpvIncentive(fixture(-20,30,10)).points,40);
});
test("missing target or invalid amount does not display fabricated zero",()=>{
 const missing=calculateSpvIncentive(fixture(60,24,9,{device:60,accessories:0,vas:10,amount:100}));assert.equal(missing.ready,false);assert.equal(missing.total,null);
 assert.equal(calculateSpvIncentive(fixture(NaN,24,9)).total,null);
});
test("all categories at target get full amount",()=>{
 const r=calculateSpvIncentive(fixture(60,30,10));assert.equal(r.total,3000000);assert.equal(r.points,100);assert.equal(r.potentialRemaining,0);
});
test("total matches displayed rounded category amounts",()=>{
 const r=calculateSpvIncentive(fixture(51.123456,28.765432,9.123456));assert.equal(r.total,r.rows.reduce((s,x)=>s+x.contribution,0));
});
