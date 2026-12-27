import {dailyTargetFromConfig} from "@/lib/daily-target-plan";
import {canShareNetlifyReads,getSheetReadGeneration,getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {NextRequest,NextResponse} from "next/server";
import {GET as originalGET} from "@/app/api/daily-summary-fast/route";
import {aggregateSales,vasKey,saleKind} from "@/lib/m238-sales-sanitize";
import {getCachedSalesSource} from "@/lib/m238-sales-source-cache";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {SF_DAILY_RANGE,validIntradayDate} from "@/lib/m238-sf-intraday-source";
import {dailyTotalsForRange,mergeSummarySfTraffic} from "@/lib/m238-summary-traffic";

const TTL=120_000,STALE_TTL=15*60_000;
const responseCache=new Map<string,{at:number;data:any;generation:string}>();
const pendingSummary=new Map<string,Promise<{body:string;status:number;headers:Headers}>>();
const summaryGeneration=()=>`${getSheetReadGeneration?.("160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0")||0}:${getSheetReadGeneration?.("1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk")||0}`;
const rangeKey=(req:NextRequest)=>`summary:${req.nextUrl.searchParams.get("from")||""}:${req.nextUrl.searchParams.get("to")||""}:${req.nextUrl.searchParams.get("mode")||"range"}:${req.nextUrl.searchParams.get("focus")==="0"?"summary":"focus"}`;
const baseHeaders={"cache-control":"private, max-age=30, stale-while-revalidate=120"};
const outHeaders=(cache:string,started:number)=>({...baseHeaders,"x-m238-cache":cache,"x-m238-total-ms":String(Date.now()-started),"server-timing":`m238;dur=${Date.now()-started}`});

export async function GET(req:NextRequest){
 // Fresh private traffic overlay is not stored in the shared sales cache.
 if(process.env.VERCEL_ENV==="production"&&!process.env.CONTEXT&&req.nextUrl.hostname==="m238-dashboard.vercel.app"){
  if(!verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value))return NextResponse.json({error:"Sesi login berakhir."},{status:401,headers:{"cache-control":"private, no-store"}});
  const from=req.nextUrl.searchParams.get("from")||"",to=req.nextUrl.searchParams.get("to")||"";
  const id=process.env.M238_SF_SPREADSHEET_ID,email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
  const config=!!id&&/^[A-Za-z0-9_-]{20,}$/.test(id)&&id!=="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk"&&!!email&&!!key;
  const validRange=validIntradayDate(from)&&validIntradayDate(to)&&from<=to;
  const dailyPromise=config&&validRange?getSheetRangesFresh(id!,[SF_DAILY_RANGE],email!,key!).then(([rows])=>rows??[]).catch(()=>null):Promise.resolve(null);
  const [base,daily]=await Promise.all([computeSummary(req),dailyPromise]);
  if(!base.ok)return base;
  const payload=await base.json();
  const overlay=mergeSummarySfTraffic(payload,dailyTotalsForRange(daily??[],from,to));
  const headers=new Headers(base.headers);headers.set("cache-control","private, no-store");headers.delete("content-length");
  return NextResponse.json({...overlay,sfTrafficWarning:daily===null?"Total SF Daily belum dapat diperbarui; cek sumber traffic.":undefined},{status:base.status,headers});
 }
 if(!canShareNetlifyReads?.())return computeSummary(req);
 // Share only serialized data/status, never a consumed HTTP Response body.
 const key=rangeKey(req)+":"+summaryGeneration();
 let task=pendingSummary.get(key);
 if(!task){task=(async()=>{const result=await computeSummary(req);return {body:await result.text(),status:result.status,headers:result.headers}})();pendingSummary.set(key,task);}
 try{const result=await task;return new Response(result.body,{status:result.status,headers:result.headers})}
 finally{if(pendingSummary.get(key)===task)pendingSummary.delete(key)}
}

