import {selectFocusPeriod,focusNeedsArchive} from "@/lib/m238-year-rollover";
import {appleFiscalWeek,normalizeWeekLabel} from "@/lib/m238-week-periods";
import {NextRequest,NextResponse} from "next/server";
import {cleanThirdPartyLabel,thirdPartyVendorName} from "@/lib/m238-third-party";
import {getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";

const ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0",STORE="M238";
const CACHE_TTL=30*1000,cache=new Map<string,{at:number,data:unknown}>();
const s=(v:unknown)=>String(v??"").trim(),up=(v:unknown)=>s(v).toUpperCase();
const n=(v:unknown)=>typeof v==="number"?v:Number(String(v??"").replace(/\./g,"").replace(/,/g,".").replace(/[^0-9.-]/g,""))||0;
const iso=(v:unknown)=>{const x=s(v);if(/^\d{2}-\d{2}-\d{4}$/.test(x)){const[d,m,y]=x.split("-");return`${y}-${m}-${d}`}if(/^\d{4}-\d{2}-\d{2}/.test(x))return x.slice(0,10);if(typeof v==="number")return new Date(Date.UTC(1899,11,30)+v*86400000).toISOString().slice(0,10);return""};
type Tot={qty:number;value:number};type Detail={name:string;article:string;qty:number;value:number};
const SUPPLIERS:Record<string,Array<[string,string,string[]]>>={Hastag:[["KTS","Kate Spade",["KATESPADE","KATE SPADE"]],["MUUM","Mutuall",["MUTUALL","MUTURAL"]],["FLTFT","Flaunt",["FLAUNT"]]],Dino:[["AMN","A.ELEMENTS",["A.ELEMENTS","AELEMENTS"]],["GE4","Gear4",["GEAR4"]],["MOK","MICROPACK",["MICROPACK"]],["MPI","MOPHIE",["MOPHIE"]],["ZAG","ZAAG",["ZAAG","ZAGG"]],["IFG","Ifrog",["IFROG","IFROGZ"]],["VBT","Verbatim",["VERBATIM"]],["AAV","AVANA",["AVANA"]],["INC","INCASE",["INCASE"]],["INP","INCIPIO",["INCIPIO"]],["ITS","ITSKIN",["ITSKIN"]],["RIV","RIVACASE",["RIVACASE"]],["TCA","TUCANO",["TUCANO"]],["UAQ","UAG",["UAG"]],["CRR","Care",["CARE"]]],IGA:[["ADP","ADIDAS",["ADIDAS"]],["ECS","ELEMENCASE",["ELEMENCASE"]],["GSH","GOSH",["GOSH"]],["INT","INTELIAMOR",["INTELIAMOR"]],["LFP","LIFEPROOF",["LIFEPROOF"]],["MDN","Master Dynamic",["MASTER DYNAMIC"]],["NIP","PINIT",["PINIT"]],["OTB","OTTERBOX",["OTTERBOX"]],["RPC","Raptic",["RAPTIC"]],["SD0","Sudio",["SUDIO"]],["ST1","STM",["STM"]],["RSQ","Rollingsquare",["ROLLING SQUARE","ROLLINGSQUARE"]],["ARU","ARC Pulse",["ARC PULSE"]],["RAT","Kratos",["KRATOS"]]],IBacks:[["IBS","Ibacks",["IBACKS"]]],Handal:[["CTU","CASESTUDI",["CASESTUDI"]],["IUV","ILUV",["ILUV"]],["MHO","MACHINO",["MACHINO"]],["UNQ","UNIQ",["UNIQ"]]],Omega:[["LYC","Lycus",["LYCUS"]],["OMZ","Optimuz",["OPTIMUZ"]]],Torras:[["TORRAS","Torras",["TORRAS"]]]};
const fresh=():Tot=>({qty:0,value:0}),add=(t:Tot,q:number,v:number)=>{t.qty+=q;t.value+=v};
const norm=(v:string)=>up(v).replace(/[^A-Z0-9]/g,"");
function matchInSupplier(supplier:string,article:string,brand:string){const a=norm(article),b=norm(brand),rows=SUPPLIERS[supplier]||[];for(const[code,name,aliases]of rows){const cc=norm(code),aliasMatch=!!b&&aliases.some(x=>b===norm(x)||b.includes(norm(x))||norm(x).includes(b)),codeMatch=!!a&&a.startsWith(cc);if(supplier==="Torras"&&(b.includes("TORRAS")||a.startsWith("TORRAS")))return{supplier,code,name};if(codeMatch&&(!b||aliasMatch))return{supplier,code,name};if(aliasMatch)return{supplier,code,name}}return null}
function brandMatch(article:string,brand:string,vendor:string,product:string){
 const recorded=thirdPartyVendorName(vendor), namedBrand=cleanThirdPartyLabel(brand);
 if(norm(recorded)==="APPLE"||norm(namedBrand)==="APPLE")return null;
 // Torras retains its existing standalone group when sold under Hastag.
 const preferred=(recorded==="Hastag"&&norm(namedBrand)==="TORRAS")?"Torras":recorded;
 if(preferred){
  const hit=matchInSupplier(preferred,article,namedBrand);
  if(hit)return hit;
  const name=namedBrand||cleanThirdPartyLabel(product)||article||"Tanpa merek";
  return {supplier:preferred,code:name.toUpperCase(),name};
 }
 // Historical entries without Vendor use only the existing known-brand lookup.
 for(const supplier of Object.keys(SUPPLIERS)){
  const hit=matchInSupplier(supplier,article,namedBrand);
  if(hit)return hit;
 }
 return null;
}
function weekOrder(label:string){const m=label.match(/Week\s*(\d+)\s*Q(\d+)/i);return m?Number(m[2])*100+Number(m[1]):-1}
function monthLabel(p:string){if(!/^\d{4}-\d{2}$/.test(p))return p;const[y,m]=p.split("-").map(Number);return new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(Date.UTC(y,m-1,1)))}
function dateLabel(d:string){if(!d)return"";return new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(`${d}T00:00:00Z`))}
export async function GET(req:NextRequest){const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;if(!email||!key)return NextResponse.json({error:"Google Sheets belum dikonfigurasi"},{status:503});const params=req.nextUrl.searchParams,force=params.get("refresh")==="1",cacheParams=new URLSearchParams(params);cacheParams.delete("refresh");const ck=cacheParams.toString(),hit=cache.get(ck);if(!force&&hit&&Date.now()-hit.at<CACHE_TTL)return NextResponse.json(hit.data,{headers:{"cache-control":"private, max-age=15","x-m238-cache":"HIT"}});try{const archive=focusNeedsArchive(params),[rows,archiveRows=[]]=await (force?getSheetRangesFresh:getSheetRanges)(ID,["'Data Copas'!A2:P50000",...(archive?["'Data Copas Archive 2025'!A2:P32755"]:[])],email,key);const all=[...rows.filter(r=>up(r[15])===STORE&&iso(r[0])>="2026-01-01"),...archiveRows.filter(r=>iso(r[0]).startsWith("2025-")&&(!s(r[15])||up(r[15])===STORE))];const {mode,week,month,from,to,selected,availableWeeks,availableMonths,periodLabel}=selectFocusPeriod(all,params,iso);
const map=new Map<string,Map<string,{code:string;name:string;total:Tot;details:Map<string,Detail>;staff:Map<string,Tot>}>>();for(const r of selected){if(up(r[12])!=="ACCESSORIES")continue;const qty=n(r[7]),value=n(r[8]);if(qty===0&&value===0)continue;const article=s(r[4]),desc=s(r[5]),type=s(r[6]),brand=s(r[10]),vendor=s(r[13]),staff=s(r[2])||"Tanpa Nama",hit=brandMatch(article,brand,vendor,type||desc);if(!hit)continue;if(!map.has(hit.supplier))map.set(hit.supplier,new Map());const brands=map.get(hit.supplier)!,rec=brands.get(hit.code)||{code:hit.code,name:hit.name,total:fresh(),details:new Map<string,Detail>(),staff:new Map<string,Tot>()},keyD=`${article}|${type||desc}`,d=rec.details.get(keyD)||{name:type||desc||article,article,qty:0,value:0};d.qty+=qty;d.value+=value;rec.details.set(keyD,d);add(rec.total,qty,value);const st=rec.staff.get(staff)||fresh();add(st,qty,value);rec.staff.set(staff,st);brands.set(hit.code,rec)}
const names=Object.keys(SUPPLIERS); const additions=[...map.keys()].filter(supplier=>!Object.hasOwn(SUPPLIERS,supplier)).sort((a,b)=>a.localeCompare(b,"id"));
const suppliers=[...names,...additions].map(supplier=>{const brands=[...(map.get(supplier)?.values()||[])].map(r=>({code:r.code,name:r.name,qty:r.total.qty,value:r.total.value,details:[...r.details.values()].sort((a,b)=>b.qty-a.qty),staff:r.staff})),staff=new Map<string,Tot>();for(const b of brands)for(const[name,t]of b.staff){const x=staff.get(name)||fresh();add(x,t.qty,t.value);staff.set(name,x)}return{supplier,qty:brands.reduce((a,b)=>a+b.qty,0),value:brands.reduce((a,b)=>a+b.value,0),brands:brands.map(({staff:_,...rest})=>rest),staff:[...staff.entries()].map(([name,t])=>({name,...t})).sort((a,b)=>b.qty-a.qty)}});const total=suppliers.reduce((a,r)=>({qty:a.qty+r.qty,value:a.value+r.value}),fresh());const payload={mode,periodLabel,week,month,from,to,availableWeeks,availableMonths,thirdParty:{suppliers,total}};cache.set(ck,{at:Date.now(),data:payload});if(cache.size>20){const oldest=[...cache.entries()].sort((a,b)=>a[1].at-b[1].at)[0]?.[0];if(oldest)cache.delete(oldest)}return NextResponse.json(payload,{headers:{"cache-control":"private, max-age=15","x-m238-cache":"MISS"}})}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Gagal membaca Product Fokus 3PP"},{status:500})}}
