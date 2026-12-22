import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import zxing from "@zxing/library";
const mod={exports:{}};
new Function("module","exports",ts.transpileModule(fs.readFileSync(new URL("../lib/accessory-pos-scan.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {posScanCrop,createPosFrameGate,createPosKeyboardBuffer}=mod.exports;

test("390px iPhone and landscape guides crop centered visible source pixels, never a full video",()=>{
 for(const [vw,vh,w,h] of [[1280,720,362,242],[720,1280,346,182],[1280,720,400,150]]){
  const c=posScanCrop(vw,vh,w,h),scale=Math.max(w/vw,h/vh);
  assert.ok(Math.abs(c.width*scale-w*.86)<3);
  assert.ok(Math.abs(c.height*scale-h*.58)<3);
  assert.ok(Math.abs(c.x+c.width/2-vw/2)<1);
  assert.ok(Math.abs(c.y+c.height/2-vh/2)<1);
 }
 assert.equal(posScanCrop(0,720,362,242),null);
});

test("next product reads without a reset; one held barcode does not spam results",()=>{
 const gate=createPosFrameGate();
 assert.equal(gate.accept("050036398282",1000),true);
 for(let t=1120;t<3000;t+=120)assert.equal(gate.accept("050036398282",t),false);
 assert.equal(gate.accept("8998075699040",3100),true);
 assert.equal(gate.accept("8998075699040",3300),false);
 assert.equal(gate.accept("8998075699040",4200),true);
});

test("wedge scans auto-submit on Enter/Tab but normal slow typing doesn't masquerade as a scan",()=>{
 const keys=createPosKeyboardBuffer();
 const input="050036398282";
 for(const [i,k] of [...input].entries())assert.equal(keys.push(k,3000+18*i),"");
 assert.equal(keys.push("Enter",3240),input);
 for(const [i,k] of [..."JBL50036398282"].entries())keys.push(k,4000+12*i);
 assert.equal(keys.push("Tab",4200),"JBL50036398282");
 for(const [i,k] of [...input].entries())keys.push(k,6000+165*i);
 assert.equal(keys.push("Enter",7850),"");
});

test("ZXing decodes actual EAN bars inside the iPhone guide, ignoring an off-guide barcode",()=>{
 const {MultiFormatOneDReader,DecodeHintType,BarcodeFormat,BinaryBitmap,HybridBinarizer,RGBLuminanceSource}=zxing;
 const vw=1280,vh=720,c=posScanCrop(vw,vh,362,242),img=new Uint8ClampedArray(vw*vh).fill(255);
 const l=["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
 const g=l.map(s=>[...s].reverse().map(x=>x==="0"?"1":"0").join(""));
 const r=l.map(s=>s.replace(/./g,x=>x==="0"?"1":"0"));
 const parity=["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];
 const write=(code,y)=>{
  const bits="101"+[...code.slice(1,7)].map((n,i)=>(parity[+code[0]][i]==="L"?l:g)[+n]).join("")+"01010"+[...code.slice(7)].map(n=>r[+n]).join("")+"101";
  for(let i=0;i<bits.length;i++)if(bits[i]==="1")for(let row=y;row<y+75;row++)img.fill(0,row*vw+450+i*4,row*vw+454+i*4);
 };
 write("0050036398282",Math.round(vh/2-38));write("8998075699040",50);
 const crop=new Uint8ClampedArray(c.width*c.height);
 for(let y=0;y<c.height;y++)crop.set(img.subarray((c.y+y)*vw+c.x,(c.y+y)*vw+c.x+c.width),y*c.width);
 const hints=new Map([[DecodeHintType.POSSIBLE_FORMATS,[BarcodeFormat.EAN_13,BarcodeFormat.UPC_A]],[DecodeHintType.TRY_HARDER,true]]);
 const result=new MultiFormatOneDReader(hints).decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(crop,c.width,c.height))),hints);
 assert.ok(["050036398282","0050036398282"].includes(result.getText()));
});
