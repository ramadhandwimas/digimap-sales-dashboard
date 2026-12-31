import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=path=>fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");
const app=source("components/mobile-dashboard-app.tsx"),home=source("components/home-achievement-share.tsx"),staff=source("components/staff-achievement-share.tsx"),route=source("app/api/home-daily-achievement/route.ts"),period=source("components/period-achievement-share.tsx");
test("Home restores both original photo designs without removing new active-period report",()=>{
 assert.match(app,/<HomeAchievementShare[^>]*asOfDate=\{activeDates.to\}/);
 assert.match(app,/<PeriodShare[^>]*range=\{activeDates\}/);
 assert.match(home,/Tabel Ringkas/);assert.match(home,/Kartu Visual/);assert.match(home,/fetchHomeAchievement\(period\)/);
});
test("Staff original Harian MTD Mingguan, categories, AR and target recovery remain selectable",()=>{
 assert.match(app,/<StaffAchievementShare[^>]*initialDate=/);
 assert.match(app,/initialMode=\{periodMode==="month"\?"daily"/);
 for(const option of ["Harian","MTD","Mingguan","AR ACC","Target Berikutnya","REPORT_CATEGORIES"])assert.ok(staff.includes(option));
 assert.match(app,/Foto ringkasan staff/);
});
test("Historical monthly reports read selected month through selected end not current month",()=>{
 assert.match(route,/searchParams.get\("asOf"\)/);assert.match(route,/today>now/);
 assert.match(route,/loadTargetBookedRows\(email,key,period\+"-01",today,exchange\)/);
 assert.match(route,/activeToday=today===now&&todayRows.length>0/);
 assert.match(source("lib/m238-home-achievement-picture.ts"),/encodeURIComponent\(asOfDate\)/);
});
test("Daily sales report remains explicit in non-today filters",()=>{assert.match(app,/Foto Daily · Pilih Hari Ini/);assert.match(app,/tab==="sales"&&isLiveDaily/);});
test("Old iPad without Canvas roundRect uses an equivalent path",()=>{
 const line=period.split("\n").find(l=>l.includes("const rect=(color"));
 const render=new Function("g",line.replace(/:string|:number/g,"")+";return rect;");
 let called=[];const g=Object.fromEntries(["beginPath","fill","rect","moveTo","arcTo","closePath"].map(method=>[method,()=>called.push(method)]));
 render(g)("#fff",1,2,40,50,6);assert.equal(called.filter(x=>x==="arcTo").length,4);assert.ok(called.includes("fill"));
 called=[];render(g)("#fff",1,2,40,50,0);assert.deepEqual(called,["beginPath","rect","fill"]);
});
