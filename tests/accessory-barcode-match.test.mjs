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

test("an incomplete printed article and a near variant produce suggestions, not a price result",()=>{
 const blue=p("SIM50201000015"), red=p("SIM50201000017"), demo={...p("SIM50201000018-D"),sapDescription:"DEMO"};
 const scan=buildAccessoryBarcodeLookup([red,demo,blue,p("FOO90201000012")]);
 let hit=scan("SIM5020100001");
 assert.equal(hit.product,undefined);
 assert.deepEqual(hit.suggestions.map(x=>x.product),[blue,red]);
 hit=scan("SIM50201000018");
 assert.equal(hit.product,undefined);
 assert.deepEqual(hit.suggestions.map(x=>x.product),[blue,red]);
 assert.equal(scan("SIM50201000018-D").product,demo);
 assert.equal(scan("000015").suggestions.length,0);
 assert.equal(scan("750001200015").suggestions.length,0);
});
test("a long numeric suffix is a hint only, while a supported full UPC still opens the exact item",()=>{
 const a=p("SIM50036398288"), b=p("SIM50036398299");
 const scan=buildAccessoryBarcodeLookup([a,b]);
 assert.equal(scan("36398288").product,undefined);
 assert.deepEqual(scan("36398288").suggestions.map(r=>r.product),[a]);
 assert.equal(scan("050036398288").product,a);
 assert.deepEqual(scan("050036398287").suggestions,[]);
});
test("same label on two items exposes candidates but never resolves a price by preference",()=>{
 const a=p("SIMCODE001"), b=p("OTHER001",100,[],"SIMCODE001");
 const scan=buildAccessoryBarcodeLookup([a,b]), hit=scan("SIMCODE001");
 assert.equal(hit.ambiguous,true);assert.equal(hit.product,undefined);
 assert.deepEqual(hit.suggestions.map(x=>x.product),[a,b]);
});

test("a complete printed model without a store prefix suggests the correct plug and color only",()=>{
 const eu=p("XYZABC-765-EU-TI"), uk=p("XYZABC-765-UK-TI"), other=p("XYZABC-765-EU-BK");
 const scan=buildAccessoryBarcodeLookup([uk,other,eu]);
 const hit=scan("ABC-765-EU-TI");
 assert.equal(hit.product,undefined);
 assert.deepEqual(hit.suggestions.map(row=>row.product),[eu]);
 assert.equal(scan("XYZABC-765-EU-TI").product,eu);
 assert.equal(scan("ABC-765-EU-TI").ambiguous,false);
});

test("a full UPC or EAN embedded in a catalog article resolves across brands including TOR/T0R",()=>{
 const a=p("T0R-8991234567898"), b=p("VND_036000291452"), c=p("XYZ-00012345678905"), demo=p("T0R8991234567898-D");
 const scan=buildAccessoryBarcodeLookup([a,b,c,demo]);
 for(const code of ["8991234567898","08991234567898","TOR8991234567898","TOR-8991234567898"]){
  assert.equal(scan(code).product,a,code);
 }
 for(const code of ["036000291452","0036000291452","00036000291452"])assert.equal(scan(code).product,b,code);
 assert.equal(scan("0012345678905").product,c);
 assert.equal(scan("1234567898").product,undefined);
 assert.equal(scan("N8991234567898Z").product,undefined);
 assert.equal(buildAccessoryBarcodeLookup([a,p("OTHER8991234567898")])("8991234567898").ambiguous,true);
});

test("article or imported UPC works for the whole catalog but different digits alone cannot select a store SKU",()=>{
 const a=p("T0RX00RP129E000999",120000,["8991234567898","036000291452"],"LABEL-23981");
 const scan=buildAccessoryBarcodeLookup([a]);
 assert.equal(scan("TORX00RP129E000999").product,a);
 assert.equal(scan("8991234567898").product,a);
 assert.equal(scan("036000291452").product,a);
 assert.equal(scan("LABEL-23981").product,a);
 assert.equal(scan("8991234567899").product,undefined);
});

