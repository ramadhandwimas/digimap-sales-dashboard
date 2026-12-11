import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const source=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
function load(f,deps={}){const m={exports:{}};new Function("require","module","exports",ts.transpileModule(source(f),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>deps[id],m,m.exports);return m.exports}
const cash=load("lib/petty-cash.ts"),{readReceiptText,addReceiptRow}=load("lib/petty-cash-ocr.ts",{"./petty-cash":cash});
test("purchase receipt proposes only verifiable date, total, category and labeled PCV",()=>{
 const r=readReceiptText("Date: Wed, 29-Oct-2026 13:45\nPCV No. 17\nDeskripsi: Print dan laminating\nSubtotal Rp150.500\nGrandTotal: 176,888\nBayar: 176,888\nKembalian 0\n");
 assert.deepEqual([r.date,r.pcv,r.description,r.amount,r.category],["2026-10-29","17","Print dan laminating","176888","stationery"]);
});
test("ambiguous total, bad date, cash change and subtotal do not become expenses",()=>{
 const r=readReceiptText("Tanggal: 31/02/2026\nTotal Rp 45.000\nBayar Rp 50.000\nKembalian 5.000\n");
 assert.equal(r.date,"");assert.equal(r.amount,"");assert.match(r.note,/berbeda/);
 assert.equal(readReceiptText("Subtotal Rp50.400\nInvoice 9123471\n").amount,"");
 assert.equal(readReceiptText("Total Rp46.500",20).amount,"");
});
test("summary or several receipts on one page never become a single transaction",()=>{
 const s=readReceiptText("PETTY CASH REPLENISHMENT  SUMMARY\nGrand Total Rp555.000");
 const m=readReceiptText("No. Order : 34156\nTgl Struk 08/10/26\nNo. Order : 80719\nGrand Total Rp176.000");
 assert.equal(s.summary,true);assert.equal(m.multiple,true);assert.equal(m.amount,"");assert.throws(()=>addReceiptRow([],m),/satu transaksi/);
});
test("user corrections apply to one free row, no overwrite and no duplicate normalized PCV",()=>{
 const orig={...cash.emptyCashRow(),date:"2026-10-02",pcv:"01",description:"Existing",freight:"25000"};
 const rows=[orig,cash.emptyCashRow()];
 const detected=readReceiptText("Tanggal 09 Oktober 2026\nDeskripsi: Tisu\nTotal Rp99.999");
 const final={...detected,pcv:"2",amount:"55.000",category:"stationery",description:"Corrected item"};
 const result=addReceiptRow(rows,final);
 assert.strictEqual(result[0],orig);assert.equal(result[1].stationery,"55000");assert.equal(result[1].sundries,"");assert.equal(result[1].description,"Corrected item");assert.deepEqual(rows[1],cash.emptyCashRow());
 assert.throws(()=>addReceiptRow(rows,{...final,pcv:"1"}),/sudah ada/);
 assert.throws(()=>addReceiptRow(rows,{...final,amount:""}),/Lengkapi/);
});
test("OCR stays on device and only a review action can add a table row",()=>{
 const worker=source("lib/petty-cash-ocr-browser.ts"),ui=source("components/petty-cash-receipts.tsx");
 assert.match(worker,/location\.origin/);assert.doesNotMatch(worker,/fetch\(|https?:\/\//);
 assert.match(ui,/onApply\(\{\.\.\.review\.value,pcv:photo\.pcv\}\)/);
 assert.doesNotMatch(ui.slice(ui.indexOf("const scanPhotos"),ui.indexOf("const correct")),/onApply\(|\/api\//);
});
test("Gramedia reads US date layout, disregards registration date and confirms split payable with card amount",()=>{
 const r=readReceiptText("PT. GRAMEDIA ASRI MEDIA\nTGL. PENGUKUHAN: 02-04-2012\n12/8/2026 15:57\nPAPER BAG HOKI POLOS XL\nSubtotal Rp58,000.00\nTotal\nRp58, 000.00\nBCA\nRp58,000.00",48);
 assert.deepEqual([r.date,r.amount,r.description,r.category],["2026-12-08","58000","Paper bag Gramedia","sundries"]);
 assert.equal(readReceiptText("GRAMEDIA\nSubtotal Rp58,000.00\nTotal Rp48,000.00\nBCA Rp58,000.00",46).amount,"");
});
test("an unreadable CLUB order provides context without guessing the item count, date or amount",()=>{
 const r=readReceiptText("PT INDOMARCO ADI PRIMA\nCIRACAS CLUB\nGALON 19 LT\nTOTAL | 38 Hog.",40);
 assert.equal(r.description,"Nota CLUB (cek item)");assert.equal(r.amount,"");assert.equal(r.date,"");
});
test("a faint one-line Gramedia purchase needs the same printed item amount and card amount",()=>{
 const text="PT. GRAMEDIA ASRI MEDIA\n12/8/2026 15:57\nPAPER BAG HOKI POLOS XL\n2 x R929,000,00 Rp58, 000,00\nSubtotal 00 *\nBA 058,000.00";
 const r=readReceiptText(text,54);
 assert.deepEqual([r.date,r.amount],["2026-12-08","58000"]);
 assert.equal(readReceiptText(text.replace("058,000.00","057,000.00"),54).amount,"");
});
