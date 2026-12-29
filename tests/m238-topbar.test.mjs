import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const app=readFileSync("components/mobile-dashboard-app.tsx","utf8");
const css=readFileSync("app/mobile-dashboard.css","utf8");

test("mobile header, period and Home tabs share a single sticky toolbar outside the animated content",()=>{
 const toolbar=app.slice(app.indexOf('<div className="m238m-topbar">'),app.indexOf('<main className="m238m-content">'));
 assert.match(toolbar,/<header className="m238m-header">/);
 assert.match(toolbar,/<div className="m238m-top-controls">/);
 assert.match(toolbar,/<div className="m238m-period-row">/);
 assert.match(toolbar,/<HomeModeTabs mode=\{homeMode\} setMode=\{setHomeMode\}\/>/);
 assert.match(toolbar,/tab==="sales"&&salesMode==="champion"\?null:/);
 assert.match(app,/<HomeScreen mode=\{homeMode\} setMode=\{setHomeMode\} showTabs=\{false\}/);
 assert.match(app,/<main className="m238m-content">\s*<ThemeStage key=\{tab\}>/);
});

test("single sticky container uses its intrinsic height, opaque surface and no nested sticky offsets",()=>{
 assert.match(css,/\.m238m-app\[data-theme\]\{overflow-x:clip;overflow-y:visible\}/);
 assert.match(css,/\.m238m-topbar\{position:sticky;top:0;z-index:32;background:var\(--m-bg\);isolation:isolate\}/);
 assert.match(css,/\.m238m-app\[data-theme\] \.m238m-topbar \.m238m-header\{position:relative;top:auto;z-index:30\}/);
 assert.match(css,/\.m238m-top-controls \.m238m-period-row,\.m238m-top-controls \.m238m-home-tabs\{position:static;top:auto;z-index:auto;margin:0\}/);
});
