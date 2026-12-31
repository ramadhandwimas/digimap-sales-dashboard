import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {act,create} from 'react-test-renderer';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(file,mocks={}){const code=ts.transpileModule(fs.readFileSync(new URL(`../${file}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;const loaded={exports:{}};new Function('require','module','exports',code)(id=>mocks[id]?{__esModule:true,...mocks[id]}:require(id),loaded,loaded.exports);return loaded.exports.default}
const stub=()=>null;
const Uploader=load('components/accessory-pricelist-upload.tsx',{'@/components/data-copas-repair':{default:props=>React.createElement('copas-check',props)},'@/components/accessory-master-repair':{default:props=>React.createElement('master-check',props)}});
const More=load('components/mobile-dashboard-more.tsx',{'@/components/spv-menu-link':{default:stub},'next/dynamic':{default:()=>props=>React.createElement('tool-page',props)},'@/components/stock-request-md':{default:stub},'@/components/mobile-version-switch':{default:load('components/mobile-version-switch.tsx')},'@/lib/m238-theme-presets':{default:load('lib/m238-theme-presets.ts')},'@/components/mobile-theme-picker':{default:load('components/mobile-theme-picker.tsx',{'@/lib/m238-theme-presets':{default:load('lib/m238-theme-presets.ts')}})}});
const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node?.children?text(node.children):'';
const button=(view,label)=>view.root.findAllByType('button').find(node=>text(node).includes(label));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const values=new Map();
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
const browserEvents=new EventTarget();
globalThis.window={scrollTo:()=>{},addEventListener:(...args)=>browserEvents.addEventListener(...args),removeEventListener:(...args)=>browserEvents.removeEventListener(...args),dispatchEvent:event=>browserEvents.dispatchEvent(event)};
const preview={total:1,newCount:1,deviceCount:1,accessoryCount:0,vasCount:0,existing:0,duplicates:0,ignored:0,reviewCount:0,preview:[['APPLE','APP18','iPhone 18','IPHONE','IPHONE 18','DEVICES','APPLE']],review:[],planId:'plan-1'};
const response=(body,ok=true)=>({ok,json:async()=>body});

test('Kasir opens independent tool pages, locks back while working, and Settings has a single theme selector',async()=>{
 const changes=[],busy=[];let view;
 await act(async()=>{view=create(React.createElement(More,{theme:'classic',motion:'smooth',motionStyle:'clean',font:'system',onTheme:v=>changes.push(v),onMotion:()=>{},onMotionStyle:()=>{},onFont:()=>{},onAction:()=>{},onBusyChange:v=>busy.push(v)}))});
 assert.ok(button(view,'Versi Lama'));
 await act(async()=>button(view,'Settings').props.onClick());
 assert.equal(view.root.findAllByType('h1')[0].children.join(''),'Settings');
 assert.equal(view.root.findAllByType('tool-page').length,1); // lazy SPV-only roster entry
 assert.equal(button(view,'Master Device'),undefined);
 assert.equal(button(view,'Tom & Jerry'),undefined);
 await act(async()=>view.root.findByProps({'aria-label':'Kembali ke More'}).props.onClick());
 await act(async()=>button(view,'Kasir').props.onClick());
 await act(async()=>button(view,'Master Device').props.onClick());
 assert.equal(view.root.findByType('tool-page').props.kind,'device');
 assert.ok(!view.root.findByProps({className:'m238-settings m238-settings-tool'}).props.className.includes('m238m-more'));
 await act(async()=>view.root.findByType('tool-page').props.onBusyChange(true));
 assert.equal(view.root.findByProps({'aria-label':'Kembali ke Kasir'}).props.disabled,true);
 await act(async()=>view.root.findByType('tool-page').props.onBusyChange(false));
 await act(async()=>view.root.findByProps({'aria-label':'Kembali ke Kasir'}).props.onClick());
 await act(async()=>view.root.findByProps({'aria-label':'Kembali ke More'}).props.onClick());
 await act(async()=>button(view,'Settings').props.onClick());
 await act(async()=>button(view,'Tema').props.onClick());
 assert.equal(view.root.findAllByType('h1')[0].children.join(''),'Tema');
 await act(async()=>button(view,'Midnight Pro').props.onClick());
 assert.deepEqual(changes,['midnight']);assert.deepEqual(busy,[true,false]);
 assert.equal(view.root.findAllByType('summary').length,0);
 assert.equal(view.root.findAllByType('button').filter(n=>n.props['aria-pressed']!==undefined).length,11);
 await act(async()=>view.unmount());
});

test('More groups tools and preserves the originating category through nested checks',async()=>{
 let view;await act(async()=>{view=create(React.createElement(More,{theme:'classic',motion:'smooth',motionStyle:'clean',font:'system',onTheme:()=>{},onMotion:()=>{},onMotionStyle:()=>{},onFont:()=>{},onAction:()=>{}}))});
 try{
  assert.equal(button(view,'Cek Masalah Data'),undefined);
  assert.equal(button(view,'Riwayat Aktivitas'),undefined);
  assert.ok(button(view,'Kasir'));assert.equal(button(view,'Data Penjualan'),undefined);assert.ok(button(view,'Stok Toko'));assert.ok(button(view,'Team & Aktivitas'));
  await act(async()=>button(view,'Settings').props.onClick());
  await act(async()=>button(view,'Cek Masalah Data').props.onClick());
  assert.equal(text(view.root.findByType('h1')),'Cek Masalah Data');
  assert.equal(view.root.findAllByType('tool-page').length,1);
  assert.equal(view.root.findByProps({'aria-label':'Kembali ke Settings'}).props.disabled,false);
  await act(async()=>view.root.findByType('tool-page').props.onOpen('spw-upload'));
  assert.equal(text(view.root.findByType('h1')),'Upload SPW');
  await act(async()=>view.root.findByProps({'aria-label':'Kembali ke Cek Masalah Data'}).props.onClick());
  await act(async()=>view.root.findByProps({'aria-label':'Kembali ke Settings'}).props.onClick());
  await act(async()=>button(view,'Riwayat Aktivitas').props.onClick());
  assert.equal(text(view.root.findByType('h1')),'Riwayat Aktivitas');
  assert.equal(view.root.findAllByType('tool-page').length,1);
 }finally{await act(async()=>view.unmount())}
});

test('upload keeps file and preview on failure, requires a fresh check, and records successful import',async()=>{
 values.clear();const originalFetch=globalThis.fetch,busy=[],calls=[];let view;
 globalThis.fetch=async(url,options)=>{calls.push({url,mode:options.body.get('mode'),file:options.body.get('file').name});return response(preview)};
 try{
  await act(async()=>{view=create(React.createElement(Uploader,{kind:'device',onBusyChange:v=>busy.push(v)}))});
  const file=new File(['fake Excel'],'device.xlsx');
  await act(async()=>view.root.findByType('input').props.onChange({target:{files:[file]}}));
  await act(async()=>{button(view,'Cek Data Master').props.onClick();await tick()});
  assert.ok(button(view,'Tambahkan 1 Produk'));assert.ok(view.root.findAllByType('details').some(node=>node.props.open===true));
  globalThis.fetch=async()=>{throw new Error('Koneksi terputus')};
  await act(async()=>{button(view,'Tambahkan 1 Produk').props.onClick();await tick()});
  assert.ok(text(view.toJSON()).includes('APP18'));assert.ok(text(view.toJSON()).includes('device.xlsx'));
  assert.equal(button(view,'Tambahkan 1 Produk').props.disabled,true);
  globalThis.fetch=async(_url,options)=>response(options.body.get('mode')==='preview'?preview:{...preview,imported:1,message:'1 produk berhasil ditambahkan'});
  await act(async()=>{button(view,'Cek Data Master').props.onClick();await tick()});
  assert.equal(button(view,'Tambahkan 1 Produk').props.disabled,false);
  await act(async()=>{button(view,'Tambahkan 1 Produk').props.onClick();await tick()});
  assert.equal(button(view,'Tambahkan 1 Produk'),undefined);
  assert.equal(JSON.parse(values.get('m238-pricelist-import-device')).fileName,'device.xlsx');
  assert.ok(text(view.toJSON()).includes('Terakhir berhasil di perangkat ini'));
  assert.ok(busy.every((value,index)=>value===(index%2===0)));
  assert.equal(calls[0].url,'/api/upload-device-pricelist');
 }finally{globalThis.fetch=originalFetch;if(view)await act(async()=>view.unmount())}
});

test('device pricelist includes Master Device repair before Data Copas repair',async()=>{
 let view;await act(async()=>{view=create(React.createElement(Uploader,{kind:'device'}))});
 try{
  assert.equal(view.root.findByType('master-check').props.scope,'device');
  assert.match(text(view.toJSON()),/Hanya data Master.*Tidak mengubah harga jual/);
  assert.equal(view.root.findByType('copas-check').props.scope,'device');
 }finally{await act(async()=>view.unmount())}
});

test('double tapping check sends one request and busy controls unlock when it finishes',async()=>{
 const originalFetch=globalThis.fetch;let resolve,requests=0,view;
 globalThis.fetch=()=>{requests++;return new Promise(done=>{resolve=done})};
 try{
  await act(async()=>{view=create(React.createElement(Uploader))});
  await act(async()=>view.root.findByType('input').props.onChange({target:{files:[new File(['x'],'accessory.xlsx')]}}));
  const click=button(view,'Cek Data Master').props.onClick;
  await act(async()=>{click();click()});
  assert.equal(requests,1);assert.equal(view.root.findByType('input').props.disabled,true);
  assert.ok(view.root.findByProps({role:'status'}));
  await act(async()=>{resolve(response(preview));await tick()});
  assert.equal(view.root.findByType('input').props.disabled,false);
 }finally{globalThis.fetch=originalFetch;if(view)await act(async()=>view.unmount())}
});

test('pricelist menus pass separate Device and Accessories/VAS scopes to the checker',async()=>{
 for(const [kind,scope] of [['device','device'],['accessory','accessory-vas']]){
  let view;await act(async()=>{view=create(React.createElement(Uploader,{kind}))});
  assert.equal(view.root.findByType('copas-check').props.scope,scope);
  await act(async()=>view.unmount());
 }
});

test('Data Penjualan exposes invoice exchange/cancel checking and blocks back navigation while it is running',async()=>{
 let view;await act(async()=>{view=create(React.createElement(More,{theme:'classic',motion:'smooth',motionStyle:'clean',font:'system',onTheme:()=>{},onMotion:()=>{},onMotionStyle:()=>{},onFont:()=>{},onAction:()=>{}}))});
 try{
  await act(async()=>button(view,'Kasir').props.onClick());
  await act(async()=>button(view,'Data Penjualan').props.onClick());
  await act(async()=>button(view,'Exchange / Cancel').props.onClick());
  assert.equal(view.root.findAllByType('h1')[0].children.join(''),'Exchange / Cancel');
  await act(async()=>view.root.findByType('tool-page').props.onBusyChange(true));
  assert.equal(view.root.findByProps({'aria-label':'Kembali ke Data Penjualan'}).props.disabled,true);
  await act(async()=>view.root.findByType('tool-page').props.onBusyChange(false));
  assert.equal(view.root.findByProps({'aria-label':'Kembali ke Data Penjualan'}).props.disabled,false);
 }finally{await act(async()=>view.unmount())}
});


test('category tools return to their category, retain busy locks and preserve external actions',async()=>{
 let view;const busy=[],actions=[];
 await act(async()=>{view=create(React.createElement(More,{theme:'classic',motion:'smooth',motionStyle:'clean',font:'system',onTheme:()=>{},onMotion:()=>{},onMotionStyle:()=>{},onFont:()=>{},onAction:v=>actions.push(v),onBusyChange:v=>busy.push(v)}))});
 try{
  for(const [category,tools] of [
   ['Data Penjualan',[['Upload SPW','spw-upload'],['Exchange / Cancel',null],['Cut Off Data','cutoff'],['Clear SPW','spw-clear']]],
   ['Stok Toko',[['Upload SOH','soh-upload'],['Clear SOH','soh-clear']]],
   ['Settings',[]],
  ]){
   if(category==='Data Penjualan')await act(async()=>button(view,'Kasir').props.onClick());
   await act(async()=>button(view,category).props.onClick());
   if(category==='Settings')assert.deepEqual(view.root.findAllByType('h2').map(text),['Pemeriksaan & Riwayat','Preferensi']);
   for(const [label,tool] of tools){
    await act(async()=>button(view,label).props.onClick());
    assert.equal(text(view.root.findByType('h1')),label);const page=view.root.findByType('tool-page');
    if(tool)assert.equal(page.props.tool,tool);
    await act(async()=>page.props.onBusyChange(true));const back=view.root.findByProps({'aria-label':`Kembali ke ${category}`});assert.equal(back.props.disabled,true);
    await act(async()=>back.props.onClick());assert.equal(text(view.root.findByType('h1')),label);
    await act(async()=>page.props.onBusyChange(false));await act(async()=>view.root.findByProps({'aria-label':`Kembali ke ${category}`}).props.onClick());
   }
   if(category==='Data Penjualan')await act(async()=>view.root.findByProps({'aria-label':'Kembali ke Kasir'}).props.onClick());
   await act(async()=>view.root.findByProps({'aria-label':'Kembali ke More'}).props.onClick());
  }
  for(const [category,labels] of [['Data Penjualan',['BNPL']],['Stok Toko',['SOH']],['Team & Aktivitas',['Feedback','CX & New Member','Incentive']]]){
   if(category==='Data Penjualan')await act(async()=>button(view,'Kasir').props.onClick());
   await act(async()=>button(view,category).props.onClick());
   for(const label of labels)await act(async()=>button(view,label).props.onClick());
   assert.equal(text(view.root.findByType('h1')),category);
   if(category==='Data Penjualan')await act(async()=>view.root.findByProps({'aria-label':'Kembali ke Kasir'}).props.onClick());
   await act(async()=>view.root.findByProps({'aria-label':'Kembali ke More'}).props.onClick());
  }
  assert.deepEqual(actions,['bnpl','soh','add-feedback','add-cx','incentive']);assert.equal(busy.filter(Boolean).length,6);
 }finally{await act(async()=>view.unmount())}
});

test('compact version controls sit beside More heading and are absent from Settings and tool pages',async()=>{
 let view;await act(async()=>{view=create(React.createElement(More,{theme:'classic',motion:'smooth',motionStyle:'clean',font:'system',onTheme:()=>{},onMotion:()=>{},onMotionStyle:()=>{},onFont:()=>{},onAction:()=>{}}))});
 try{
  const heading=view.root.findByProps({className:'m238-more-heading'});assert.equal(heading.findAllByType('button').length,2);assert.equal(button(view,'Mobile').props['aria-pressed'],true);
  await act(async()=>button(view,'Settings').props.onClick());assert.equal(button(view,'Versi Lama'),undefined);assert.equal(button(view,'Mobile'),undefined);
  await act(async()=>view.root.findByProps({'aria-label':'Kembali ke More'}).props.onClick());await act(async()=>button(view,'Kasir').props.onClick());await act(async()=>button(view,'Master Device').props.onClick());assert.equal(view.root.findAllByProps({className:'m238-settings-version'}).length,0);
 }finally{await act(async()=>view.unmount())}
});

test('Kasir/Settings/Stok have one menu location for operational tools; routes and back still work',async()=>{
 let view;await act(async()=>{view=create(React.createElement(More,{theme:'classic',motion:'smooth',motionStyle:'clean',font:'system',onTheme:()=>{},onMotion:()=>{},onMotionStyle:()=>{},onFont:()=>{},onAction:()=>{}}))});
 try{
  await act(async()=>button(view,'Settings').props.onClick());
  for(const label of ['Master Device','Master Aksesoris','Master VAS','Tom & Jerry','Perbaiki Data Copas','Clear SPW','Clear SOH','Upload SOH'])assert.equal(button(view,label),undefined,label);
  for(const label of ['Limit Vercel','Limit Netlify','Cek Masalah Data','Riwayat Aktivitas','Tampilan'])assert.ok(button(view,label),label);
  await act(async()=>view.root.findByProps({'aria-label':'Kembali ke More'}).props.onClick());
  await act(async()=>button(view,'Kasir').props.onClick());
  const labels=view.root.findAllByType('button').map(text);
  assert.ok(view.root.findAllByType('h2').map(text).includes('Data Master — bukan harga jual'));
  for(const label of ['Perbarui Master Device','Perbarui Master Aksesoris','Perbarui Master VAS','Perbaiki Data Copas','Tom & Jerry','Price Ticket','Mading'])assert.equal(labels.filter(t=>t.startsWith(label)).length,1,label);
  assert.equal(labels.filter(t=>t.startsWith('Upload SPW')).length,0);
  await act(async()=>button(view,'Data Penjualan').props.onClick());
  for(const label of ['Upload SPW','Cut Off Data','Exchange / Cancel','Compile Data M996','BNPL','Clear SPW'])assert.ok(button(view,label),label);
  assert.equal(button(view,'No Exchange Invoice'),undefined);
  assert.equal(button(view,'Cek Invoice Exchange/Cancel'),undefined);
  assert.equal(view.root.findAllByType('button').filter(b=>text(b).startsWith('Exchange / Cancel')).length,1);
  assert.equal(button(view,'Clear SOH'),undefined);
  assert.equal(button(view,'Perbaiki Data Copas'),undefined);
  await act(async()=>view.root.findByProps({'aria-label':'Kembali ke Kasir'}).props.onClick());
  const section=view.root.findAllByType('section').find(s=>text(s).includes('Data Master — bukan harga jual'));
  assert.ok(section.findAllByType('button').some(b=>text(b).startsWith('Perbaiki Data Copas')));
  await act(async()=>button(view,'Perbaiki Data Copas').props.onClick());
  assert.equal(text(view.root.findByType('h1')),'Perbaiki Data Copas');
  await act(async()=>view.root.findByProps({'aria-label':'Kembali ke Kasir'}).props.onClick());
 }finally{await act(async()=>view.unmount())}
});
test('desktop Settings no longer contains upload or label shortcuts; each relocated menu is mapped to a real tool',()=>{
 const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const settings=read('components/m238-settings-enhancer.tsx');
 assert.match(settings,/const tabs:Tab\[\]=\["general","appearance","operations","system"\]/);
 assert.doesNotMatch(settings,/AccessoryPricelistUpload|DataCopasRepair|VasPricelistUpload/);
 const dashboard=read('components/dashboard-v3.tsx');
 const nav=dashboard.slice(dashboard.indexOf('navGroups = ['),dashboard.indexOf('sidebarGroupIconColor =')).replace('items: [], // Kasir uses its compact, nested menu below.',read('components/cashier-sidebar-menu.tsx'));
 for(const label of ['Upload SPW','Perbarui Master Device','Perbarui Master Aksesoris','Perbarui Master VAS','Perbaiki Data Copas','Tom & Jerry','SOH','BNPL & Trade-In','Upload Data','Clear SPW (Admin)','Clear SOH (Admin)','Upload SOH','Stock Request MD','Mading'])assert.equal(nav.split('label: "'+label+'"').length-1,1,label);
 assert.doesNotMatch(nav,/label: "Data Upload"|label: "Promo Board"|label: "No Exchange Invoice"|label: "Cek Invoice Exchange\/Cancel"/);
 assert.equal(nav.split('label: "Exchange / Cancel"').length-1,1);
 assert.ok(nav.indexOf('label: "Kasir"') < nav.indexOf('label: "Mading"') && nav.indexOf('label: "Mading"') < nav.indexOf('label: "Stok Toko"'));
 assert.ok(nav.indexOf('label: "Perbarui Master VAS"') < nav.indexOf('label: "Perbaiki Data Copas"'));
 assert.doesNotMatch(dashboard.slice(dashboard.indexOf('function SettingsPage')),/href="\/tom-jerry"/);
 const route=read('components/inline-dashboard-views.tsx'),tool=read('components/desktop-cashier-tool.tsx');
 for(const [label,key] of [['Perbaiki Data Copas','cashier-copas-repair'],['Exchange / Cancel','cashier-exchange'],['Upload SOH','cashier-soh-upload'],['Clear SOH (Admin)','cashier-soh-clear'],['Stock Request MD','cashier-stock-request'],['Clear SPW (Admin)','cashier-spw-clear']]){
  assert.ok(route.includes('"'+label+'":"'+key+'"'));assert.ok(tool.includes('"'+key+'"'));
 }
});

test('Mading opens from Kasir with selected Apple Week and returns to Kasir',async()=>{
 const range={from:'2026-12-20',to:'2026-12-26'};
 let view;const actions=[];
 await act(async()=>{view=create(React.createElement(More,{theme:'classic',motion:'smooth',motionStyle:'clean',font:'system',onTheme:()=>{},onMotion:()=>{},onMotionStyle:()=>{},onFont:()=>{},onAction:a=>actions.push(a),period:'2026-12',periodMode:'week',selectedWeek:'Week 13 Q1',activeRange:range}))});
 try{
  await act(async()=>button(view,'Kasir').props.onClick());
  await act(async()=>button(view,'Mading').props.onClick());
  assert.equal(text(view.root.findByType('h1')),'Mading');
  const tool=view.root.findByType('tool-page');
  assert.equal(tool.props.kind,'mading');assert.equal(tool.props.period,'2026-12');assert.equal(tool.props.periodMode,'week');assert.equal(tool.props.selectedWeek,'Week 13 Q1');assert.deepEqual(tool.props.activeRange,range);
  assert.deepEqual(actions,[]);
  await act(async()=>view.root.findByProps({'aria-label':'Kembali ke Kasir'}).props.onClick());
  assert.ok(button(view,'Mading'));
 }finally{await act(async()=>view.unmount())}
});

test("Kasir removes duplicate Daily Sales, opens Antrean tab, and preserves return menu from both tools",async()=>{
 let view;const paths=[],saved=window.location;window.location={assign:path=>paths.push(path)};
 try{
  await act(async()=>{view=create(React.createElement(More,{initialScreen:"kasir",theme:"classic",motion:"smooth",motionStyle:"clean",font:"system",onTheme:()=>{},onMotion:()=>{},onMotionStyle:()=>{},onFont:()=>{},onAction:()=>{}}))});
  assert.equal(text(view.root.findByType("h1")),"Kasir");assert.equal(button(view,"Daily Sales"),undefined);
  await act(async()=>button(view,"Antrean Transaksi").props.onClick());
  await act(async()=>button(view,"Price Ticket").props.onClick());
  await act(async()=>button(view,"Upload Data").props.onClick());
  assert.deepEqual(paths,["/transaction-queue?from=kasir&view=queue","/price-ticket?from=kasir","/price-upload?from=kasir"]);
  await act(async()=>view.root.findByProps({"aria-label":"Kembali ke More"}).props.onClick());assert.ok(button(view,"Kasir"));assert.equal(button(view,"Price Ticket"),undefined);
 }finally{window.location=saved;if(view)await act(async()=>view.unmount())}
});