test("complete packaging model works for the real brands and prefixes observed on the price list",()=>{
 const rows=[
  ["TORRAS","T0RRIPH1863PBK1","RIPH1863PBK1","TORRASRIPH1863PBK1"],
  ["ZAGG","ZAG702322291","702322291","ZAGG-702322291"],
  ["UAG","UAQ114573114097","114573114097","UAG114573114097"],
  ["JBL","JBL50036407533","050036407533","JBL050036407533","JBL-0050036407533","JBL50036407533"],
  ["MICROPACK","MOKMWC-265-EU-TI","MWC-265-EU-TI","MWC265EUTI"],
  ["ANKER","ANKA2149L23","A2149L23","ANKER-A2149L23"],
  ["UNIQ","UNQ8886950600932","8886950600932","UNIQ8886950600932"],
  ["APPLE","APPMJV74FE/A","MJV74FE/A","APPLE MJV74FE-A"],
  ["SATECHI","SC0ST-QTPM-EA","ST-QTPM-EA","SATECHI ST-QTPM-EA"],
  ["STM","ST1114-191M-01","114-191M-01","STM114191M01"],
  ["SUDIO","SD0V3BLK","V3BLK","SD0V3BLK"]
 ];
 const products=rows.map(([brand,sap],i)=>({...p(sap,100000+i),brand}));
 const scan=buildAccessoryBarcodeLookup(products);
 for(const [i,[,sap,...codes]] of rows.entries()){
  assert.equal(scan(sap).product,products[i],sap);
  for(const code of codes){
   if(code==="V3BLK"){assert.equal(scan(code).product,undefined);assert.equal(scan(code).suggestions[0].product,products[i]);}
   else assert.equal(scan(code).product,products[i],code);
  }
 }
});

test("same model body, variant or conflicting saved association never selects the wrong sale price",()=>{
 const a={...p("ZAG702322291",499000),brand:"ZAGG"},b={...p("UAQ702322291",799000),brand:"UAG"};
 const scan=buildAccessoryBarcodeLookup([a,b]);
 assert.equal(scan("702322291").ambiguous,true);
 assert.equal(scan("702322291").product,undefined);
 assert.equal(scan("ZAGG702322291").product,a);
 assert.equal(scan("UAG702322291").product,b);
 assert.equal(scan("702322292").product,undefined);
 const tor={...p("T0RRIPH1863PBK1"),brand:"TORRAS"};
 const torMax={...p("T0RRIPH1869PBK1"),brand:"TORRAS"};
 assert.equal(buildAccessoryBarcodeLookup([tor,torMax])("RIPH1863PBK1").product,tor);
 assert.equal(buildAccessoryBarcodeLookup([tor,torMax])("RIPH1869PBK1").product,torMax);
 assert.equal(buildAccessoryBarcodeLookup([tor,torMax])("RIPH1865PBK1").product,undefined);
 const uniq={...p("UNQ8886950600932"),brand:"UNIQ"};
 assert.equal(buildAccessoryBarcodeLookup([uniq,a],{"8886950600932":a.sapArticle})("8886950600932").ambiguous,true);
});

test("unrelated UPC numbers never guess a matching model; a new master prefix can work without a release",()=>{
 const a={...p("NEWK8215-A-BK"),brand:"NEW BRAND",brandCode:"NEW",sapDescription:"K8215-A-BK Black"};
 const scan=buildAccessoryBarcodeLookup([a]);
 assert.equal(scan("K8215-A-BK").product,a);
 assert.equal(scan("NEW BRAND K8215-A-BK").product,a);
 assert.equal(scan("1234567890123").product,undefined);
 assert.equal(scan("K8215-A-BL").product,undefined);
 assert.equal(scan("K8215-A-BK Black").suggestions[0].product,a);
});
