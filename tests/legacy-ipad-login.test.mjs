import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const source=fs.readFileSync(new URL('../app/login/login-experience.tsx',import.meta.url),'utf8');

// Use the actual submit handler, avoiding React state updates on autofilled fields.
const ast=ts.createSourceFile('page.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let handler;
function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='login')handler=node.initializer;ts.forEachChild(node,visit);}
visit(ast);
assert.ok(handler);
const code=ts.transpileModule('const login='+handler.getText(ast)+'; return login;', {compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
function setup(nik,password,result={ok:true}){
 const events=[], calls=[];
 const f=new Function('nikRef','passwordRef','loading','success','setLoading','setSuccess','setStatusText','setError','fetch','window','goToDashboard','setWelcome',code);
 const login=f({current:{value:nik}},{current:{value:password}},false,false,v=>events.push(['loading',v]),v=>events.push(['success',v]),v=>events.push(['status',v]),v=>events.push(['error',v]),async (url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return {ok:true,json:async()=>result}}, {setTimeout:(_,delay)=>events.push(["delay",delay])},()=>{},v=>events.push(["welcome",v]));
 return {calls,events,login};
}
test('Safari autofilled inputs submit their real DOM values without React change events', async()=>{
 const s=setup(' 12345 ','fixture-secret');await s.login({preventDefault(){}});
 assert.deepEqual(s.calls,[['/api/auth/login',{nik:'12345',password:'fixture-secret'}]]);
 assert.deepEqual(s.events.at(-2),['status','Welcome back!']);
 assert.deepEqual(s.events.at(-1),['delay',120]);
});
test('empty input is rejected without making a login request',async()=>{
 const s=setup('','');await s.login({preventDefault(){}});
 assert.equal(s.calls.length,0);assert.deepEqual(s.events,[['error','NIK dan password wajib diisi.']]);
});
test('Safari and iPadOS 15.4 explicitly included in build targets',()=>{
 const p=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));
 assert.ok(p.browserslist.includes('safari 15.4'));assert.ok(p.browserslist.includes('ios_saf 15.4'));
 assert.match(source, /<form method="post"/);assert.match(source,/disabled=\{loading \|\| success\}/);
 assert.doesNotMatch(source,/setNik|setPassword/);
});

test("successful personalized login greets the authenticated first name and the daily motivation",async()=>{
 const motivation={day:"2026-12-26",text:"Fixture motivation"};
 const s=setup("12345","fixture-secret",{ok:true,name:"Raka Test",role:"Supervisor",motivation});
 await s.login({preventDefault(){}});
 assert.deepEqual(s.events.at(-2),["welcome",{name:"Raka",role:"Supervisor",motivation}]);
 assert.deepEqual(s.events.at(-1),["delay",2400]);
});
