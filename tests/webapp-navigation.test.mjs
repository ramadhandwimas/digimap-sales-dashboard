import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import postcss from "postcss";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const code=read("components/webapp-route-navigation.tsx");
const css=read("app/globals.css"),layout=read("app/layout.tsx");
function route(pathname){
 const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const mod={exports:{}};
 const jsx=(type,props)=>({type,props});
 new Function("require","module","exports",js)(name=>name==="next/navigation"?{usePathname:()=>pathname}:name==="lucide-react"?{ArrowLeft:"svg"}:name==="react/jsx-runtime"?{jsx,jsxs:jsx}:assert.fail("unexpected "+name),mod,mod.exports);
 return mod.exports.default();
}
test("every dedicated dashboard route has a working direct return without browser history",()=>{
 const app=new URL("../app/",import.meta.url);
 const paths=fs.readdirSync(app,{withFileTypes:true}).filter(x=>x.isDirectory()&&fs.existsSync(new URL(x.name+"/page.tsx",app))).map(x=>"/"+x.name);
 assert(paths.length>=13);
 for(const pathname of paths){
   const nav=route(pathname);
   if(["/login","/price-ticket","/promo-board","/transaction-queue","/price-upload","/workspace-preview"].includes(pathname)){assert.equal(nav,null);continue;}
   assert.equal(nav.type,"nav",pathname);
   assert.equal(nav.props.children.type,"a",pathname);
   assert.equal(nav.props.children.props.href,"/",pathname);
 }
 assert.equal(route("/"),null);
 assert.match(read("components/price-ticket-workspace.tsx"),/<a href="\/" className=\{styles\.back\}/);
 assert.match(read("components/promo-board-v9.tsx"),/<a href="\/" className="inline-flex/);
 assert.match(read("components/transaction-queue.tsx"),/href=\{demo\?"\/workspace-preview":"\/"\}/);
 assert.match(read("app/promo-board/page.tsx"),/redirect\("\/transaction-queue\?view=pricelist"\)/);
});
test("standalone mode is detected before stored theme and route navigation is mounted globally",()=>{
 assert.match(layout,/navigator\.standalone === true \|\| window\.matchMedia\("\(display-mode: standalone\)"\)\.matches/);
 assert.match(layout,/dataset\.m238Webapp = "true"/);
 assert.match(layout,/dataset\.m238IosWebapp = "true"/);
 assert(layout.indexOf("dataset.m238Webapp")<layout.indexOf("localStorage.getItem"));
 assert.match(layout,/<WebAppRouteNavigation\/><\{children\}>|<WebAppRouteNavigation\/>\{children\}/);
});
test("classic hamburger, drawer, new mobile header, promo and Price Ticket all respect status bar",()=>{
 const root=postcss.parse(css);
 const standalone=root.nodes.find(n=>n.type==="atrule"&&n.params==="(max-width:1023px)"&&n.toString().includes("m238-webapp-safe-top"));
 assert(standalone);
 const get=(selection,prop)=>standalone.nodes.find(n=>n.type==="rule"&&n.selector.includes(selection))?.nodes.find(n=>n.prop===prop)?.value;
 assert.equal(get(".m238-main > header","padding-top"),"var(--m238-webapp-safe-top)");
 assert.equal(get(".m238-menu-open","top"),"calc(11px + var(--m238-webapp-safe-top))");
 assert.equal(get(".m238-sidebar > div","padding-top"),"var(--m238-webapp-safe-top)");
 assert.equal(get(".m238m-header","padding-top"),"calc(10px + var(--m238-webapp-safe-top))");
 assert.equal(get(".pb-toolbar","padding-top"),"calc(8px + var(--m238-webapp-safe-top))");
 assert.equal(get("price-ticket-module","padding-top"),"calc(14px + var(--m238-webapp-safe-top))");
 assert.equal(get(".m238-webapp-route-nav","position"),"sticky");
 assert.match(get(".m238-webapp-route-nav","padding"),/var\(--m238-webapp-safe-top\)/);
 assert.match(css,/\.m238-webapp-route-nav \{ display:none; \}/);
 assert.match(css,/@media print \{ \.m238-webapp-route-nav \{ display:none !important; \} \}/);
});
