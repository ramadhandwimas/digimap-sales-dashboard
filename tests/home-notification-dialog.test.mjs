import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("M238 preview and live Home use the same isolated notification dialog",()=>{
 const modal=read("components/home-closing-reminder.tsx"),preview=read("app/workspace-preview/workspace-preview.tsx"),home=read("components/mobile-dashboard-app.tsx");
 assert.match(preview,/<HomeClosingReminder demo\/>/);
 assert.doesNotMatch(preview,/panel==="lob"/);
 assert.match(home,/<HomeClosingReminder onOpen=/);
 assert.match(modal,/node\.showModal\(\)/);
 assert.match(modal,/onClose=\{\(\)=>\{setIsOpen\(false\)/);
 assert.match(modal,/e\.target===e\.currentTarget/);
 assert.match(modal,/aria-label="Tutup notifikasi"/);
 assert.match(modal,/::backdrop/);
 assert.ok(modal.indexOf("if(demo)return")<modal.indexOf("getMonitor(force)"));
 assert.match(modal,/Belum report Store \(Champion OFF\)/);
});
