import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("direct feature reviews are preview-only, not production public surfaces",()=>{
 for(const page of ["app/price-ticket-preview/page.tsx","app/transaction-preview/page.tsx","app/staff-ar-preview/page.tsx","app/sales-update-preview/page.tsx"])assert.match(read(page),/if\(!isLoginDesignPreview\(\)\)notFound\(\)/);
 const proxy=read("proxy.ts");
 assert.match(proxy,/pathname\.startsWith\("\/api\/price-ticket-preview\/"\)\) && request\.method === "GET"\)\) && isLoginDesignPreview\(\)/);
 const api=read("app/api/price-ticket-preview/[[...slug]]/route.ts");
 assert.match(api,/if\(!isLoginDesignPreview\(\)\)return json/);
 assert.doesNotMatch(api,/export async function (PUT|PATCH|DELETE)/);
 assert.match(proxy,/pathname === "\/api\/price-ticket-preview\/fixed\/masters" && request.method === "POST"/);
 assert.match(api,/if\(parts.join\("\/"\)!=="fixed\/masters"\)return json/);
 assert.match(api,/masterManagementPost\(await request.formData\(\),\{preview:true/);
 assert.match(read("lib/price-ticket-master-management.ts"),/if\(scope.preview&&mode!=='review'\)return result/);
 assert.match(api,/ticketById\(parts\[0\]\)/);
 assert.match(api,/canManage:false/);
});
test("direct review UI uses real components and no live data mutation",()=>{
 assert.match(read("app/price-ticket-preview/page.tsx"),/<FixedPriceTicketWorkspace demo\/>/);
 assert.match(read("app/transaction-preview/page.tsx"),/<TransactionQueue demo showExample\/>/);
 const ui=read("components/price-ticket-workspace.tsx");
 assert.match(ui,/demo\?"\/api\/price-ticket-preview":"\/api\/price-ticket"/);
 assert.match(ui,/if\(demo\|\|recovery\|\|!upload\|\|manageBusy\)return/);
 assert.match(ui,/if\(demo\|\|recovery\|\|!selected\|\|readyBusy\)return/);
 assert.match(ui,/if\(demo\|\|recovery\|\|manageBusy\)return/);
 const recovery=read("app/api/price-ticket-recovery/[[...slug]]/route.ts");
 assert.doesNotMatch(recovery,/export async function (POST|PUT|PATCH|DELETE)/);
 assert.match(recovery,/verifySessionToken/);
 for(const p of ["components/dashboard-access-tracker.tsx","components/dashboard-presence-tracker.tsx"])assert.match(read(p),/path==="\/transaction-preview"\|\|path==="\/price-ticket-preview"\|\|path==="\/staff-ar-preview"\|\|path==="\/sales-update-preview"\|\|path==="\/loading-preview"\)return/);
 assert.match(read("app/workspace-preview/workspace-preview.tsx"),/href="\/price-ticket-preview"/);
});
test("sales update preview is only the requested Daily Sales Staff renderer",()=>{
 const preview=read("app/sales-update-preview/sales-update-preview.tsx");
 assert.match(preview,/makeDailySalesPicture\(demoDailyReport,demoDailyFocus/);
 assert.doesNotMatch(preview,/makeHomeAchievementPicture|Tabel Ringkas|Kartu Visual/);
 assert.doesNotMatch(read("lib/m238-home-achievement-picture.ts"),/SELLING KPI|homeAchievementKpis/);
});

test("public preview only permits static PDF.js GET/HEAD assets and leaves live docs private",async()=>{
 const ts=(await import("typescript")).default,m={exports:{}};let preview=true;
 const NextResponse={next:()=>({kind:"next"}),redirect:()=>({kind:"redirect"}),json:()=>({kind:"auth"})};
 new Function("require","module","exports",ts.transpileModule(read("proxy.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>id==="next/server"?{NextResponse}:id==="@/lib/auth-session"?{SESSION_COOKIE:"session",verifySessionToken:()=>false}:id==="@/lib/m238-login-preview"?{isLoginDesignPreview:()=>preview}:null,m,m.exports);
 const check=(pathname,method="GET")=>m.exports.proxy({nextUrl:{pathname,search:""},method,url:"https://preview.example"+pathname,cookies:{get:()=>undefined}}).kind;
 for(const file of ["pdf.worker.min.mjs","cmaps/UniJIS-UTF16-H.bcmap","standard_fonts/FoxitFixed.pfb","wasm/openjpeg.wasm","iccs/CGATS001Compat-v2-micro.icc"]){assert.equal(check("/pdf-assets/6.5.438/"+file),"next");assert.equal(check("/pdf-assets/6.5.438/"+file,"HEAD"),"next")}
 assert.equal(check("/pdf-assets/6.5.438/pdf.worker.min.mjs","POST"),"redirect");
 assert.equal(check("/pdf-assets/6.5.438/private.docx"),"redirect");
 assert.equal(check("/price-tickets/master/iphone-17.docx"),"redirect");
 assert.equal(check("/api/price-ticket-recovery/iphone-17/pdf"),"auth");
 preview=false;assert.equal(check("/pdf-assets/6.5.438/pdf.worker.min.mjs"),"redirect");assert.equal(check("/api/price-ticket-preview/recovery/iphone-17/pdf"),"auth");
});
