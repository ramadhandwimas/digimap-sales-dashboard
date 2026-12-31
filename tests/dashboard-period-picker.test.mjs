import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
const req=createRequire(import.meta.url);
const ts=req("typescript"),React=req("react"),{renderToStaticMarkup}=req("react-dom/server");
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cache=new Map();
function compile(filename){
 if(cache.has(filename))return cache.get(filename).exports;
 const file=path.join(root,filename),m={exports:{}};cache.set(filename,m);
 const js=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const resolve=name=>{if(!name.startsWith("."))return req(name);const base=path.resolve(path.dirname(file),name);const found=[base,base+".ts",base+".tsx"].find(x=>fs.existsSync(x));return compile(path.relative(root,found))};
 Function("require","exports","module",js)(resolve,m.exports,m);return m.exports
}
const Picker=compile("components/dashboard-period-picker.tsx").default;
const css=fs.readFileSync(path.join(root,"app/mobile-dashboard.css"),"utf8");
const base={period:"2026-12",range:null,today:"2026-12-31",recordedWeeks:[],weekState:"ready",loadWeeks:async()=>{},onClose:()=>{},onApply:()=>{}};
test("all four modes attach Apply to the real dialog footer outside scrolling content",()=>{
 for(const mode of ["daily","week","month","range"]){
  const html=renderToStaticMarkup(React.createElement(Picker,{...base,mode,range:mode==="week"?{from:"2026-12-27",to:"2027-01-02"}:null}));
  const sc=html.indexOf('class="m238m-sheet-scroll"'),foot=html.indexOf('class="m238m-sheet-footer"'),apply=html.indexOf('class="m238m-primary m238m-period-apply-button"');
  assert.ok(sc>=0&&sc<foot&&foot<apply,mode);
  assert.match(html,/role="dialog" aria-modal="true" aria-label="Pilih Periode"/);
  assert.match(html,/<\/div><\/div><div class="m238m-sheet-footer"><button/);
  assert.equal((html.match(/>Terapkan<\/button>/g)||[]).length,1);
  assert.match(html,mode==="week"?/Week 13 Q2/:mode==="month"?/>Des<\/button>/:mode==="range"?/Sampai tanggal/:/Tanggal/);
 }
});
test("period CSS isolates scroll and footer, removes sticky overlay and legacy blank padding",()=>{
 assert.match(css,/\.m238m-sheet\.m238m-period-dialog\{[^}]*height:auto!important;[^}]*max-height:min\(88dvh,820px\)!important/);
 assert.match(css,/\.m238m-period-dialog>\.m238m-sheet-scroll\{[^}]*min-height:0!important;[^}]*overflow-y:auto!important;[^}]*padding:0 0 8px!important/);
 assert.match(css,/\.m238m-period-dialog>\.m238m-sheet-footer\{position:relative;flex:0 0 auto/);
 assert.doesNotMatch(css,/\.m238m-period-apply\{position:sticky/);
});
