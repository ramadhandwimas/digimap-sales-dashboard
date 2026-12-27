import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {act,create} from 'react-test-renderer';
import ts from 'typescript';

const require=createRequire(import.meta.url);
function load(filename,mocks={}){
 const mod={exports:{}},src=fs.readFileSync(new URL('../'+filename,import.meta.url),'utf8');
 new Function('require','module','exports',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(id=>id==='@/lib/promo-board-demo'?{}:id in mocks?mocks[id]:require(id),mod,mod.exports);return mod.exports;
}
const insights=load('lib/promo-board-insights.ts');
const catalog=load('lib/promo-board-catalog.ts');
const product=(sapArticle,color,normalPrice,promotionPrice,extra={})=>({sapArticle,sapDescription:'iPhone 18 Pro 256GB '+color,category:'iPhone',section:'iPhone',normalPrice,promotionPrice,savingAmount:normalPrice-promotionPrice,discountPercentage:100*(normalPrice-promotionPrice)/normalPrice,remarks:'Further Notice',promoStartDate:null,promoEndDate:null,promoPeriodType:'FURTHER_NOTICE',promoStatus:'FURTHER_NOTICE',...extra});
const red=product('SKU-RED','Burgundy',200,150);
const black=product('SKU-BLK','Black',200,130);
const bogusGroup=product('SKU-BAD','Silver',900,800);
const ctx=(p,c)=>({...catalog.buildPromoCatalog([p],[])[0],group:catalog.buildPromoCatalog([c],[])[0].group});
const txt=n=>typeof n==='string'?n:Array.isArray(n)?n.map(txt).join(''):n?.children?txt(n.children):'';

test('Device selected SKU drives its price, detail and insurance quote even if the group price disagrees',async()=>{
 const prev=globalThis.IS_REACT_ACT_ENVIRONMENT;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const originalWindow=globalThis.window;globalThis.window={setTimeout,clearTimeout};
 let root;
 const Board=load('components/promo-board-v9.tsx',{
  'next/dynamic':()=>()=>null,'@/lib/promo-board-client':{peekPromo:()=>({active:{products:[red,black]},rows:[]}),promoJson:async()=>({active:{products:[red,black]},rows:[]})},
  '@/lib/promo-board-accessory-client':{},'@/lib/promo-board-insights':insights,
  '@/lib/promo-board-catalog':{...catalog,buildPromoCatalog:()=>[ctx(red,bogusGroup),ctx(black,bogusGroup)]},
  '@/components/qoala-bundle-quote':({price})=>React.createElement('strong',{'data-quote-price':price},price),
 }).default;
 try{
  await act(async()=>{root=create(React.createElement(Board))});
  assert.equal(root.root.findAllByProps({'data-quote-price':130}).length,1);
  const button=(which)=>root.root.findAllByType('button').find(b=>txt(b).startsWith(which));
  assert.match(txt(button('Burgundy')),/Burgundy.*SOH/);
  assert.doesNotMatch(txt(button('Burgundy')),/Rp|150/);
  assert.doesNotMatch(txt(button('Black')),/Rp|130/);
  await act(async()=>button('Burgundy').props.onClick());
  assert.equal(root.root.findAllByProps({'data-quote-price':150}).length,1);
  await act(async()=>button('Lihat Detail').props.onClick());
  const dialog=root.root.findByProps({role:'dialog'});
  assert.equal(dialog.findAllByProps({'data-quote-price':150}).length,1);
  assert.match(txt(dialog),/SKU-RED/);
 }finally{if(root)await act(async()=>root.unmount());globalThis.window=originalWindow;globalThis.IS_REACT_ACT_ENVIRONMENT=prev}
});

test('Promo cards show the exact eligible colors and SKU without swallowing same-price groups',async()=>{
 const prev=globalThis.IS_REACT_ACT_ENVIRONMENT;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const View=load('components/promo-board-promo-list.tsx').default;
 let root;
 try{
  const samePriceDifferentPolicy=product('SKU-SLV','Silver',250,150);
  const expired=product('SKU-OLD','Glacier',200,95,{promoStatus:'EXPIRED',promoPeriodType:'DATE_RANGE',promoEndDate:'2020-12-01'});
  await act(async()=>{root=create(React.createElement(View,{catalog:catalog.buildPromoCatalog([black,red,samePriceDifferentPolicy,expired],[])}))});
  const cards=root.root.findAllByType('article').map(txt);
  assert.equal(cards.length,3);
  assert.ok(cards.some(t=>t.includes('Black · SKU-BLK')&&!t.includes('SKU-RED')));
  assert.ok(cards.some(t=>t.includes('Burgundy · SKU-RED')));
  assert.ok(cards.some(t=>t.includes('Silver · SKU-SLV')));
  assert.ok(!cards.join().includes('SKU-OLD'));
 }finally{if(root)await act(async()=>root.unmount());globalThis.IS_REACT_ACT_ENVIRONMENT=prev}
});

for(const [title,stock,expected] of [
 ['all colors', [43,24,56,22], '145'],
 ['one unknown color', [43,24,56,null], '123+'],
 ['no known colors', [null,null,null,null], '-'],
 ['known zero stock', [0,0,0,0], '0'],
])test(`Device total covers ${title} for selected capacity and does not change on color selection`,async()=>{
 const prev=globalThis.IS_REACT_ACT_ENVIRONMENT;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const originalWindow=globalThis.window;globalThis.window={setTimeout,clearTimeout};
 const colors=['Black','Burgundy','Glacier','Silver'];
 const items=colors.map((color,i)=>product('TEST-256-'+i,color,250+i,170+i,{sapDescription:'iPhone 18 Pro Max 256GB '+color}));
 const larger=product('TEST-512','Black',300,210,{sapDescription:'iPhone 18 Pro Max 512GB Black'});
 const rows=[...items.flatMap((p,i)=>stock[i]===null?[]:[{article:p.sapArticle,description:p.sapDescription,qty:stock[i],soldQty:0,category:'iPhone'}]),{article:larger.sapArticle,description:larger.sapDescription,qty:7,soldQty:0,category:'iPhone'}];
 const snapshot={active:{products:[...items,larger]},rows};
 const grouped=catalog.buildPromoCatalog(snapshot.active.products,rows);
 assert.ok(grouped.filter(i=>i.capacity==='256GB').length>1,'different prices create separate price groups');
 const Board=load('components/promo-board-v9.tsx',{
  'next/dynamic':()=>()=>null,'@/lib/promo-board-client':{peekPromo:()=>snapshot,promoJson:async()=>snapshot},
  '@/lib/promo-board-accessory-client':{},'@/lib/promo-board-insights':insights,'@/lib/promo-board-catalog':catalog,
  '@/components/qoala-bundle-quote':({price})=>React.createElement('strong',{'data-quote-price':price},price),
 }).default;
 let root;
 try{
  await act(async()=>{root=create(React.createElement(Board))});
  const byClass=prefix=>root.root.findAllByType('div').find(n=>String(n.props.className).startsWith(prefix+' '));
  const getTotal=()=>txt(byClass('pb-stock-total').findByType('strong'));
  const button=which=>root.root.findAllByType('button').find(b=>txt(b).startsWith(which));
  assert.equal(getTotal(),expected);
  assert.match(txt(byClass('pb-selected')),stock[0]===null?/Stok belum terbaca/:new RegExp('Stok '+stock[0]+'$'));
  await act(async()=>button('Burgundy').props.onClick());
  assert.equal(getTotal(),expected);
  assert.match(txt(byClass('pb-selected')),stock[1]===null?/Stok belum terbaca/:new RegExp('Stok '+stock[1]+'$'));
  await act(async()=>button('Lihat Detail').props.onClick());
  assert.ok(txt(root.root.findByProps({role:'dialog'})).includes('Total '+expected+' •'));
  await act(async()=>root.root.findByProps({'aria-label':'Tutup detail produk'}).props.onClick());
  await act(async()=>button('512GB').props.onClick());
  assert.equal(getTotal(),'7');
 }finally{if(root)await act(async()=>root.unmount());globalThis.window=originalWindow;globalThis.IS_REACT_ACT_ENVIRONMENT=prev}
});

test('AirPods 5 casing text follows SKU, while stock total and selected price stay independent',async()=>{
 const originalWindow=globalThis.window,prev=globalThis.IS_REACT_ACT_ENVIRONMENT;
 globalThis.window={setTimeout,clearTimeout};globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const rows=[
   {sku:'APPMKFT4ID/A',price:3059000,soh:44},
   {sku:'APPMKFU4ID/A',price:2499000,soh:40},
   {sku:'APPUNKNOWNID/A',price:2200000,soh:0}
 ];
 const products=rows.map(({sku,price})=>product(sku,'',price,price,{sapDescription:'AirPods 5',category:'AirPods',section:'AirPods'}));
 const stock=rows.map(({sku,soh})=>({code:sku,description:'AirPods 5',soh}));
 // Feed generated catalog groups but keep stock matching independent of fixture-source row format.
 const items=catalog.buildPromoCatalog(products,[]).map(item=>({...item,stockVariants:item.stockVariants.map(variant=>({...variant,soh:rows.find(row=>row.sku===variant.product.sapArticle).soh}))}));
 const Board=load('components/promo-board-v9.tsx',{
  'next/dynamic':()=>()=>null,'@/lib/promo-board-client':{peekPromo:()=>({active:{products},rows:stock}),promoJson:async()=>({active:{products},rows:stock})},
  '@/lib/promo-board-accessory-client':{},'@/lib/promo-board-insights':insights,
  '@/lib/promo-board-catalog':{...catalog,buildPromoCatalog:()=>items},
  '@/components/qoala-bundle-quote':({price})=>React.createElement('strong',{'data-quote-price':price},price),
 }).default;
 let root;
 try{
  await act(async()=>{root=create(React.createElement(Board))});
  const button=(label)=>root.root.findAllByType('button').find(b=>txt(b).startsWith(label));
  await act(async()=>button('AirPods').props.onClick());
  assert.match(txt(root.toJSON()),/Varian Casing/);
  assert.match(txt(button('WC')),/SOH 44/);
  assert.match(txt(button('Biasa')),/SOH 40/);
  assert.match(txt(button('Cek varian')),/APPUNKNOWNID\/A/);
  const total=()=>root.root.findAllByType('div').find(n=>n.props.className?.includes('pb-stock-total'));
  assert.match(txt(total()),/84/);
  await act(async()=>button('Biasa').props.onClick());
  assert.equal(root.root.findAllByProps({'data-quote-price':2499000}).length,1);
  assert.match(txt(total()),/84/);
  await act(async()=>button('WC').props.onClick());
  assert.equal(root.root.findAllByProps({'data-quote-price':3059000}).length,1);
  await act(async()=>button('Lihat Detail').props.onClick());
  assert.match(txt(root.root.findByProps({role:'dialog'})),/Wireless Charging Case.*APPMKFT4ID\/A/);
 }finally{if(root)await act(async()=>root.unmount());globalThis.window=originalWindow;globalThis.IS_REACT_ACT_ENVIRONMENT=prev}
});

test('Mac and Apple Watch default to newest generations; Watch case size, colour and strap retain exact stock/price',async()=>{
 const prev=globalThis.IS_REACT_ACT_ENVIRONMENT,originalWindow=globalThis.window;
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.window={setTimeout,clearTimeout};
 const fixture=[
  ['MAC-OLD','IMAC M3 256GB GREEN','Mac','iMac M3',900,1],
  ['MAC-NEW','MAC MINI/M6/12CCPU/12CGPU/16GB/256GB','Mac','MAC MINI M5/M6 2026',1200,4],
  ['MAC-M5','MBA 13 M5 256GB SILVER','Mac','MBA M5 2026',1000,2],
  ['W-42-S','APPLE WATCH 12 42 SG AL NB SB SM GPS-IND','Apple Watch','Apple Watch 12th',700,3],
  ['W-42-L','APPLE WATCH 12 42 SG AL NB SB ML GPS-IND','Apple Watch','Apple Watch 12th',710,2],
  ['W-42-B','APPLE WATCH 12 42 BK AL BK SB SM GPS-IND','Apple Watch','Apple Watch 12th',720,0],
  ['W-46-S','APPLE WATCH 12 46 SG AL NB SB SM GPS-IND','Apple Watch','Apple Watch 12th',800,7],
  ['W-46-L','APPLE WATCH 12 46 SG AL NB SB ML GPS-IND','Apple Watch','Apple Watch 12th',810,null],
  ['W-46-DB','APPLE WATCH 12 46 DB AL OL SB SM GPS-IND','Apple Watch','Apple Watch 12th',820,4],
  ['W9','APPLE WATCH S9 45 PI AL LP SB SM GPS-IND','Apple Watch','Watch S9',400,1],
  ['SE2','APPLE WATCH SE 40 ST AL ST SB SM GPS-IND','Apple Watch','Apple Watch SE Gen 2 New Article',300,1],
  ['SE3','APPLE WATCH SE 3 44 S AL S SB SM GPS 2027','Apple Watch','Watch SE 3',350,1],
  ['ULTRA4','APPLE WATCH ULTRA4 49 BK TI BK TML S-IND','Apple Watch','AW ULTRA 4 2026',1500,1],
 ];
 const products=fixture.map(([sapArticle,sapDescription,category,section,price])=>product(sapArticle,'',price,price,{sapDescription,category,section}));
 const rows=fixture.flatMap(([article,description,category,,,qty])=>qty===null?[]:[{article,description,category,qty,soldQty:0}]);
 const snapshot={active:{products},rows};
 const Board=load('components/promo-board-v9.tsx',{
  'next/dynamic':()=>()=>null,'@/lib/promo-board-client':{peekPromo:()=>snapshot,promoJson:async()=>snapshot},
  '@/lib/promo-board-accessory-client':{},'@/lib/promo-board-insights':insights,'@/lib/promo-board-catalog':catalog,
  '@/components/qoala-bundle-quote':({price})=>React.createElement('strong',{'data-quote-price':price},price),
 }).default;
 let root;
 try {
  await act(async()=>{root=create(React.createElement(Board))});
  const button=(label)=>root.root.findAllByType('button').find(b=>txt(b).startsWith(label));
  const select=()=>root.root.findByProps({id:'pb-model'});
  const modelOrder=()=>select().findAllByType('option').map(n=>n.props.value).filter(Boolean);
  const stockTotal=()=>txt(root.root.findAllByType('div').find(n=>n.props.className?.startsWith('pb-stock-total ')));
  await act(async()=>button('MacBook').props.onClick());
  assert.deepEqual(modelOrder(),['Mac mini M6','MacBook Air 13 M5','iMac M3']);
  assert.equal(select().props.value,'Mac mini M6');
  await act(async()=>button('Apple Watch').props.onClick());
  assert.deepEqual(modelOrder(),['Apple Watch Series 12','Apple Watch Ultra 4','Apple Watch SE 3','Apple Watch Series 9','Apple Watch SE 2']);
  assert.equal(select().props.value,'Apple Watch Series 12');
  assert.match(txt(button('42mm')),/SOH 5/);
  assert.match(txt(button('46mm')),/SOH 11\+/);
  assert.equal(root.root.findAllByType('button').filter(b=>txt(b).startsWith('Space Gray')).length,1);
  assert.match(txt(button('Space Gray')),/SOH 5/);
  assert.match(txt(button('Black')),/SOH 0/);
  await act(async()=>button('Space Gray').props.onClick());
  const smallBand=root.root.findAllByType('button').find(b=>txt(b).includes('W-42-S'));
  assert.match(txt(smallBand),/Sport Band S\/M.*SOH 3/);
  await act(async()=>smallBand.props.onClick());
  assert.equal(root.root.findAllByProps({'data-quote-price':700}).length,1);
  assert.match(stockTotal(),/42mm.*5/);
  await act(async()=>button('46mm').props.onClick());
  assert.match(txt(button('Space Gray')),/SOH 7\+/);
  assert.match(txt(button('Deep Blue')),/SOH 4/);
  assert.ok(!root.root.findAllByType('button').some(b=>txt(b).startsWith('Black')));
  const largeBand=root.root.findAllByType('button').find(b=>txt(b).includes('W-46-L'));
  assert.match(txt(largeBand),/Sport Band M\/L.*SOH belum terbaca/);
  await act(async()=>largeBand.props.onClick());
  assert.equal(root.root.findAllByProps({'data-quote-price':810}).length,1);
  assert.match(stockTotal(),/46mm.*11\+/);
  await act(async()=>button('Lihat Detail').props.onClick());
  const dialog=root.root.findByProps({role:'dialog'});
  assert.match(txt(dialog),/W-46-L.*Size: 46mm/);
 } finally {if(root)await act(async()=>root.unmount());globalThis.window=originalWindow;globalThis.IS_REACT_ACT_ENVIRONMENT=prev}
});
