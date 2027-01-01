import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const m={exports:{}};
new Function("module","exports",ts.transpileModule(read("lib/m238-staff-target-only-picture.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const {paintStaffTargetOnly,staffTargetOnlySize,fetchStaffTargetOnly,makeStaffTargetOnlyPicture}=m.exports;
const v=(amount,device,accessories,vas)=>({amount,device,accessories,vas});
const data={period:"2027-01",store:v(29049000000,25732535477,2000000000,1316464523),allocated:v(3050145000,2701916225,210000000,138228775),shareTotal:.105,staff:[
 {name:"Staff A",id:"1",position:"Sales",share:.105,targets:v(3050145000,2701916225,210000000,138228775)},
 {name:"Staff MT",id:"2",position:"MT",share:null,targetExempt:true,targets:v(null,null,null,null)},
 {name:"Staff C",id:"3",position:"Sales",share:0,targets:v(0,0,0,0)}]};
test("target PNG includes selected month, store and allocations, all four target columns, no achievement",()=>{
 const calls=[];let ctx={fillRect(){},measureText(s){return{width:s.length*10}},fillText(s,x,y,max){calls.push({s,x,y,max})}};
 paintStaffTargetOnly(ctx,data,"2027-01-01T04:50:00Z");
 const strings=calls.map(c=>c.s);
 for(const value of ["Januari 2027","TARGET BULANAN STAFF","VALUE","DEVICE","ACC","VAS","Rp 29.049.000.000","Rp 25.732.535.477","Rp 2.000.000.000","Rp 1.316.464.523","Rp 3.050.145.000","Rp 2.701.916.225","Rp 210.000.000","Rp 138.228.775","Staff MT","Tanpa target","Rp 0","TOTAL ALOKASI STAFF","—"])assert.ok(strings.includes(value),value);
 assert.ok(strings.some(s=>s.includes("Bobot staff belum 100%")));
 assert.ok(!strings.some(s=>/aktual|achievement|pencapaian|\bgap\b|\bach\b/i.test(s)));
 const {width,height}=staffTargetOnlySize(data);
 for(const {x,y} of calls){assert.ok(x>=0&&x<=width);assert.ok(y>=0&&y<=height)}
});
test("target-only uses current selected month and never calls sales actual endpoint",async()=>{
 const orig=global.fetch;
 try{
 global.fetch=async(url,opts)=>{assert.equal(url,"/api/team-monthly-targets?period=2027-01");assert.equal(opts.cache,"no-store");return Response.json(data)};
 assert.deepEqual(await fetchStaffTargetOnly("2027-01"),data);
 global.fetch=async()=>Response.json({...data,period:"2026-12"});await assert.rejects(fetchStaffTargetOnly("2027-01"));
 global.fetch=async()=>Response.json({...data,staff:[{name:"Invalid",targets:v("broken",0,0,0)}]});await assert.rejects(fetchStaffTargetOnly("2027-01"));
 }finally{global.fetch=orig}
});
test("PNG export invokes canvas with correct dimensions and MIME",async()=>{
 const orig=global.document;let c={getContext(){return {fillRect(){},measureText(s){return{width:s.length*10}},fillText(){}}},toBlob(cb,mime){assert.equal(mime,"image/png");cb(new Blob(["png"],{type:mime}))}};
 global.document={createElement(name){assert.equal(name,"canvas");return c}};
 try{const blob=await makeStaffTargetOnlyPicture(data,"2027-01-01T00:00:00Z");assert.equal(blob.type,"image/png");assert.equal(c.width,1560);assert.equal(c.height,staffTargetOnlySize(data).height)}finally{global.document=orig}
});
test("Team target and comparison controls live only in Share Report; existing achievement remains",()=>{
 const app=read("components/mobile-dashboard-app.tsx"),ui=read("components/staff-target-comparison-share.tsx");
 assert.equal((app.match(/<StaffTargetComparisonShare /g)||[]).length,1);
 assert.doesNotMatch(app,/snap\?<StaffTargetComparisonShare/);
 assert.match(app,/tab==="team"\?<div className="m238m-action-list"/);assert.doesNotMatch(app,/tab==="team"&&periodMode==="month"\?<div className="m238m-action-list"/);
 assert.match(app,/setSheet\("staff-target-share"\)/);assert.match(app,/setSheet\("staff-comparison-share"\)/);assert.match(app,/setSheet\("staff-report"\)/);
 assert.match(ui,/targetOnly\?\`M238-Target-Staff-/);assert.match(ui,/!targetOnly\?<div.*Kategori target staff/);assert.match(ui,/navigator.share\(\{files/);assert.match(ui,/download=\{photo.file.name\}/);
});
