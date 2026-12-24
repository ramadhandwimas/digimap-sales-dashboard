import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {getMonitorRoster,monitorRowStatus} from '../lib/lob-monitor-roster.ts';
const week=[
 ["Desember","","",14,15,16,17,18,19,20],
 ["NIK","Name","Rank","Mon","Tue","Wed","Thu","Fri","Sat","Sun"],
 ["fixture-a","Aprilia Nur Rachmawati","Staff","TRAINING","D2274","OFF"],
 ["fixture-b","Muhammad Haykal Muflih","Staff","D2276","D2276"],
 ["fixture-c","Asri Annisa","Staff","D2276","D2274"],
 ["fixture-d","Astri Ramadhany","Staff","D2276","OFF"],
];
test('matches the actual Schedule weekly date columns and only marks explicit off',()=>{
 assert.deepEqual(getMonitorRoster("2026-12-15",week).shifts,{"Mac":"on","iPad":"on","Apple Watch":"on","AirPods":"off"});
 assert.equal(getMonitorRoster("2026-12-14",week).shifts.Mac,"other");
 assert.equal(getMonitorRoster("2026-12-16",week).shifts.Mac,"off");
 assert.equal(getMonitorRoster("2026-12-21",week).shifts.Mac,"unknown");
});
test('distinguishes OFF from missing or received store reports',()=>{
 assert.deepEqual(monitorRowStatus(false,false,"off"),{text:"OFF",state:"off",detail:"Belum report Store"});
 assert.equal(monitorRowStatus(true,false,"off").detail,"✓ Sudah report Store");
 assert.equal(monitorRowStatus(true,false,"on").text,"✓ Sudah report");
 assert.equal(monitorRowStatus(false,false,"on").text,"! Belum report");
 assert.equal(monitorRowStatus(false,true,"on").text,"◷ Menunggu closing");
 assert.equal(monitorRowStatus(false,false,"unknown").detail,"Jadwal belum terverifikasi");
});

test('Home reminder explicitly distinguishes missing store reports on OFF dates',()=>{
 const source=fs.readFileSync(new URL('../components/home-closing-reminder.tsx',import.meta.url),'utf8');
 assert.match(source,/Belum report Store \(Champion OFF\)/);
 assert.match(source,/r\.on\.length.*Belum report:/);
 assert.match(source,/jadwal belum terverifikasi/);
 assert.doesNotMatch(source,/giliran pengganti/);
 assert.equal(monitorRowStatus(false,true,"off").detail,"Menunggu closing Store");
});
