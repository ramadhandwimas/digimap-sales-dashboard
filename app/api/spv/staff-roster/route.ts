import {randomUUID} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {revalidateTag} from "next/cache";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {getSheetRangesFresh,sheetReadRequest,sheetRequestOnce} from "@/lib/google-sheets";
import {clearCachedSalesSource} from "@/lib/m238-sales-source-cache";
import {ROSTER_FIRST,ROSTER_CONFIG_RANGE,ROSTER_HISTORY_RANGE,ROSTER_HISTORY_HEADER,jakartaDay,normalizeRoster,rosterHistory} from "@/lib/m238-roster-history";
import {planRoster,rosterState} from "@/lib/m238-staff-roster";
const ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0",LOCK=238122731;
const json=(d:unknown,status=200)=>NextResponse.json(d,{status,headers:{"cache-control":"private, no-store"}});
type Credentials={email:string;key:string};
async function read({email,key}:Credentials){const [rows=[],dated=[]]=await getSheetRangesFresh(ID,[ROSTER_CONFIG_RANGE,ROSTER_HISTORY_RANGE],email,key);return {rows:normalizeRoster(rows),dated}}
const isSpv=(rows:unknown[][],nik:string)=>rows.some(r=>String(r[0]).trim().toUpperCase()==="M238"&&String(r[1]).trim()===nik&&/\bSPV\b|SUPERVISOR/i.test(String(r[3])));
function env(req:NextRequest){
 const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);if(!session)return {error:"Sesi login berakhir.",status:401} as const;
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;if(!email||!key)return {error:"Google Sheets belum tersedia.",status:503} as const;
 return {session,email,key};
}
const preview=()=>process.env.VERCEL_ENV!=="production";
export async function GET(req:NextRequest){try{
 const c=env(req);if("error"in c)return json({error:c.error},c.status);
 const {rows,dated}=await read(c);if(!isSpv(rows,c.session.nik))return json({error:"Kelola Staff khusus SPV M238."},403);
 if(req.nextUrl.searchParams.get("access")==="1")return json({allowed:true});
 const today=jakartaDay();return json({...rosterState(rows,dated,today),today,preview:preview(),history:rosterHistory(dated).slice(-8).reverse().map(r=>({date:r.effectiveDate,actor:r.actor,operation:r.operation}))});
 }catch{return json({error:"Data staff belum bisa dibaca. Muat ulang."},503)}}
