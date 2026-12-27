import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import ts from 'typescript';import {createRequire} from 'node:module';import React from 'react';import {act,create} from 'react-test-renderer';
const require=createRequire(import.meta.url);const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
function load(path,mocks={}){const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(id=>mocks[id]??require(id),mod,mod.exports);return mod.exports}
const model=load('lib/m238-pull-gesture.ts');
test('only a deliberate downward pull qualifies; short horizontal and upward motions are ignored and resistance is bounded',()=>{
 const start=model.beginPull(20,20);assert.equal(model.shouldRefresh(start),false);assert.equal(model.movePull(start,80,28),null);assert.equal(model.movePull(start,20,0),null);
 assert.equal(model.shouldRefresh(model.movePull(start,20,80)),false);assert.equal(model.shouldRefresh(model.movePull(start,23,121)),true);
 assert.ok(model.pullOffset(20)<model.pullOffset(100));assert.ok(model.pullOffset(3000)<=90);assert.equal(model.pullOffset(0),0);
});
test('touch refresh waits for release, ignores short/cancel/scroll gestures, and does not overlap another request',async()=>{
 const {useM238PullRefresh}=load('components/use-m238-pull-refresh.ts',{'@/lib/m238-pull-gesture':model});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const old={window:globalThis.window,document:globalThis.document,HTMLElement:globalThis.HTMLElement,getComputedStyle:globalThis.getComputedStyle};
 class FakeElement extends EventTarget{constructor(){super();this.parentElement=null;this.scrollHeight=this.clientHeight=100;this.scrollWidth=this.clientWidth=100}closest(){return null}}
 const root=new FakeElement(),docClasses=new Set(),win=new EventTarget();win.scrollY=0;globalThis.HTMLElement=FakeElement;globalThis.window=win;globalThis.document={scrollingElement:{scrollTop:0},documentElement:{classList:{add:x=>docClasses.add(x),remove:x=>docClasses.delete(x)}}};globalThis.getComputedStyle=()=>({overflowX:'visible',overflowY:'visible'});
 let view,api,n=0,resolve;function Fixture(){api=useM238PullRefresh(()=>{n++;return new Promise(r=>{resolve=r})});return React.createElement('div',{ref:api.rootRef})}
 const fire=(kind,x=20,y=20,touches=1)=>{const evt=new Event(kind,{cancelable:true});Object.defineProperty(evt,'touches',{value:Array.from({length:touches},()=>({clientX:x,clientY:y}))});root.dispatchEvent(evt);return evt};
 try{await act(async()=>{view=create(React.createElement(Fixture),{createNodeMock:()=>root})});assert.ok(docClasses.has('m238-pull-enabled'));
 await act(async()=>{fire('touchstart');fire('touchmove',20,70);fire('touchend')});assert.equal(n,0);
 await act(async()=>{fire('touchstart');fire('touchmove',150,25);fire('touchend')});assert.equal(n,0);
 await act(async()=>{fire('touchstart');fire('touchmove',20,150);fire('touchcancel');fire('touchend')});assert.equal(n,0);
 win.scrollY=20;await act(async()=>{fire('touchstart');fire('touchmove',20,160);fire('touchend')});assert.equal(n,0);win.scrollY=0;
 await act(async()=>{fire('touchstart');const move=fire('touchmove',20,150);assert.ok(move.defaultPrevented)});assert.equal(n,0);assert.ok(api.distance>100);
 await act(async()=>{fire('touchend')});assert.equal(n,1);assert.equal(api.busy,true);assert.equal(api.distance,0);
 await act(async()=>{fire('touchstart');fire('touchmove',20,180);fire('touchend');void api.trigger()});assert.equal(n,1);
 await act(async()=>resolve());assert.equal(api.busy,false);
 }finally{if(view)await act(async()=>view.unmount());assert.equal(docClasses.size,0);Object.assign(globalThis,old)}
});
test('loader preview remains synthetic and production has no public preview, CSS honors reduced motion',()=>{
 const preview=read('app/loading-preview/page.tsx'),proxy=read('proxy.ts'),source=read('components/mobile-dashboard-app.tsx'),css=read('app/mobile-dashboard.css');
 assert.match(preview,/if\(!isLoginDesignPreview\(\)\)notFound/);assert.match(proxy,/pathname === "\/loading-preview"/);
 assert.match(source,/useM238PullRefresh/);assert.match(source,/<DelayedHandLoader\/>/);assert.match(source,/<PullRefreshIndicator/);
 assert.match(css,/prefers-reduced-motion:reduce\)\{\.m238-hand-wrist/);assert.doesNotMatch(read('app/loading-preview/loading-preview.tsx'),/fetch\(|\/api\//);
 for(const path of ['components/dashboard-access-tracker.tsx','components/dashboard-presence-tracker.tsx'])assert.match(read(path),/path==="\/loading-preview"/);
});

test('reference-inspired hand is a planted palm with four full-length fingers that tap in a fast staggered wave',()=>{
 const css=read('app/mobile-dashboard.css'),hand=read('components/m238-hand-loader.tsx');
 assert.match(css,/\.m238-hand-wrist\{transform:none\}/);assert.match(css,/animation:m238FingerTap \.9s/);
 const keyframes=css.match(/@keyframes m238FingerTap[^\n]+/)[0];assert.match(keyframes,/translateY\(var\(--finger-press\)\)/);assert.doesNotMatch(keyframes,/scale/);
 for(const i of [1,2,3,4])assert.match(hand,new RegExp('m238-hand-finger-'+i));
 for(const delay of [0,90,180,270])assert.match(css,new RegExp('animation-delay:'+delay+'ms'));
 assert.doesNotMatch(css,/m238HandCount|m238HandTilt/);
});
