import test from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {readMonitorFeed,summarizeMonitor} from '../lib/lob-champion-monitor.ts';
const row=(store,day,lob)=>({Timestamp:day,'Nama Champion/ SA':'SYNTHETIC PRIVATE','Email Sales Coach':'private@invalid.test',Store:store,'Tanggal Transaksi':day,'Champion LOB':lob,'Total Qty':0});
const own='M238 Digimap Pondok Indah Mall 2';
const toBuffer=rows=>Buffer.from(JSON.stringify(rows));
test('shows reports submitted with zero sales and deduplicates, ignoring iPhone and other stores',()=>{
 const rows=[row('M996 Other','2026-09-01','Watch'),row(own,'2026-12-14','iPad'),row(own,'2026-12-14','iPad'),row(own,'2026-12-14','iPhone'),row('M118 Another','2026-12-14','AirPods'),row(own,'2026-12-15','Mac')];
 const out=summarizeMonitor(toBuffer(rows));
 assert.equal(out.firstDate,'2026-09-01');
 assert.deepEqual(out.days,{'2026-12-14':['iPad'],'2026-12-15':['Mac']});
 assert.doesNotMatch(JSON.stringify(out),/PRIVATE|private@|M996|Total Qty/);
});
test('rejects incomplete feed, wrong date and no recognizable M238 records',()=>{
 assert.throws(()=>summarizeMonitor(Buffer.from('[{"Timestamp":')),/envelope/);
 assert.throws(()=>summarizeMonitor(toBuffer([row('M996 Other','2026-09-01','Watch'),row(own,'2026-12-55','Mac')])),/Unrecognized/);
 assert.throws(()=>summarizeMonitor(toBuffer([row('M996 Other','2026-09-01','Watch'),row('M118 Another','2026-12-14','AirPods')])),/unavailable/);
});
test('handles fragmented responses and does not return unverified errors as empty reports',async()=>{
 const b=toBuffer([row('M996 Other','2026-09-01','Watch'),row(own,'2026-12-14','iPad')]);
 const chunks=new ReadableStream({start(out){for(let i=0;i<b.length;i+=7)out.enqueue(b.subarray(i,i+7));out.close()}});
 assert.deepEqual((await readMonitorFeed(new Response(chunks))).days,{'2026-12-14':['iPad']});
 await assert.rejects(()=>readMonitorFeed(new Response('Not available',{status:503})),/unavailable/);
});