const cell=(v:unknown)=>v===""||v===null?{}:{userEnteredValue:typeof v==="number"?{numberValue:v}:{stringValue:String(v)}};
const update=(sheetId:number,row:number,col:number,values:unknown[])=>({updateCells:{range:{sheetId,startRowIndex:row-1,endRowIndex:row,startColumnIndex:col,endColumnIndex:col+values.length},rows:[{values:values.map(cell)}],fields:"userEnteredValue"}});
export async function POST(req:NextRequest){
 let release:(()=>Promise<unknown>)|undefined;
 try{
  const c=env(req);if("error"in c)return json({error:c.error},c.status);
  if(req.headers.get("origin")&&req.headers.get("origin")!==req.nextUrl.origin)return json({error:"Permintaan tidak diizinkan."},403);
  const body=await req.json().catch(()=>null);
  if(!body||typeof body.revision!=="string"||typeof body.effectiveDate!=="string"||body.confirm!==true)return json({error:"Periksa dan konfirmasi perubahan staff."},400);
  let input=await read(c);if(!isSpv(input.rows,c.session.nik))return json({error:"Kelola Staff khusus SPV M238."},403);
  const makePlan=()=>planRoster(input.rows,input.dated,body.staff,body.revision,body.effectiveDate,jakartaDay());
  let plan;try{plan=makePlan()}catch(e){return json({error:e instanceof Error?e.message:"Data staff tidak valid."},409)}
  // Preview can exercise the full validation flow but never change Config.
  if(preview())return json({ok:true,preview:true,verified:false,message:"Simulasi valid. Config asli tidak diubah."});
  const operation=randomUUID(),batch=(requests:unknown[])=>sheetRequestOnce(ID,":batchUpdate",c.email,c.key,{method:"POST",body:JSON.stringify({requests})});
  const unlock={deleteDeveloperMetadata:{dataFilter:{developerMetadataLookup:{metadataId:LOCK,metadataValue:operation}}}};
  const acquired=await batch([{createDeveloperMetadata:{developerMetadata:{metadataId:LOCK,metadataKey:"m238_roster_lock",metadataValue:operation,location:{spreadsheet:true},visibility:"DOCUMENT"}}}]);
  if(!acquired.ok)return json({error:"Roster sedang diubah. Coba muat ulang."},409);
  release=()=>batch([unlock]);
  input=await read(c);if(!isSpv(input.rows,c.session.nik))return json({error:"Akses SPV sudah berubah."},403);
  try{plan=makePlan()}catch(e){return json({error:e instanceof Error?e.message:"Data berubah."},409)}
  const structure=await sheetReadRequest(ID,"?fields=sheets.properties",c.email,c.key);
  if(!structure.ok)throw Error("Struktur Config belum terverifikasi.");
  const meta=await structure.json(),config=meta.sheets?.find((s:{properties:{title:string}})=>s.properties.title==="Config")?.properties,history=meta.sheets?.find((s:{properties:{title:string}})=>s.properties.title==="Bobot Target M238")?.properties;
  if(!config||!history||history.gridProperties.rowCount<120||history.gridProperties.columnCount<8)throw Error("Struktur roster belum tersedia.");
  const formula=async(range:string)=>{const r=await sheetReadRequest(ID,"/values/"+encodeURIComponent(range)+"?valueRenderOption=FORMULA",c.email,c.key);if(!r.ok)throw Error("Area tujuan belum terverifikasi.");return ((await r.json()).values as unknown[][])||[]};
  const [configCells,historyCells]=await Promise.all([formula("Config!H27:L49"),formula("'Bobot Target M238'!E1:H120")]);
  if(configCells[0]?.map(String).join("|")!=="Store code|Sales ID|Sales Name|Position|%T"||String(configCells[22]?.[0]??"")!=="DEVICE")throw Error("Struktur Config berubah. Tidak ada data diubah.");
  for(let i=0;i<plan.before.length;i++){const cells=configCells[i+1]||[];if(cells.some(v=>typeof v==="string"&&v.startsWith("=")))throw Error("Baris staff berisi formula. Tidak diubah.");if(plan.before[i].some((v,j)=>String(v??"")!==String(cells[j]??"")))throw Error("Config berubah saat penyimpanan. Muat ulang sebelum mencoba lagi.")}
  const head=historyCells[0]||[],headerEmpty=head.every(v=>String(v??"").trim()==="");
  if(!headerEmpty&&head.map(String).join("|")!==ROSTER_HISTORY_HEADER.join("|"))throw Error("Area riwayat staff sudah dipakai. Tidak ada data diubah.");
  const auditRow=Math.max(2,historyCells.length+1);if(auditRow>120)throw Error("Kapasitas riwayat staff penuh. Hubungi SPV.");
  // Read-only preview and stale/config-formula checks precede one atomic write.
  const requests:unknown[]=plan.changed.map(row=>update(config.sheetId,row,7,plan.after[row-ROSTER_FIRST]));
  if(headerEmpty)requests.push(update(history.sheetId,1,4,ROSTER_HISTORY_HEADER));
  requests.push(update(history.sheetId,auditRow,4,[body.effectiveDate,operation,c.session.nik+" · "+c.session.name,JSON.stringify({before:plan.before,after:plan.after})]),unlock);
  const verify=async()=>{try{const v=await read(c);return rosterState(v.rows,v.dated,body.effectiveDate).revision===plan.revision&&rosterHistory(v.dated).some(r=>r.operation===operation)}catch{return false}};
  const cleanup=release;release=undefined;let response:Response|undefined;try{response=await batch(requests)}catch{}
  if(response&&!response.ok&&response.status<500&&response.status!==408){release=cleanup;return json({error:"Google Sheets menolak penyimpanan. Tidak ada perubahan."},503)}
  if(!await verify())return json({error:"Penyimpanan belum terverifikasi. Muat ulang Config sebelum mencoba lagi."},503);
  clearCachedSalesSource();revalidateTag("m238-login-config",{expire:0});
  return json({ok:true,verified:true,message:"Roster dan riwayat mutasi tersimpan serta terverifikasi."});
 }catch(e){return json({error:e instanceof Error?e.message:"Penyimpanan roster gagal."},503)}finally{if(release)await release().catch(()=>{})}
}
