import test from "node:test";
import assert from "node:assert/strict";
import {calculateSpvIncentive,projectSpvIncentive,spvSalesFocus,spvPointsShortfall} from "../lib/m238-spv-incentive.ts";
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

test("shortfall and focus tell team the extra category sales needed to qualify",()=>{
 const score=calculateSpvIncentive(fixture(60,12,10));assert.equal(score.points,82);assert.equal(spvPointsShortfall(score),3);
 const f=spvSalesFocus(score);assert.deepEqual([f.key,f.sales,f.gain,f.remaining,f.goal,f.canReach],["accessories",3,3,0,85,true]);
});
test("focus chooses the cheapest category that can close the eligibility gap",()=>{
 const target={device:6000,accessories:300,vas:100,amount:6400};
 // Device 50pts, ACC 24pts, VAS 8pts. Three remaining points can be gained in Device or ACC.
 const score=calculateSpvIncentive(fixture(5000,240,80,target));
 const f=spvSalesFocus(score);assert.equal(f.key,"accessories");assert.equal(f.sales,30);assert.equal(f.gain,3);
});
test("qualifying score prioritizes remaining weighted category gap toward 100",()=>{
 const score=calculateSpvIncentive(fixture(60,24,9));const f=spvSalesFocus(score);
 assert.equal(f.key,"accessories");assert.equal(f.goal,100);assert.equal(f.gain,6);assert.equal(f.sales,6);assert.equal(f.remaining,1);
 assert.equal(spvSalesFocus(calculateSpvIncentive(fixture(60,30,10))),null);
});
test("projection uses last recorded day not today, no fabricated date",()=>{
 const o={...fixture(30,12,4),daily:[{date:"2026-12-14"},{date:"2026-12-15"}]};
 const p=projectSpvIncentive(o,"2026-12-20");assert.equal(p.asOf,"2026-12-15");assert.equal(p.elapsed,15);assert.equal(p.daysInMonth,31);
 assert.equal(p.score.points,60+24*31/30+8*31/30);assert.equal(p.score.total,2792000);
 assert.equal(projectSpvIncentive(fixture(30,12,4),"2026-12-20"),null);
});
test("projection uses actual for a past month and does not project future or invalid dates",()=>{
 const o={...fixture(60,24,9),daily:[{date:"2026-12-20"}]};
 const p=projectSpvIncentive(o,"2027-01-01");assert.equal(p.closed,true);assert.equal(p.score.total,2790000);
 assert.equal(projectSpvIncentive(o,"2026-11-30"),null);
 assert.equal(projectSpvIncentive(o,"2026-12-19"),null);
 assert.equal(projectSpvIncentive({...o,daily:[{date:"2026-12-32"}]},"2026-12-30"),null);
});
test("future rollover and missing target projection",()=>{
 const o={...fixture(30,15,5),period:"2027-01",daily:[{date:"2027-01-15"}]};
 assert.equal(projectSpvIncentive(o,"2027-01-16").score.total,3000000);
 assert.equal(projectSpvIncentive({...o,target:{...o.target,vas:0}},"2027-01-16"),null);
});
