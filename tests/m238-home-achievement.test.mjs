import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const cache=new Map();
function load(path){
 if(cache.has(path))return cache.get(path);
 const m={exports:{}};
 const js=ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports",js)(id=>load("lib/"+id.replace(/^\.\//,"")+".ts"),m,m.exports);
 cache.set(path,m.exports);return m.exports;
}
const {buildHomeAchievement,achievementTable,achievementRemaining,homeAchievementKpis}=load("lib/m238-home-daily-achievement.ts");
const {fetchHomeAchievement,paintHomeAchievement}=load("lib/m238-home-achievement-picture.ts");
const today="2026-12-24",checkedAt="2026-12-24T15:48:00Z";
const target={amount:1000,device:700,accessories:200,vas:100};
const row=(date,amount,scheme="DEVICES",store="M238",key="M238|x")=>({date,amount,scheme,store,key,id:"S1",name:"Staff",invoice:"1",article:"X",description:"Sample",type:"",qty:1,category:"",brand:"",core:"",vendor:""});
test("MTD replaces only today's booked data with committed active SPW, including both POS",()=>{
 const booked=[row("2026-12-23",400),row(today,100),row("2026-12-25",999),row("2026-11-30",999),row(today,200,"DEVICES","M118")];
 const active=[row(today,150),row(today,100,"ACCESSORIES","M238","M996|x"),row(today,50,"VAS"),row("2026-12-23",800)];
 const r=buildHomeAchievement({today,checkedAt,target,booked,active,activeToday:true});
 assert.deepEqual(r.actual,{amount:700,device:550,accessories:100,vas:50});
 assert.equal(r.asOf,today);assert.equal(r.liveToday,true);
 assert.deepEqual(r.daySales,{amount:300,device:150,accessories:100,vas:50});
 assert.equal(achievementRemaining(r).remaining,7);assert.equal(achievementRemaining(r).perDay.amount,300/7);
 assert.equal(r.estimate.amount,700*31/24);
 assert.ok(Math.abs(r.point.amount-(550/700*60+15+5))<0.000001);
 assert.equal(achievementTable(r)[3].cells[0].text,"-Rp 300");
});
test("without fresh active SPW, use booked history and the last actual date for projection",()=>{
 const r=buildHomeAchievement({today,checkedAt,target,booked:[row("2026-12-23",500)],active:[row("2026-12-23",999)],activeToday:false});
 assert.equal(r.actual.amount,500);assert.equal(r.asOf,"2026-12-23");assert.equal(r.estimate.amount,500*31/23);
 assert.equal(achievementTable(r)[2].cells[0].text,"50%");
});
test("zero sold after exchange may replace today's booked row; vouchers excluded and point capped",()=>{
 const r=buildHomeAchievement({today,checkedAt,target,booked:[row(today,500),row("2026-12-23",900),{...row("2026-12-23",50),description:"VOUCHER"}],active:[],activeToday:true});
 assert.equal(r.actual.amount,900);assert.equal(r.point.device,60);assert.equal(r.asOf,today);
});
test("unconfigured target never shows a fake achievement or variance",()=>{
 const r=buildHomeAchievement({today,checkedAt,target:{amount:0,device:0,accessories:0,vas:0},booked:[],active:[],activeToday:false});
 const t=achievementTable(r);
 assert.equal(t[0].cells[0].text,"—");assert.equal(t[2].cells[0].text,"—");assert.equal(t[3].cells[0].text,"—");assert.equal(t[4].cells[0].text,"—");assert.equal(t[6].cells[0].text,"—");
});
test("PNG drawing includes every heading, source date and all metric rows",()=>{
 const r=buildHomeAchievement({today,checkedAt,target,booked:[row(today,800)],active:[],activeToday:false});const strings=[];
 const ctx={fillRect(){},measureText(v){return{width:v.length*12}},fillText(v){strings.push(v)},beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},fill(){},stroke(){}};
 paintHomeAchievement(ctx,r);
 for(const label of ["M238   /   DIGIMAP PIM 2","DAILY SALES UPDATE","Desember 2026","DEVICE","ACCESSORIES","VAS","Target","MTD SALES","Variance","Estimasi","% Estimasi","POINT STORE","SALES HARI INI","KEJAR TARGET / HARI","Sales tanggal data","Kejar / hari"])assert.ok(strings.includes(label),label);
});
test("fresh fetch runs on each prepare and rejects failed server responses",async()=>{
 const original=global.fetch;let calls=0;
 const report=buildHomeAchievement({today,checkedAt,target,booked:[row(today,600)],active:[],activeToday:false});
 try{global.fetch=async(url,opts)=>{assert.equal(url,"/api/home-daily-achievement");assert.equal(opts.cache,"no-store");calls++;return calls===3?Response.json({error:"terbaru gagal"},{status:503}):Response.json(report)};
 await fetchHomeAchievement();await fetchHomeAchievement();await assert.rejects(fetchHomeAchievement,/terbaru gagal/);assert.equal(calls,3)
 }finally{global.fetch=original}
});
test("Home mobile and classic/desktop both include report preparation; API uses fresh read",()=>{
 assert.match(read("components/mobile-dashboard-app.tsx"),/sheet==="share"&&tab==="home"\?<HomeAchievementShare/);
 assert.match(read("components/overview-main.tsx"),/<HomeAchievementShare\/>/);
 const ui=read("components/home-achievement-share.tsx");assert.match(ui,/navigator\.share\(\{files:/);assert.match(ui,/m238:data-activity/);assert.match(ui,/download=\{photo.file.name\}/);
 const route=read("app/api/home-daily-achievement/route.ts");assert.match(route,/getSheetRangesFresh/);assert.match(route,/loadTargetBookedRows/);assert.match(route,/adjustExchangeSales/);assert.match(route,/"cache-control":"no-store"/);
});

test("daily pace uses the last data date, not a later collection date; month end never divides by zero",()=>{
 const r=buildHomeAchievement({today,checkedAt,target,booked:[row("2026-12-23",500)],active:[],activeToday:false});
 assert.equal(r.daySales.amount,500);assert.equal(achievementRemaining(r).remaining,8);assert.equal(achievementRemaining(r).perDay.amount,62.5);
 const end=buildHomeAchievement({today:"2026-12-31",checkedAt,target,booked:[row("2026-12-31",500)],active:[],activeToday:false});
 assert.equal(achievementRemaining(end).remaining,0);assert.equal(achievementRemaining(end).perDay.amount,null);
});
test("landscape report shows both daily metrics and traditional table, all categories and point",()=>{
 const {paintHomeAchievementTable,achievementTablePictureSize}=load("lib/m238-home-achievement-picture.ts");
 const r=buildHomeAchievement({today,checkedAt,target,booked:[row(today,800)],active:[],activeToday:false});
 const strings=[];const ctx={fillRect(){},measureText(v){return{width:v.length*12}},fillText(v){strings.push(v)}};
 paintHomeAchievementTable(ctx,r);
 for(const label of ["REKAP SALES HARIAN","TOTAL SALES","DEVICE","ACCESSORIES","VAS","Target","MTD Sales","%Ach","Variance","Estimasi","%Est","Point Store","Sales hari ini","Kejar / hari"])assert.ok(strings.includes(label),label);
 assert.ok(achievementTablePictureSize.width>achievementTablePictureSize.height);
});
test("two share formats are selectable and changing design invalidates the old photo",()=>{
 const ui=read("components/home-achievement-share.tsx");
 assert.match(ui,/Tabel Ringkas/);assert.match(ui,/Kartu Visual/);assert.match(ui,/selectDesign\(next:AchievementDesign\)\{if\(next===design\)return;reset\(\);setDesign\(next\)\}/);
 assert.match(ui,/makeHomeAchievementPicture\(report,design\)/);
});

test("Share Report removes only the four unused legacy export choices and keeps dedicated reports",()=>{
 const mobile=read("components/mobile-dashboard-app.tsx");
 const menu=mobile.slice(mobile.indexOf('<Sheet open={sheet==="share"}'),mobile.indexOf('<Sheet open={sheet==="home-sales"}'));
 for(const legacy of ["Copy Summary","Download Picture","Download PDF","Download Excel"])assert.ok(!menu.includes(legacy),legacy);
 for(const kept of ["HomeAchievementShare","StaffTargetComparisonShare","Pencapaian Staff","Daily Sales Staff + ACC Fokus & VAS","WhatsApp Summary","Cancel"])assert.ok(menu.includes(kept),kept);
 assert.match(read("components/home-achievement-share.tsx"),/Tabel Ringkas/);
 assert.match(read("components/home-achievement-share.tsx"),/Kartu Visual/);
});

test("store selling KPIs use actual Daily and MTD value, with inclusive targets and no division by zero",()=>{
 const active=[{...row(today,850),qty:1},{...row(today,100,"ACCESSORIES"),qty:1},{...row(today,50,"VAS"),qty:0}];
 const r=buildHomeAchievement({today,checkedAt,target,booked:[{...row("2026-12-23",1000),qty:1,invoice:"2"}],active,activeToday:true});
 const k=homeAchievementKpis(r);
 assert.deepEqual(k.map(v=>[v.daily.text,v.daily.tone]),[["10,00%","positive"],["5,00%","positive"],["2,0","positive"]]);
 assert.deepEqual(k.map(v=>[v.mtd.text,v.mtd.tone]),[["5,00%","negative"],["2,50%","negative"],["1,5","negative"]]);
 const empty=homeAchievementKpis(buildHomeAchievement({today,checkedAt,target,booked:[],active:[],activeToday:false}));
 assert.ok(empty.every(v=>v.mtd.text==="—"&&v.mtd.tone===undefined));
});
