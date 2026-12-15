import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),React=require('react'),renderer=require('react-test-renderer');globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function load(file,resolve=require){const mod={exports:{}},code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;new Function('require','module','exports',code)(resolve,mod,mod.exports);return mod.exports}
const roster=load('lib/lob-monitor-roster.ts');
const sanitize=load('lib/m238-sales-sanitize.ts'),model=load('lib/lob-champion.ts',name=>name==='./m238-sales-sanitize'?sanitize:require(name)),Component=load('components/lob-champion.tsx',name=>name==='@/lib/lob-champion'?model:name==='@/lib/lob-monitor-roster'?roster:name.endsWith('.css')?{}:require(name)).default;
const plain=node=>typeof node==='string'?node:Array.isArray(node)?node.map(plain).join(''):node?.children?plain(node.children):'';
test('LOB Champion UI changes LOB without refetching, filters periods, copies the selected report and recovers from errors',async()=>{
 const originalFetch=globalThis.fetch,originalWindow=globalThis.window,nav=Object.getOwnPropertyDescriptor(globalThis,'navigator');let root,copy='',fail=false;const requests=[],today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date()),row=(id,type,category,qty,amount)=>sanitize.parseSalesRow([today,id,'Staff '+id,'INV'+id,type,type,type,qty,amount,category,'APPLE','','DEVICES','','Week 7 Q1','M238']),source={at:Date.now(),activeDates:[],rawSales:[],dataCopas:[row('A','iPhone 17 Pro','IPHONE',2,400),row('B','iPhone 18 Pro Max','IPHONE',1,300),row('B','iPad Air 11','IPAD',1,100)]};
 globalThis.window=new EventTarget();Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>{copy=text}}}});globalThis.fetch=async url=>{if(url==="/api/lob-champion-monitor")return {ok:true,json:async()=>({checkedAt:new Date().toISOString(),firstDate:"2026-09-01",days:{[today]:["iPad"]}})};if(String(url).startsWith("/api/lob-champion-roster?"))return {ok:true,json:async()=>({date:today,shifts:{Mac:"off",iPad:"on","Apple Watch":"on",AirPods:"on"}})};const query=new URL(String(url),'https://test.local').searchParams;requests.push(query);return fail?(fail=false,{ok:false,json:async()=>({error:'Sumber data sedang sibuk.'})}):{ok:true,json:async()=>model.buildLobChampion(source,query.get('from'),query.get('to'),today)}};
 const button=label=>root.root.findAllByType('button').find(b=>plain(b.children)===label),lobButton=key=>root.root.findByProps({'aria-label':'Pilih LOB'}).findAllByType('button')[model.CHAMPION_LOBS.findIndex(item=>item.key===key)];
 try{await renderer.act(async()=>{root=renderer.create(React.createElement(Component))});assert.equal(requests.length,1);assert.ok(plain(root.toJSON()).includes('1/4 laporan tercatat'));assert.ok(plain(root.toJSON()).includes('✓ Sudah report'));assert.ok(plain(root.toJSON()).includes('Aprilia Nur Rachmawati'));assert.equal(root.root.findByProps({'data-state':'off'}).children[0],'OFF');assert.ok(plain(root.toJSON()).includes('Staff A'));assert.ok(plain(root.toJSON()).includes('Staff B'));await renderer.act(async()=>lobButton('ipad').props.onClick());assert.ok(plain(root.toJSON()).includes('Staff B'));assert.ok(!plain(root.toJSON()).includes('Staff A'));assert.ok(plain(root.toJSON()).includes('PIC iPad'));assert.ok(plain(root.toJSON()).includes('Detail Report Haykal'));assert.equal(requests.length,1);
 const submit=root.root.findByProps({'aria-label':'Kirim Laporan Harian'}),form=submit.findByType('a');
 assert.equal(form.props.href,'https://ztevejob.github.io/LOB-Champion/');
 assert.equal(form.props.rel,'noopener noreferrer');
 assert.equal(submit.findAllByType('iframe').length,0);
 await renderer.act(async()=>button('Buka Form Trainer').props.onClick());
 const frame=submit.findByType('iframe');
 assert.equal(frame.props.src,form.props.href);
 assert.equal(frame.props.sandbox,'allow-scripts allow-forms allow-same-origin');
 assert.equal(frame.props.referrerPolicy,'no-referrer');
 await renderer.act(async()=>submit.findByProps({'aria-label':'Tutup form Trainer'}).props.onClick());
 assert.equal(submit.findAllByType('iframe').length,0);
 const qtyButton=prefix=>submit.findAllByType('button').find(b=>plain(b.children).startsWith(prefix));
 assert.equal(qtyButton('Qty Pribadi').props.disabled,true);
 await renderer.act(async()=>qtyButton('Qty Store').props.onClick());assert.equal(copy,'1');
 await renderer.act(async()=>submit.findByType('select').props.onChange({target:{value:'B'}}));
 await renderer.act(async()=>qtyButton('Qty Pribadi').props.onClick());assert.equal(copy,'1');
 await renderer.act(async()=>submit.findByType('select').props.onChange({target:{value:'off'}}));
 await renderer.act(async()=>qtyButton('Qty Pribadi').props.onClick());assert.equal(copy,'0');
 assert.equal(requests.length,1);
 await renderer.act(async()=>lobButton('airpods').props.onClick());assert.equal(qtyButton('Qty Pribadi').props.disabled,true);assert.ok(plain(root.toJSON()).includes('Belum ada penjualan AirPods'));await renderer.act(async()=>lobButton('iphone').props.onClick());await renderer.act(async()=>button('Salin Report iPhone').props.onClick());assert.match(copy,/Staff A: 2 unit/);assert.ok(!copy.includes('iPad'));
 await renderer.act(async()=>button('Weekly').props.onClick());assert.equal(requests.at(-1).get('from'),model.championRange('weekly',today,'','',today).from);assert.equal(root.root.findByProps({'aria-label':'Kirim Laporan Harian'}).findAllByType('select').length,0);await renderer.act(async()=>button('Tanggal 1–berjalan').props.onClick());assert.equal(requests.at(-1).get('from'),today.slice(0,7)+'-01');await renderer.act(async()=>button('Rentang').props.onClick());await renderer.act(async()=>root.root.findByProps({'aria-label':'Dari tanggal'}).props.onChange({target:{value:'2099-01-01'}}));assert.ok(plain(root.toJSON()).includes('Pilih tanggal yang valid'));assert.equal(button('Salin Report iPhone'),undefined);await renderer.act(async()=>root.root.findByProps({'aria-label':'Dari tanggal'}).props.onChange({target:{value:today}}));fail=true;await renderer.act(async()=>root.root.findByProps({'aria-label':'Perbarui LOB Champion'}).props.onClick());assert.ok(plain(root.toJSON()).includes('Sumber data sedang sibuk'));await renderer.act(async()=>button('Coba lagi').props.onClick());assert.ok(plain(root.toJSON()).includes('Staff A'));assert.equal(requests.at(-1).get('refresh'),'1');const before=requests.length;await renderer.act(async()=>window.dispatchEvent(new Event('m238:lob-champion-refresh')));assert.equal(requests.length,before+1);
 }finally{await renderer.act(async()=>root?.unmount());globalThis.fetch=originalFetch;globalThis.window=originalWindow;if(nav)Object.defineProperty(globalThis,'navigator',nav);else delete globalThis.navigator}
});
