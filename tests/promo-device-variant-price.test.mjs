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
 new Function('require','module','exports',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(id=>id in mocks?mocks[id]:require(id),mod,mod.exports);return mod.exports;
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
  assert.match(txt(button('Casing Nirkabel')),/SOH 44/);
  assert.match(txt(button('Casing USB-C')),/SOH 40/);
  assert.match(txt(button('Cek varian')),/APPUNKNOWNID\/A/);
  const total=()=>root.root.findAllByType('div').find(n=>n.props.className?.includes('pb-stock-total'));
  assert.match(txt(total()),/84/);
  await act(async()=>button('Casing USB-C').props.onClick());
  assert.equal(root.root.findAllByProps({'data-quote-price':2499000}).length,1);
  assert.match(txt(total()),/84/);
  await act(async()=>button('Casing Nirkabel').props.onClick());
  assert.equal(root.root.findAllByProps({'data-quote-price':3059000}).length,1);
  await act(async()=>button('Lihat Detail').props.onClick());
  assert.match(txt(root.root.findByProps({role:'dialog'})),/Casing Nirkabel.*APPMKFT4ID\/A/);
 }finally{if(root)await act(async()=>root.unmount());globalThis.window=originalWindow;globalThis.IS_REACT_ACT_ENVIRONMENT=prev}
});
