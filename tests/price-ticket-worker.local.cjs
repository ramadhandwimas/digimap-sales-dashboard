const {Miniflare}=require('miniflare'),assert=require('node:assert/strict'),{createHmac,generateKeyPairSync}=require('node:crypto'),{MockAgent}=require('undici');
const fs=require('node:fs'),dir=require('node:path').resolve('dist/server'),files=fs.readdirSync(dir,{recursive:true}).filter(f=>f!=="index.js"&&/\.(js|css|json)$/.test(f)&&!f.startsWith(".")).sort();
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
let base='',shift=0;const fixture={doc:fs.readFileSync('public/price-tickets/master/iphone-duo.docx'),pdf:fs.readFileSync('public/price-tickets/pdf/iphone-duo.pdf')};
const mock=new MockAgent();mock.disableNetConnect();
mock.get('https://oauth2.googleapis.com').intercept({path:'/token',method:'POST'}).reply(200,{access_token:'fixture-token'}).persist();
mock.get('https://sheets.googleapis.com').intercept({path:/\/values:batchGet\?/}).reply(200,({path})=>{
 const queries=new URL(path,'https://sheets.googleapis.com').searchParams.getAll('ranges');
 const revisions=[0,1_000_000,2_000_000,3_000_000];
 const prices=[['256GB',46499000],['512GB',51499000],['1TB',60499000],['2TB',74999000]];
 const rev=revisions.indexOf(shift),id='p'+rev;
 const response=queries.map(q=>{
  if(q.includes('Promo Price Lists'))return{values:[[id],['QA-synthetic.xlsx'],['08-12-2026'],['2026-12-08T00:00:00Z'],[4],[4]]};
  if(q.includes('A2:A'))return{values:[[...revisions.flatMap((_,i)=>prices.map(()=>'p'+i))]]};
  const first=Number(/!A([0-9]+)/.exec(q)[1]),i=(first-2)/4,change=revisions[i];
  return{values:prices.map(([size,base],j)=>{
   const normal=base+(j===0&&i!==3?change:0),promo=[`p${i}`,'QA'+j,'IPHONE DUO '+size,'IPHONE','IPHONE DUO',normal];
   if(i===3&&j===0){promo[6]=45499000;promo[16]='FURTHER_NOTICE'}
   return promo;
  })};
 });
 return JSON.stringify({valueRanges:response});
}).persist();
const mf=new Miniflare({host:'127.0.0.1',modules:["index.js",...files].map(f=>({type:f.endsWith(".js")?"ESModule":"Text",path:dir+"/"+f})),modulesRoot:dir,compatibilityDate:'2026-05-22',compatibilityFlags:['nodejs_compat'],d1Databases:['PRICE_TICKET_DB'],serviceBindings:{ASSETS:(request)=>{const f=new URL(request.url).pathname;return ['/price-tickets/master/iphone-duo.docx','/price-tickets/pdf/iphone-duo.pdf','/price-tickets/master/iphone-17.docx','/price-tickets/pdf/iphone-17.pdf','/price-tickets/pdf/apple-watch-se3-series12.pdf','/price-tickets/pdf/mac-mini-studio-display.pdf'].includes(f)?new Response(fs.readFileSync('public'+f)):new Response('not found',{status:404})}},bindings:{GOOGLE_SERVICE_ACCOUNT_EMAIL:'qa@example.invalid',GOOGLE_PRIVATE_KEY:privateKey,DASHBOARD_AUTH_SECRET:'local-fixture-only'},fetchMock:mock});
const cookie=isSpv=>{const payload=Buffer.from(JSON.stringify({nik:'QA',name:'Simulasi',isSpv,exp:Math.floor(Date.now()/1000)+600})).toString('base64url');return 'm238_session='+payload+'.'+createHmac('sha256','local-fixture-only').update(payload).digest('base64url')};
const req=async(path,opts={})=>{
 const url=base+'/api/price-ticket'+path;
 let headers={...(opts.isSpv===null?{}:{cookie:cookie(opts.isSpv??true)}),origin:base,...opts.headers},body=opts.body;
 if(body instanceof FormData){const r=new Request(url,{method:'POST',body});headers['content-type']=r.headers.get('content-type');body=await r.arrayBuffer()}
 return mf.dispatchFetch(url,{redirect:'manual',...opts,body,headers});
};
function form({replace='',bad=false,pdf=true}={}){
 const f=new FormData();
 f.set('title','Template QA');
 f.set('docx',new File([bad?Buffer.from('not docx'):fixture.doc],'fixture.docx'));
 if(pdf)f.set('pdf',new File([fixture.pdf],'fixture.pdf'));
 if(replace)f.set('replaceId',replace);
 return f;
}
const patch=(id,archived,isSpv)=>req('/templates',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({id,archived}),isSpv});
(async()=>{try{
 base=(await mf.ready).origin; const db=await mf.getD1Database('PRICE_TICKET_DB');await db.prepare(fs.readFileSync('db/price-ticket.sql','utf8')).run();await db.prepare(fs.readFileSync('db/price-ticket-ready-pdf.sql','utf8')).run();
 let r=await req('',{isSpv:null});assert.equal(r.status,401,await r.text());
 r=await req('',{isSpv:false});let j=await r.json();assert.equal(r.status,200,JSON.stringify(j));assert.equal(j.canManage,false);assert.equal(j.tickets.length,19);
 r=await req('');j=await r.json();assert.equal(j.canManage,true,JSON.stringify(j));
 r=await req('/sync');j=await r.json();assert.equal(r.status,200,JSON.stringify(j));assert.equal(j.tickets.find(t=>t.id==='iphone-duo').status,'CURRENT');
 r=await req('/iphone-17/pdf?prices=256%3A18100000%2C512%3A23300000');assert.equal(r.status,200,r.status!==200?await r.text():undefined);
 assert.equal(r.headers.get('content-type'),'application/pdf');
 const {PDFDocument:Pdf}=require('pdf-lib'),update=await Pdf.load(await r.arrayBuffer());
 const original17=await Pdf.load(fs.readFileSync('public/price-tickets/pdf/iphone-17.pdf'));
 assert.equal(update.getPageCount(),1);assert.deepEqual(update.getPage(0).getSize(),original17.getPage(0).getSize());
 assert.deepEqual(update.getPage(0).getCropBox(),original17.getPage(0).getCropBox());
 r=await req('/iphone-17/pdf?prices=256%3A240000000%2C512%3A23300000');assert.equal(r.status,409);
 console.log('PASS iPhone 17 preview/print PDF retains one page and rejects prices that cannot fit the template.');
 r=await req('/iphone-duo/pdf');assert.equal(r.status,200,r.status!==200?await r.text():undefined);assert.deepEqual(Buffer.from(await r.arrayBuffer()),fixture.pdf);
 r=await req('/iphone-duo/docx');assert.equal(r.status,200,r.status!==200?await r.text():undefined);assert.deepEqual(Buffer.from(await r.arrayBuffer()),fixture.doc);
 r=await req('/templates',{method:'POST',body:form(),isSpv:false});assert.equal(r.status,403);
 r=await patch('iphone-duo',true,false);assert.equal(r.status,403);
 r=await req('/templates',{method:'POST',body:form(),headers:{origin:'http://foreign.invalid'}});assert.equal(r.status,403);
 r=await req('/templates',{method:'POST',body:form({replace:'iphone-duo',bad:true})});assert.equal(r.status,422,await r.text());
 r=await req('/templates',{method:'POST',body:form({replace:'iphone-duo'})});j=await r.json();assert.equal(r.status,201,JSON.stringify(j));const replacement=j.id;
 assert.ok(j.archives.some(t=>t.id==='iphone-duo'));assert.ok(j.tickets.some(t=>t.id===replacement));assert.ok(!j.tickets.some(t=>t.id==='iphone-duo'));
 r=await req('/iphone-duo/docx');assert.equal(r.status,404,await r.text());
 r=await req('/'+replacement+'/docx',{isSpv:false});assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),fixture.doc);
 r=await req('/'+replacement+'/pdf',{isSpv:false});assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),fixture.pdf);
 r=await patch('iphone-duo',false,true);j=await r.json();assert.equal(r.status,200);assert.ok(j.tickets.some(t=>t.id==='iphone-duo'));
 r=await req('/templates',{method:'POST',body:form({pdf:false})});j=await r.json();assert.equal(r.status,201,JSON.stringify(j));const addition=j.id;
 r=await req('/'+addition+'/pdf');assert.equal(r.status,404);
 r=await patch(addition,true,true);assert.equal(r.status,200);
 r=await req('/'+addition+'/docx');assert.equal(r.status,404);
 r=await req('/batch?ids=iphone-duo,'+replacement);assert.equal(r.status,200,r.status!==200?await r.text():undefined);

 // Test against fake pricing and a size-correct, distinct fixture PDF.
 const {PDFDocument}=require("pdf-lib"),pdf=await PDFDocument.load(fixture.pdf);
 pdf.setTitle("QA PDF fixture only");const ready=Buffer.from(await pdf.save());
 const badPdf=await PDFDocument.create();badPdf.addPage([500,500]);const badSize=await badPdf.save();
 shift=1_000_000;
 r=await req('/iphone-duo/pdf');assert.equal(r.status,200,r.status!==200?(await r.text()).slice(0,200):undefined);
 assert.notDeepEqual(Buffer.from(await r.arrayBuffer()),fixture.pdf);
 r=await req('/iphone-duo/docx');assert.equal(r.status,200);
 const fileName=/filename\*=UTF-8''(iphone-duo-[0-9a-f]{24})\.docx/.exec(r.headers.get('content-disposition'))[1]+'.pdf';
 const submit=(name=fileName,bytes=ready,opts={})=>{
   const data=new FormData();data.set('pdf',new File([bytes],name));data.set('checked','yes');
   return req('/iphone-duo/ready-pdf',{method:'POST',body:data,...opts});
 };
 r=await submit(fileName,ready,{isSpv:null});assert.equal(r.status,401);
 r=await submit(fileName,ready,{isSpv:false});assert.equal(r.status,403);
 r=await submit(fileName,ready,{headers:{origin:'http://foreign.invalid'}});assert.equal(r.status,403);
 r=await submit(fileName,badSize);assert.equal(r.status,422,await r.text());
 r=await submit('other.pdf');assert.equal(r.status,409,r.status!==409?(await r.text()).slice(0,200):undefined);
 r=await submit();assert.equal(r.status,200,await r.text());
 r=await req('/iphone-duo/pdf',{isSpv:false});assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),ready);
 r=await req('/batch?ids=iphone-duo,'+replacement);assert.equal(r.status,200,await r.clone().text().then(t=>r.ok?'':t));assert.equal((await PDFDocument.load(await r.arrayBuffer())).getPageCount(),2);
 shift=2_000_000;
 r=await req('/iphone-duo/pdf');assert.equal(r.status,200,r.status!==200?(await r.text()).slice(0,200):undefined);
 assert.notDeepEqual(Buffer.from(await r.arrayBuffer()),ready);
 r=await req('/batch?ids=iphone-duo,'+replacement);assert.equal(r.status,200,r.status!==200?(await r.text()).slice(0,200):undefined);
 shift=0;
 r=await req('/iphone-duo/pdf');assert.deepEqual(Buffer.from(await r.arrayBuffer()),fixture.pdf);
 shift=3_000_000;
 r=await req('/sync');j=await r.json();assert.equal(r.status,200);assert.equal(j.source.id,'p3');assert.equal(j.tickets.find(t=>t.id==='iphone-duo').slots[0].currentFullPrice,45499000);
 r=await req('/iphone-duo/docx');assert.equal(r.status,200);const doc=await require('jszip').loadAsync(await r.arrayBuffer(),{checkCRC32:true});
 const xml=await doc.file('word/document.xml').async('string');
 const text=[...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join('');
 assert.ok(text.includes('45.499.000'),'standalone promo is present in the Word text runs');
 r=await req('/iphone-duo/pdf');assert.equal(r.status,200);
 assert.notDeepEqual(Buffer.from(await r.arrayBuffer()),fixture.pdf);
 console.log('PASS new pricelist applied immediately to sync and Word; previous PDF not served at wrong price');
 console.log('PASS ready PDF: write guarded, wrong paper or version rejected, exact bytes served, batch stable, changed prices invalidate PDF');
 console.log('PASS Worker+D1: 19 built-ins; isolated sync; unchanged originals; upload, DOCX/PDF integrity; reject invalid replacement; SPV-only mutations; replace, archive, restore and merged print');
 }finally{await mf.dispose();await mock.close()}})().catch(e=>{console.error(e);process.exitCode=1});
