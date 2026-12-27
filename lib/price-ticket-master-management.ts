import {createHash,randomUUID} from 'node:crypto';
import JSZip from 'jszip';
import {DOMParser} from '@xmldom/xmldom';
import {PDFDocument} from 'pdf-lib';
import {PRICE_TICKETS,ticketSellPrice} from '@/lib/price-ticket';
import {readActivePromoCatalog} from '@/lib/promo-board-store';
import {readOriginalTicket} from '@/lib/price-ticket-platform';
import {validateTemplateFiles} from '@/lib/price-ticket-upload';
import {getSheetRangesFresh,appendSheetValues} from '@/lib/google-sheets';
import type {FixedScope} from '@/lib/price-ticket-fixed';
const fixedCanonical=(host:string)=>process.env.VERCEL_ENV==='production'&&!process.env.CONTEXT&&host==='m238-dashboard.vercel.app';
export const headers=['operationId','eventAt','actorNik','actorName','action','oldId','oldVersion','newId','title','filename','docxHash','pdfHash','details','entryHash'];
const range="'Price Ticket Masters'!A1:N1000", chunk=30000;
const hash=(x:string|Uint8Array)=>createHash('sha256').update(x).digest('hex');
const idPattern=/^master-[a-f0-9-]{36}$/;
const validHash=(v:string)=>/^[a-f0-9]{64}$/.test(v);
export type Master={id:string;title:string;filename:string;version:string;builtIn:boolean;archived:boolean;replacedBy?:string;replaces?:string;docxHash?:string;pdfHash?:string;details?:Details;row?:number};
type Verification={revision:string;prices:{sku:string;price:number}[]};
type Details={text:string;mapping:string;docxChunks:number;pdfChunks:number;verification?:Verification};
type Event={operationId:string;eventAt:string;actorNik:string;actorName:string;action:'ADD'|'REPLACE'|'RESTORE';oldId:string;oldVersion:string;newId:string;title:string;filename:string;docxHash:string;pdfHash:string;details:string;entryHash:string;row:number};
const baseline=():Master[]=>PRICE_TICKETS.map(t=>({id:t.id,title:t.title,filename:t.masterFile,version:'built-in:'+t.id,builtIn:true,archived:false}));
const cells=(e:Omit<Event,'entryHash'|'row'>)=>[e.operationId,e.eventAt,e.actorNik,e.actorName,e.action,e.oldId,e.oldVersion,e.newId,e.title,e.filename,e.docxHash,e.pdfHash,e.details];
const blocked=new Set(['160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0','1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk','11ySdRG86ZvJTWfyULrW3mg09jQ9l0BJLLfuPBcI8-ak']);
function creds(){const id=process.env.M238_PRICE_TICKET_MASTER_SPREADSHEET_ID,email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;return id&&/^[\w-]{20,}$/.test(id)&&!blocked.has(id)&&email&&key?{id,email,key}:null;}
export function replayMasterRows(rows:unknown[][]){
 if(JSON.stringify(rows[0])!==JSON.stringify(headers)||rows.length>=1000)throw Error('Header atau kapasitas arsip master tidak valid.');
 const byId=new Map(baseline().map(t=>[t.id,t])),seen=new Set<string>(),accepted=new Set<string>();
 rows.slice(1).forEach((r,i)=>{if(!r.some(Boolean))throw Error('Arsip master memiliki baris kosong.');const vals=r.map(String);if(vals.length!==14||hash(JSON.stringify(vals.slice(0,13)))!==vals[13])throw Error('Arsip master tidak cocok.');const [operationId,eventAt,actorNik,actorName,action,oldId,oldVersion,newId,title,filename,docxHash,pdfHash,details,entryHash]=vals;
 if(seen.has(operationId))return;seen.add(operationId);if(!idPattern.test(operationId)||!eventAt||!actorNik||!actorName||!['ADD','REPLACE','RESTORE'].includes(action))throw Error('Event master tidak valid.');
 const old=byId.get(oldId);
 if(action==='RESTORE') {const prior=byId.get(newId);if(!old||old.archived||old.version!==oldVersion||!prior?.archived||old.replaces!==prior.id||prior.replacedBy!==old.id)return;old.archived=true;old.replacedBy=prior.id;prior.archived=false;prior.replacedBy=undefined;prior.version=entryHash;accepted.add(operationId);return;}
 if(!idPattern.test(newId)||newId!==operationId||byId.has(newId)||!title||!filename||!validHash(docxHash)||(pdfHash&&!validHash(pdfHash)))throw Error('Identitas file master tidak valid.');
 const d=JSON.parse(details) as Details;if(typeof d.text!=='string'||typeof d.mapping!=='string'||!Number.isInteger(d.docxChunks)||d.docxChunks<1||d.docxChunks>35||!Number.isInteger(d.pdfChunks)||d.pdfChunks<0||d.pdfChunks>35||Boolean(pdfHash)!==Boolean(d.pdfChunks))throw Error('Detail file master tidak valid.');
 if(action==='REPLACE'&&(!old||old.archived||old.version!==oldVersion))return;
 if(action==='ADD'&&(oldId||oldVersion))throw Error('Event tambah tidak valid.');
 if([...byId.values()].some(v=>!v.archived&&v.id!==oldId&&v.title.trim().toLowerCase()===title.trim().toLowerCase()))return;
 if(old){old.archived=true;old.replacedBy=newId;}
 byId.set(newId,{id:newId,title,filename,version:entryHash,builtIn:false,archived:false,replaces:oldId||undefined,docxHash,pdfHash,details:d,row:i+2});accepted.add(operationId);
 });return{masters:[...byId.values()],accepted};
}
export async function readMasterRegistry(scope:FixedScope){
 if(scope.preview)return{ready:true,configured:false,masters:baseline(),accepted:new Set<string>(),warning:null};
 const c=creds();if(!c)return{ready:false,configured:false,masters:baseline(),accepted:new Set<string>(),warning:'Penyimpanan file master privat belum tersambung.'};
 try{const [rows]=await getSheetRangesFresh(c.id,[range],c.email,c.key);return{ready:true,configured:true,...replayMasterRows(rows??[]),warning:null}}catch{return{ready:false,configured:true,masters:baseline(),accepted:new Set<string>(),warning:'Arsip file master belum terverifikasi; penggantian dinonaktifkan.'}}
}
// Validate directory metadata before inflating, limit aggregate expanded bytes and reject paths/active content.
function guardZip(bytes:ArrayBuffer){const v=new DataView(bytes),u=new Uint8Array(bytes);let e=u.length-22;for(;e>=Math.max(0,u.length-65557);e--){if(v.getUint32(e,true)===0x06054b50&&e+22+v.getUint16(e+20,true)===u.length)break;}let p=v.getUint32(e+16,true),total=0;const count=v.getUint16(e+10,true);for(let i=0;i<count;i++){const n=v.getUint16(p+28,true),name=new TextDecoder().decode(u.slice(p+46,p+46+n));total+=v.getUint32(p+24,true);if(total>8*1024*1024||name.includes('..')||/oleObject|activeX|externalLink|vbaProject|embeddings/i.test(name))throw Error('Isi DOCX tidak aman atau terlalu besar.');p+=46+n+v.getUint16(p+30,true)+v.getUint16(p+32,true);}}
export async function verifyOriginalPrices(mapping:string,text:string,scope:FixedScope):Promise<Verification>{
 const prices=mapping.trim().split(/\n+/).map(line=>{const m=line.trim().match(/^([A-Za-z0-9-]+(?:\/[A-Za-z0-9-]+)?)\s*=\s*(\d{1,12})$/);if(!m||!Number.isSafeInteger(Number(m[2]))||Number(m[2])<=0)throw Error('Isi setiap baris dengan SKU = nominal Rupiah, tanpa titik (semua field harga).');return{sku:m[1].toUpperCase(),price:Number(m[2])};});if(!prices.length||prices.length>40||new Set(prices.map(x=>x.sku)).size!==prices.length)throw Error('Daftar SKU kosong atau duplikat.');
 const listed=[...text.matchAll(/Rp[ \t]*([0-9](?:[\d. \t]*\d)?)([ \t]*\/[ \t]*(?:bulan|bln))?/gi)].filter(m=>!m[2]).map(m=>Number(m[1].replace(/\D/g,''))).filter(n=>n>0);
 const amounts=new Set(listed),mapped=new Set(prices.map(p=>p.price));if(!amounts.size||amounts.size!==mapped.size||[...amounts].some(p=>!mapped.has(p)))throw Error('Semua nominal penuh yang terbaca pada Word wajib dicocokkan dengan SKU.');
 if(scope.preview){const sample:Record<string,number>={'QA-ONLY':20499000,'QA-ONLY-512':24499000};if(prices.some(p=>sample[p.sku]!==p.price))throw Error('Simulasi menggunakan QA-ONLY = 20499000 dan QA-ONLY-512 = 24499000 pada contoh Word iPhone 17.');return{revision:'preview-synthetic',prices};}
 const c=creds();if(!c)throw Error('Penyimpanan master belum tersambung.');const source=await readActivePromoCatalog({email:c.email,key:c.key});if(!source?.id)throw Error('Pricelist aktif belum terverifikasi.');
 for(const p of prices){const products=source.products.filter(x=>x.sapArticle.trim().toUpperCase()===p.sku),values=[...new Set(products.map(ticketSellPrice))];if(products.length!==1||values.length!==1||values[0]!==p.price)throw Error('SKU '+p.sku+' tidak cocok harga resmi aktif.');}return{revision:hash(JSON.stringify([source.id,source.priceListDate,source.uploadedAt])),prices};
}
export async function prepareMaster(form:FormData,scope?:FixedScope){
 const data=await validateTemplateFiles(form);if(data.docx.byteLength+(data.pdf?.byteLength||0)>1024*1024)throw Error('Maksimal 1 MB total Word dan PDF.');guardZip(data.docx);
 const zip=await JSZip.loadAsync(data.docx,{checkCRC32:true});const xml=await zip.file('word/document.xml')?.async('string');if(!xml||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('XML Word tidak valid.');
 const doc=new DOMParser().parseFromString(xml,'application/xml');const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';const text=Array.from(doc.getElementsByTagNameNS(ns,'p')).filter(p=>p.getElementsByTagNameNS(ns,'p').length===0).map(p=>Array.from(p.getElementsByTagNameNS(ns,'t')).map(n=>n.textContent||'').join('')).join('\n').trim();if(text.length>16000)throw Error('Teks master terlalu panjang untuk verifikasi.');if(!text)throw Error('Word tidak memiliki teks master yang dapat ditinjau.');
 for(const name of Object.keys(zip.files).filter(n=>n.endsWith('.rels'))){const rel=await zip.file(name)?.async('string');if(/TargetMode\s*=\s*["']External["']/i.test(rel||''))throw Error('Tautan eksternal dalam Word tidak diizinkan.');}
 if(data.pdf){const pdf=await PDFDocument.load(data.pdf,{ignoreEncryption:false});if(!pdf.getPageCount()||pdf.getPageCount()>12)throw Error('PDF preview tidak valid.');}
 const mapping=String(form.get('mapping')||'').trim();if(mapping.length>1000)throw Error('Catatan konfigurasi/SKU maksimal 1000 karakter.');
 const docx=Buffer.from(data.docx),pdf=data.pdf?Buffer.from(data.pdf):null;
 const dc=docx.toString('base64').match(new RegExp(`.{1,${chunk}}`,'g'))||[],pc=pdf?.toString('base64').match(new RegExp(`.{1,${chunk}}`,'g'))||[];
 const verification=form.get('verifyOriginal')==='YES'?(scope&&pdf?await verifyOriginalPrices(mapping,text,scope):(()=>{throw Error('PDF asli wajib untuk verifikasi print.')})()):undefined;
 return{...data,docxHash:hash(docx),pdfHash:pdf?hash(pdf):'',details:{text,mapping,docxChunks:dc.length,pdfChunks:pc.length,...(verification?{verification}:{})},chunks:[...dc,...pc]};
}
const result=(b:unknown,status=200)=>Response.json(b,{status,headers:{'cache-control':'private, no-store'}});
export async function masterManagementGet(parts:string[],scope:FixedScope){
 if(!scope.preview&&(!scope.actor||!fixedCanonical(scope.hostname)))return result({error:'Tidak tersedia.'},404);
 const registry=await readMasterRegistry(scope);
 if(!parts.length)return result({ok:true,ready:registry.ready,isSpv:scope.preview||Boolean(scope.actor?.isSpv),canManage:scope.preview||Boolean(scope.actor?.isSpv&&registry.ready),warning:registry.warning,masters:registry.masters.filter(m=>scope.preview||scope.actor?.isSpv||!m.archived).map(({row,details,...m})=>({...m,details:scope.preview||scope.actor?.isSpv?details:undefined}))});
 if(parts.length!==2||!['docx','pdf','print'].includes(parts[1])||(!scope.actor?.isSpv&&parts[1]!=='print')||scope.preview)return result({error:'Tidak tersedia.'},404);
 if(!registry.ready)return result({error:'Arsip belum terverifikasi.'},503);
 const m=registry.masters.find(t=>t.id===parts[0]);if(!m)return result({error:'Master tidak ditemukan.'},404);
 try{let bytes:Buffer;const print=parts[1]==='print',kind=print?'pdf':parts[1],isPdf=kind==='pdf';if(print){if(m.builtIn||m.archived||!m.details?.verification||!m.pdfHash)throw Error('Master baru belum terverifikasi untuk print.');const verified=await verifyOriginalPrices(m.details.mapping,m.details.text,scope);if(JSON.stringify(verified)!==JSON.stringify(m.details.verification))throw Error('Revisi Pricelist berubah. Verifikasi ulang master asli.');}if(m.builtIn){const t=PRICE_TICKETS.find(t=>t.id===m.id)!;bytes=await readOriginalTicket(isPdf?'pdf':'master',isPdf?t.pdfFile:t.masterFile);}else{const c=creds()!,d=m.details!;const [r]=await getSheetRangesFresh(c.id,[`'Price Ticket Masters'!O${m.row}:CF${m.row}`],c.email,c.key);const payload=(r?.[0]||[]).map(String);const parts=isPdf?payload.slice(d.docxChunks,d.docxChunks+d.pdfChunks):payload.slice(0,d.docxChunks);bytes=Buffer.from(parts.join(''),'base64');if(!bytes.length||hash(bytes)!==(isPdf?m.pdfHash:m.docxHash))throw Error('Hash file tidak cocok.');}return new Response(Uint8Array.from(bytes),{headers:{'content-type':isPdf?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','content-disposition':`${isPdf?'inline':'attachment'}; filename="${m.id}.${kind}"`,'cache-control':'private,no-store','x-content-type-options':'nosniff','content-security-policy':'sandbox'}});}catch(error){return result({error:error instanceof Error?error.message:'File arsip belum terverifikasi.'},409)}
}
export async function masterManagementPost(form:FormData,scope:FixedScope){
 if(!scope.preview&&(!scope.actor?.isSpv||!fixedCanonical(scope.hostname)))return result({error:'Hanya SPV pada dashboard utama.'},403);
 try{const mode=String(form.get('mode')||'review'),oldId=String(form.get('replaceId')||''),oldVersion=String(form.get('oldVersion')||''),registry=await readMasterRegistry(scope);if(!registry.ready)return result({error:registry.warning},503);const old=registry.masters.find(t=>t.id===oldId);
 if(!['review','save','restore'].includes(mode))throw Error('Aksi master tidak valid.');if(scope.preview&&mode!=='review')return result({error:'Preview tidak menulis arsip.'},403);
 if(oldId&&!(scope.preview&&oldId.startsWith('demo-'))&&(!old||old.archived||old.version!==oldVersion))throw Error('Master lama berubah. Muat ulang.');
 const operationId='master-'+randomUUID();let e:Omit<Event,'entryHash'|'row'>;let chunks:string[]=[];
 if(mode==='restore'){const previousId=String(form.get('previousId')||''),prior=registry.masters.find(t=>t.id===previousId);if(!old||!prior?.archived||old.replaces!==prior.id||prior.replacedBy!==old.id)throw Error('Versi sebelumnya tidak dapat dikembalikan.');e={operationId,eventAt:new Date().toISOString(),actorNik:scope.actor!.nik,actorName:scope.actor!.name,action:'RESTORE',oldId,oldVersion,newId:previousId,title:prior.title,filename:prior.filename,docxHash:'',pdfHash:'',details:''};}
 else{const p=await prepareMaster(form,scope);const fingerprint=hash(JSON.stringify([oldId,oldVersion,p.title,p.filename,p.docxHash,p.pdfHash,p.details]));if(mode==='review')return result({ok:true,fingerprint,title:p.title,filename:p.filename,docxHash:p.docxHash,pdfHash:p.pdfHash,details:p.details});if(form.get('fingerprint')!==fingerprint)throw Error('File belum ditinjau atau berubah.');if(registry.masters.some(t=>!t.archived&&t.id!==oldId&&t.title.trim().toLowerCase()===p.title.trim().toLowerCase()))throw Error('Nama master sudah aktif. Gunakan Ganti file.');e={operationId,eventAt:new Date().toISOString(),actorNik:scope.actor!.nik,actorName:scope.actor!.name,action:oldId?'REPLACE':'ADD',oldId,oldVersion,newId:operationId,title:p.title,filename:p.filename,docxHash:p.docxHash,pdfHash:p.pdfHash,details:JSON.stringify(p.details)};chunks=p.chunks;}
 const c=creds()!,entryHash=hash(JSON.stringify(cells(e)));await appendSheetValues(c.id,"'Price Ticket Masters'!A:CF",[[...cells(e),entryHash,...chunks]],c.email,c.key,'RAW');const fresh=await readMasterRegistry(scope);if(!fresh.ready||!fresh.accepted.has(operationId))return result({error:'Perubahan belum terverifikasi. Muat ulang; jangan ulangi upload otomatis.'},409);
 if(mode!=='restore'){const file=await masterManagementGet([e.newId,'docx'],scope);if(!file.ok||hash(new Uint8Array(await file.arrayBuffer()))!==e.docxHash)return result({error:'Readback Word gagal. Arsip perlu diperiksa.'},409);if(e.pdfHash){const p=await masterManagementGet([e.newId,'pdf'],scope);if(!p.ok||hash(new Uint8Array(await p.arrayBuffer()))!==e.pdfHash)return result({error:'Readback PDF gagal. Arsip perlu diperiksa.'},409);}}
 return result({ok:true,message:mode==='restore'?'Versi lama dikembalikan; file pengganti tetap di arsip.':'File asli tersimpan dan terverifikasi. Periksa status nominal pada daftar.'});
 }catch(error){return result({error:error instanceof Error?error.message:'File master belum tersimpan.'},409)}
}
