import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const mod={exports:{}};
new Function("module","exports",ts.transpileModule(fs.readFileSync(new URL("../lib/accessory-barcode-match.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {buildAccessoryBarcodeLookup,expandUpce}=mod.exports;
const p=(sap,price=799000,barcodes=[],articleMapemall="")=>({sapArticle:sap,activePrice:price,barcodes,articleMapemall});
test("camera and manually entered UPC, zero-padded forms, SAP and TOR label open the right SKU and active price",()=>{
 const jbl=p("JBL50036398282",3999000),tor=p("T0RX00RP137E000002",559000),map=p("ANOTHER",199000,["1234567890123"],"VENDOR-8472");
 const scan=buildAccessoryBarcodeLookup([jbl,p("JBL50036398282-D",222000),tor,map]);
 for(const code of ["050036398282","0050036398282","00050036398282","JBLXTREME4BLKAS","JBL50036398282"])assert.equal(scan(code).product?.activePrice,3999000,code);
 assert.equal(scan("TORX00RP137E000002").product,tor);
 assert.equal(scan("8998075699040").product,tor);
 assert.equal(scan("vendor-8472").product,map);
 assert.equal(scan("1234567890123").product,map);
 assert.equal(scan("JBL50036398282-D").product?.activePrice,222000);
});
test("never pick another variant for duplicate UPC, mid-string digits, GTIN packaging digit, or serial",()=>{
 const jbl=p("JBL50036398282"),other=p("SPEAKER-RED",199000,["050036398282"]);
 assert.equal(buildAccessoryBarcodeLookup([jbl,other])("050036398282").ambiguous,true);
 const scan=buildAccessoryBarcodeLookup([jbl,p("TEST123456789012-ALPHA")]);
 for(const code of ["123456789012","10050036398282","1234567","36398282","SERIAL-123456789012"])assert.equal(scan(code).product,undefined);
});
test("manual UPC map uses active SAP; conflicts are not silently suppressed and disabled SKU is absent",()=>{
 const jbl=p("JBL50036398282"),red=p("ABC-RED",100);
 const scan=buildAccessoryBarcodeLookup([jbl,red],{"050036398282":"ABC-RED","12345678":"GONE","12345679":"ABC-RED"});
 assert.equal(scan("050036398282").ambiguous,true);
 assert.equal(scan("12345678").product,undefined);
 assert.equal(scan("12345679").product,red);
 assert.equal(expandUpce("04252614"),"042100005264");
});
