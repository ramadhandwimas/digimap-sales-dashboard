import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dockCorrection,dockViewportBottom} from "../lib/m238-dock-viewport.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("normal dock stays put and a floating dock is corrected to the bottom",()=>{
 assert.equal(dockCorrection({viewportBottom:852,rectBottom:808,bottomGap:44}),0);
 assert.equal(dockCorrection({viewportBottom:852,rectBottom:480,bottomGap:44}),328);
 assert.equal(dockCorrection({viewportBottom:852,rectBottom:900,bottomGap:44}),-92);
 assert.equal(dockCorrection({viewportBottom:852,rectBottom:807,bottomGap:44}),0);
});
test("correction stays stable on repeat scroll, and resets when native positioning recovers",()=>{
 assert.equal(dockCorrection({viewportBottom:852,rectBottom:808,currentOffset:328,bottomGap:44}),328);
 assert.equal(dockCorrection({viewportBottom:852,rectBottom:1136,currentOffset:328,bottomGap:44}),0);
 assert.equal(dockCorrection({viewportBottom:852,rectBottom:808,currentOffset:0,bottomGap:44}),0);
});
test("iPhone app recovers from stale keyboard viewport after blur at the same width",()=>{
 assert.equal(dockViewportBottom({layoutHeight:852,visualHeight:480,installedPhone:true,editing:false,lastFullHeight:852}),852);
 assert.equal(dockViewportBottom({layoutHeight:480,visualHeight:480,installedPhone:true,editing:false,lastFullHeight:852}),852);
 assert.equal(dockViewportBottom({layoutHeight:852,visualHeight:480,installedPhone:true,editing:true,lastFullHeight:852}),480);
 assert.equal(dockViewportBottom({layoutHeight:850,visualHeight:835,installedPhone:true,editing:false,lastFullHeight:852}),850);
});
test("Safari browser and visual viewport offsets use the visible viewport; pinch zoom is left alone",()=>{
 assert.equal(dockViewportBottom({layoutHeight:852,visualHeight:744,visualTop:15}),759);
 assert.equal(dockViewportBottom({layoutHeight:852}),852);
 assert.equal(dockCorrection({viewportBottom:759,rectBottom:480,bottomGap:8,scale:1.4}),0);
 assert.equal(dockCorrection({viewportBottom:852,rectBottom:480,bottomGap:NaN}),362);
});
test("all theme docks mount the same scoped guard without a global mutation observer",()=>{
 const nav=read("components/mobile-theme-navigation.tsx"),guard=read("components/mobile-navigation-viewport-fix.tsx"),css=read("app/mobile-settings.css");
 assert.match(nav,/useMobileNavigationViewport\(dockRef,theme\+":"\+tab\)/);
 assert.match(nav,/<nav ref=\{dockRef\} aria-label="Navigasi utama"/);
 assert.match(guard,/if\(style.position!=="fixed"/);
 assert.match(guard,/if\(!frame\)frame=requestAnimationFrame\(sync\)/);
 assert.match(guard,/window.addEventListener\("scroll",schedule,\{passive:true\}\)/);
 assert.match(guard,/vv\?\.addEventListener\("resize",schedule,\{passive:true\}\)/);
 assert.match(guard,/window.removeEventListener\("scroll",schedule\)/);
 assert.doesNotMatch(guard,/MutationObserver|setInterval/);
 assert.match(css,/\.m238m-app\[data-theme\] \.m238m-bottom\{translate:0 var\(--m238-dock-correction,0px\)\}/);
});

test("installed app ignores rubber-band visual offset with no keyboard, but honors keyboard height",()=>{
 assert.equal(dockViewportBottom({layoutHeight:852,visualHeight:852,visualTop:150,installedPhone:true,editing:false,lastFullHeight:852}),852);
 assert.equal(dockViewportBottom({layoutHeight:852,visualHeight:852,visualTop:-150,installedPhone:true,editing:false,lastFullHeight:852}),852);
 assert.equal(dockViewportBottom({layoutHeight:852,visualHeight:480,visualTop:20,installedPhone:true,editing:true,lastFullHeight:852}),500);
 const guard=read("components/mobile-navigation-viewport-fix.tsx"),css=read("app/mobile-settings.css");
 assert.match(guard,/m238-mobile-dock-active/);assert.match(guard,/event.preventDefault\(\)/);assert.match(css,/html.m238-mobile-dock-active body\{overscroll-behavior-y:none\}/);
});