async function computeSummary(req:NextRequest){
 const started=Date.now();
 const force=req.nextUrl.searchParams.get("refresh")==="1";
 const requestedFrom=req.nextUrl.searchParams.get("from")||"",requestedTo=req.nextUrl.searchParams.get("to")||"",mode=req.nextUrl.searchParams.get("mode")||"range";
 const includesArchive2025=requestedFrom<"2026-01-01";
 const focus=req.nextUrl.searchParams.get("focus")==="0"?"summary":"focus";
 const cacheKey=`summary:${requestedFrom}:${requestedTo}:${mode}:${focus}`;
 const generation=summaryGeneration(),saved=responseCache.get(cacheKey),hit=saved?.generation===generation?saved:undefined;
 if(!force&&hit&&Date.now()-hit.at<TTL)return NextResponse.json(hit.data,{headers:outHeaders("HIT",started)});
 const staleOr=(response:Response)=>hit&&generation===summaryGeneration()&&Date.now()-hit.at<STALE_TTL?NextResponse.json({...hit.data,staleWarning:"Sumber data sedang sibuk. Data terakhir terverifikasi untuk periode ini ditampilkan."},{headers:{...outHeaders("STALE",started),"cache-control":"no-store"}}):response;

 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 // The shared fast source only contains the active Data Copas sheet (2026).
 // Historical ranges are already assembled by originalGET from Archive 2025;
 // never replace those totals with the active-sheet cache.
 const sourcePromise=!includesArchive2025&&email&&key?getCachedSalesSource(email,key,force).catch(()=>null):Promise.resolve(null);
 const [original,source]=await Promise.all([originalGET(req),sourcePromise]);
 if(!original.ok)return staleOr(original);
 const data:any=await original.json();
 const from=requestedFrom||data.from,to=requestedTo||data.to;
 if(!includesArchive2025&&email&&key&&!source)return staleOr(NextResponse.json({error:"Data exchange belum dapat diverifikasi. Muat ulang dashboard."},{status:503,headers:{"cache-control":"no-store"}}));
 if(!source||!from||!to){
  if(generation===summaryGeneration())responseCache.set(cacheKey,{at:Date.now(),data,generation});
  return NextResponse.json(data,{headers:outHeaders(includesArchive2025?"ARCHIVE":"BASE",started)});
 }
 try{
  const rows=source.dataCopas.filter(r=>r.date>=from&&r.date<=to);
  const existingByDate=new Map((data.dailyRows||[]).map((r:any)=>[r.date,r]));
  const dates=[...new Set([...rows.map(r=>r.date),...(data.dailyRows||[]).map((r:any)=>r.date)])].filter(Boolean).sort();
  // The original response has already read Config and calculated each daily target.
  // Read Config again only for a date introduced by the adjusted source.
  const missingTarget=dates.some(date=>!existingByDate.has(date));
  const [targetConfig]=missingTarget?await getSheetRanges("160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0",["Config!A1:AG120"],email!,key!):[[]];
  data.dailyRows=dates.map(date=>{
    const prev:any=existingByDate.get(date)||{};const day=rows.filter(r=>r.date===date);const a=aggregateSales(day);
    const vas=(provider:string)=>day.filter(r=>saleKind(r)==="vas"&&vasKey(r)===provider).reduce((x,r)=>({qty:x.qty+r.qty,value:x.value+r.amount}),{qty:0,value:0});
    const q=vas("qoala"),t=vas("telkomsel"),x=vas("xl"),i=vas("indosat");
    const traffic=Number(prev.traffic||0),target=existingByDate.has(date)?Number(prev.target||0):dailyTargetFromConfig(targetConfig,date).amount,cvr=traffic?a.invoices/traffic*100:0;
    return{...prev,date,totalSales:a.amount,target,achievementPct:target?a.amount/target*100:0,transaction:a.invoices,invoice:a.invoices,qty:a.qty,upt:a.upt,atv:a.atv,cvr,breakdown:{device:a.device,accessories:a.accessories,vas:a.vas},lob:{iphoneQty:a.lob.iphone,macbookQty:a.lob.mac,ipadQty:a.lob.ipad,appleWatchQty:a.lob.watch,airpodsQty:a.lob.airpods},vas:{qoalaQty:q.qty,qoalaValue:q.value,telkomselQty:t.qty,telkomselValue:t.value,xlQty:x.qty,xlValue:x.value,indosatQty:i.qty,indosatValue:i.value}};
  });
  const all=aggregateSales(rows),traffic=(data.dailyRows||[]).reduce((a:number,r:any)=>a+Number(r.traffic||0),0),target=mode==="monthly"?Number(data.summary?.target||0):(data.dailyRows||[]).reduce((sum:number,r:any)=>sum+r.target,0),cvr=traffic?all.invoices/traffic*100:0;
  data.summary={...data.summary,totalSales:all.amount,target,achievementPct:target?all.amount/target*100:0,transaction:all.invoices,invoice:all.invoices,qty:all.qty,upt:all.upt,atv:all.atv,traffic,cvr};
  data.breakdown={device:all.device,accessories:all.accessories,vas:all.vas,lob:{iphone:all.lob.iphone,macbook:all.lob.mac,ipad:all.lob.ipad,appleWatch:all.lob.watch,airpods:all.lob.airpods}};
  if(data.lobFocus?.lob){if(data.lobFocus.lob.iphone)data.lobFocus.lob.iphone.achievement=all.lob.iphone;if(data.lobFocus.lob.macbook)data.lobFocus.lob.macbook.achievement=all.lob.mac;if(data.lobFocus.lob.ipad)data.lobFocus.lob.ipad.achievement=all.lob.ipad;if(data.lobFocus.lob.appleWatch)data.lobFocus.lob.appleWatch.achievement=all.lob.watch;}
  data.source="Data Copas • voucher excluded • AirPods fixed • cached";data.generatedAt=new Date().toISOString();
  if(generation===summaryGeneration())responseCache.set(cacheKey,{at:Date.now(),data,generation});
  if(responseCache.size>20){const oldest=[...responseCache.entries()].sort((a,b)=>a[1].at-b[1].at)[0]?.[0];if(oldest)responseCache.delete(oldest)}
  return NextResponse.json(data,{headers:outHeaders("MISS",started)});
 }catch(error){console.warn("M238_DAILY_SUMMARY_ADJUST_ERROR",{from,to,error:error instanceof Error?error.message:"Unknown error"});return staleOr(NextResponse.json({error:"Ringkasan penjualan belum bisa diverifikasi."},{status:503,headers:{"cache-control":"no-store"}}))}
}
