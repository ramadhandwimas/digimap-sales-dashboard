import {dailyTargetFromConfig,withDatedTargetRange,withM238DatedRoster,useDatedTargetWeights} from "@/lib/daily-target-plan";
import {buildTargetRecovery} from "@/lib/target-recovery";
import {NextRequest,NextResponse} from "next/server";
import {getSheetRanges,getSheetRangesFresh,getSheetReadGeneration} from "@/lib/google-sheets";
import {getCachedSalesSource} from "@/lib/m238-sales-source-cache";
import {parseSalesRow,vasKey,type SalesRow} from "@/lib/m238-sales-sanitize";
import {buildOverviewCategoryGroups} from "@/lib/m238-category-products";
import {validOverviewPeriod,overviewNeedsArchive,overviewLiveDate} from "@/lib/m238-overview-period";

import {buildOverviewComparison,parseComparison,compareQuery,previousCalendarDate} from "@/lib/m238-overview-comparison";
import {SF_DAILY_RANGE,parseSfDailyTotal} from "@/lib/m238-sf-intraday-source";

import {SPW_MASTER_ID as MASTER_ID} from "@/lib/spw-store";
const ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const STORE="M238";
const OVERVIEW_CACHE_TTL=90*1000;
const overviewCache=new Map<string,{at:number;data:unknown}>();
function cachedOverview(key:string){const hit=overviewCache.get(key);if(hit&&Date.now()-hit.at<OVERVIEW_CACHE_TTL)return hit.data;overviewCache.delete(key)}
function saveOverview(key:string,data:unknown){overviewCache.set(key,{at:Date.now(),data});if(overviewCache.size>30){const oldest=[...overviewCache.entries()].sort((a,b)=>a[1].at-b[1].at)[0]?.[0];if(oldest)overviewCache.delete(oldest)}return data}
const n=(v:unknown)=>typeof v==="number"?v:Number(String(v??"").replace(/[^0-9.-]/g,""))||0;
const s=(v:unknown)=>String(v??"").trim();
const up=(v:unknown)=>s(v).toUpperCase();
function iso(v:unknown){if(typeof v==="number")return new Date(Date.UTC(1899,11,30)+v*86400000).toISOString().slice(0,10);const x=s(v);if(/^\d{4}-\d{2}-\d{2}/.test(x))return x.slice(0,10);const m=x.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);return m?`${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`:""}
function jakartaToday(){return new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date())}
function jakartaDateOf(value:string){return new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date(value))}
function validDate(v:string){return /^20\d{2}-\d{2}-\d{2}$/.test(v)}
function weekday(date:string){return new Intl.DateTimeFormat("id-ID",{weekday:"long",timeZone:"Asia/Jakarta"}).format(new Date(`${date}T00:00:00Z`)).toLowerCase()}
function monthLabel(period:string){return new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(`${period}-01T00:00:00Z`))}
function valid(r:unknown[]){return up(r[12])!=="VOUCHER"&&!up(r[5]).includes("VOUCHER")}
function rowText(r:unknown[]){return `${up(r[6])} ${up(r[9])} ${up(r[5])}`}
function kind(r:unknown[]){const scheme=up(r[12]),text=rowText(r);if(scheme==="VAS")return"vas";if(scheme==="ACCESSORIES")return"accessories";if(scheme==="DEVICES")return"device";if(/IPHONE|IPAD|MAC|APPLE WATCH|AIRPODS/.test(text))return"device";return"other"}
function deviceLob(r:unknown[]){const text=rowText(r);if(text.includes("IPHONE"))return"iPhone";if(text.includes("IPAD"))return"iPad";if(text.includes("MAC"))return"Mac";if(text.includes("APPLE WATCH")||/\bWATCH\b/.test(text))return"Apple Watch";if(text.includes("AIRPODS"))return"AirPods";return"Other Device"}
function scoped(rows:unknown[][],period?:string){return rows.filter(r=>{const d=iso(r[0]);if(!d||!valid(r))return false;if(period&&!d.startsWith(period))return false;return up(r[15])===STORE})}
function archiveScoped(rows:unknown[][]){const hasStore=rows.some(r=>up(r[15])===STORE);return rows.filter(r=>{const d=iso(r[0]);if(!d||!d.startsWith("2025-")||!valid(r))return false;return hasStore?up(r[15])===STORE:true})}
function sumByKind(rows:unknown[][],k:string){return rows.filter(r=>kind(r)===k).reduce((a,r)=>a+n(r[8]),0)}
function sumAmount(rows:unknown[][]){return rows.reduce((a,r)=>a+n(r[8]),0)}
function sumQty(rows:unknown[][]){return rows.reduce((a,r)=>a+n(r[7]),0)}
function rawRow(r:SalesRow):unknown[]{return[r.date,r.id,r.name,r.invoice,r.article,r.description,r.type,r.qty,r.amount,r.category,r.brand,r.core,r.scheme,r.vendor,"",r.store,r.key||""]}

export async function GET(req:NextRequest){
 const period=req.nextUrl.searchParams.get("period")||jakartaToday().slice(0,7),from=req.nextUrl.searchParams.get("from")||"",to=req.nextUrl.searchParams.get("to")||"",rangeLabel=req.nextUrl.searchParams.get("label")||"",lite=req.nextUrl.searchParams.get("lite")==="1",force=req.nextUrl.searchParams.get("refresh")==="1";
 const filter=parseComparison(period,req.nextUrl.searchParams);
 if(!filter)return NextResponse.json({error:"Tahun atau periode compare tidak valid"},{status:400});
 const rangeMode=validDate(from)&&validDate(to)&&from<=to,cacheKey=[STORE,period,from,to,rangeLabel,lite?"lite":"full",lite?"":compareQuery(filter),jakartaToday(),getSheetReadGeneration(ID)].join("|"),hit=force?undefined:cachedOverview(cacheKey);
 if(hit)return NextResponse.json(hit,{headers:{"cache-control":"private, max-age=60, stale-while-revalidate=120","x-m238-cache":"HIT"}});

 if(!validOverviewPeriod(period))return NextResponse.json({error:"Period harus format YYYY-MM mulai 2025"},{status:400});
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return NextResponse.json({error:"Google Sheets belum dikonfigurasi"},{status:503});
 try{
  const needsArchive=overviewNeedsArchive(true,period,rangeMode?from:undefined)||(!lite&&filter.previous===2025),sheetRanges=needsArchive?["'Data Copas Archive 2025'!A2:S32755","Config!A1:AZ120"]:["Config!A1:AZ120"];
  const [fetched,source]=await Promise.all([(force?getSheetRangesFresh:getSheetRanges)(ID,withDatedTargetRange(sheetRanges,rangeMode?to:period),email,key),getCachedSalesSource(email,key,force)]);
  const rows2025=needsArchive?(fetched[0]||[]):[],config=(needsArchive?fetched[1]:fetched[0])||[];
  const liveRows=source.dataCopas.filter(row=>overviewLiveDate(row.date)).map(rawRow);
  const currentRows=scoped(liveRows),archiveRows=archiveScoped(rows2025),selectedSource=period.startsWith("2025-")?archiveRows:currentRows;
  const periodRows=rangeMode?[...archiveRows,...currentRows].filter(r=>{const d=iso(r[0]);return d>=from&&d<=to}):selectedSource.filter(r=>iso(r[0]).startsWith(period));
  const label=monthLabel(period).toLowerCase(),targetRow=(config||[]).find(r=>s(r[16]).toLowerCase()===label);
  const rangeDates=rangeMode?Array.from({length:Math.floor((Date.parse(to)-Date.parse(from))/86400000)+1},(_,i)=>new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10)):[];
  const targetAmountByMonth=new Map<string,number>();
  const rangeTarget=rangeDates.reduce((sum,date)=>{const d=dailyTargetFromConfig(config,date),month=date.slice(0,7);targetAmountByMonth.set(month,(targetAmountByMonth.get(month)||0)+d.amount);return{amount:sum.amount+d.amount,device:sum.device+d.device,accessories:sum.accessories+d.accessories,vas:sum.vas+d.vas}},{amount:0,device:0,accessories:0,vas:0});
  const target=rangeMode?rangeTarget:{amount:n(targetRow?.[17]),device:n(targetRow?.[18]),accessories:n(targetRow?.[19]),vas:n(targetRow?.[20])};
  const dated=useDatedTargetWeights(rangeMode?to:period)?fetched[sheetRanges.length]||[]:[];
  const roster=config.slice(27,55),shares=(month:string)=>new Map(withM238DatedRoster(roster,dated,month).filter(r=>s(r[8])).map(r=>[s(r[8]),Math.max(0,n(r[11]))]));
  const shareById=shares(period),rangeShares=new Map<string,{amount:number;byId:Map<string,number>}>();
  if(rangeMode&&dated.length)for(const [month,amount] of targetAmountByMonth)rangeShares.set(month,{amount,byId:shares(month)});
  const targetForStaff=(id:string)=>rangeShares.size?[...rangeShares.values()].reduce((sum,r)=>sum+r.amount*(r.byId.get(id)||0),0):target.amount*(shareById.get(id)||0);
  const byStaff=new Map<string,unknown[][]>();for(const r of periodRows){const id=s(r[1]);if(!id)continue;const arr=byStaff.get(id)||[];arr.push(r);byStaff.set(id,arr)}
  const staff=[...byStaff.entries()].map(([id,rr])=>{const names=rr.map(r=>s(r[2])).filter(Boolean),name=names.at(-1)||id,invoices=new Set(rr.map(r=>s(r[3])).filter(Boolean)),qty=sumQty(rr),amount=sumAmount(rr),device=sumByKind(rr,"device"),accessories=sumByKind(rr,"accessories"),vas=sumByKind(rr,"vas"),staffTarget=targetForStaff(id),achievement=staffTarget?amount/staffTarget*100:null,lob={iphone:0,mac:0,ipad:0,watch:0,airpods:0};for(const row of rr){if(kind(row)!=="device")continue;const q=n(row[7]),dl=deviceLob(row);if(dl==="iPhone")lob.iphone+=q;else if(dl==="Mac")lob.mac+=q;else if(dl==="iPad")lob.ipad+=q;else if(dl==="Apple Watch")lob.watch+=q;else if(dl==="AirPods")lob.airpods+=q}let status="Productive";if(achievement!==null)status=achievement>=100?"Productive":achievement>=80?"Need Push":"Low Activity";return{id,name,amount,device,accessories,vas,qty,invoices:invoices.size,upt:invoices.size?qty/invoices.size:0,atv:invoices.size?amount/invoices.size:0,target:staffTarget,achievement,gap:staffTarget?Math.max(0,staffTarget-amount):0,status,lob}}).sort((a,b)=>b.amount-a.amount);
  const invoices=new Set(periodRows.map(r=>s(r[3])).filter(Boolean)),qty=sumQty(periodRows),amount=sumAmount(periodRows),device=sumByKind(periodRows,"device"),accessories=sumByKind(periodRows,"accessories"),vas=sumByKind(periodRows,"vas");
  const dates=[...new Set(periodRows.map(r=>iso(r[0])).filter(Boolean))].sort(),daily=dates.map(date=>({date,amount:sumAmount(periodRows.filter(r=>iso(r[0])===date))}));
  const today=jakartaToday(),current=today.slice(0,7),dim=new Date(Number(period.slice(0,4)),Number(period.slice(5,7)),0).getDate(),elapsed=rangeMode?rangeDates.length:(period<current?dim:period>current?0:Math.min(Number(today.slice(8,10)),dim)),pace=rangeMode?100:(dim?elapsed/dim*100:0),achievement=target.amount?amount/target.amount*100:0,gap=Math.max(0,target.amount-amount),status=target.amount?(achievement>=100?"Achieve":rangeMode?"Need Push":achievement>=pace?"On Track":"Need Push"):"Target belum ada";
  const projectionFactor=rangeMode?1:(elapsed>0?dim/elapsed:0);
  const estimate={amount:rangeMode?amount:period<current?amount:period>current?0:amount*projectionFactor,device:rangeMode?device:period<current?device:period>current?0:device*projectionFactor,accessories:rangeMode?accessories:period<current?accessories:period>current?0:accessories*projectionFactor,vas:rangeMode?vas:period<current?vas:period>current?0:vas*projectionFactor};
  const pointDevice=Math.min(target.device?device/target.device*60:0,60),pointAccessories=Math.min(target.accessories?accessories/target.accessories*30:0,30),pointVas=Math.min(target.vas?vas/target.vas*10:0,10),point={total:pointDevice+pointAccessories+pointVas,device:pointDevice,accessories:pointAccessories,vas:pointVas};
  const categoryDetails=Object.fromEntries(["device","accessories","vas"].map(category=>{
   const selected=periodRows.filter(r=>kind(r)===category);
   const items=buildOverviewCategoryGroups(selected,row=>{
    const provider=category==="vas"?vasKey(parseSalesRow(row)):"";
    return category==="device"?deviceLob(row):category==="accessories"?(s(row[6])||s(row[9])||"Accessories lainnya"):provider==="qoala"?"Qoala":provider==="telkomsel"?"Telkomsel":provider==="indosat"?"Indosat":provider==="xl"?"XL":"VAS lainnya";
   },n,category==="vas"?["Qoala","Telkomsel","XL","Indosat"]:[]);
   return [category,{qty:sumQty(selected),invoices:new Set(selected.map(r=>s(r[3])).filter(Boolean)).size,items}];
  }));
  const base={period,label:rangeMode?(rangeLabel||`${from} – ${to}`):monthLabel(period),target,categoryDetails,summary:{amount,device,accessories,vas,invoices:invoices.size,qty,upt:invoices.size?qty/invoices.size:0,atv:invoices.size?amount/invoices.size:0,achievement,gap,pace,status,estimate,point},staff,daily,team:{total:staff.length,productive:staff.filter(x=>x.status==="Productive").length,needPush:staff.filter(x=>x.status!=="Productive").length,totalTransactions:invoices.size,avgUpt:invoices.size?qty/invoices.size:0,avgAtv:invoices.size?amount/invoices.size:0}};
  const targetRecovery=period===current?buildTargetRecovery(config,source.dataCopas,today):undefined;
  Object.assign(base,{targetRecovery,homeDataStatus:{snapshotAt:Number.isFinite(source.at)?new Date(source.at).toISOString():null,spwDate:source.normalizedSpwDate||null,cutoffDate:currentRows.map(r=>iso(r[0])).filter(d=>d<=today).sort().at(-1)||null}});
  if(lite)return NextResponse.json(saveOverview(cacheKey,base),{headers:{"cache-control":"private, max-age=60, stale-while-revalidate=120","x-m238-cache":"MISS"}});
  const traffic=new Map<string,number>();
  // Traffic is a separate source. An unavailable read must not fail the sales overview or become a fabricated zero.
  const [trafficRows]=await (force?getSheetRangesFresh:getSheetRanges)(MASTER_ID,["'Traffic'!A2:B"],email,key).catch(()=>[[]]);
  for(const row of trafficRows||[]){const date=iso(row[0]),value=row[1];if(date&&s(value)!==""&&/^[0-9]+$/.test(s(value).replace(/[.,]/g,""))){const count=typeof value==="number"?value:Number(s(value).replace(/[.,]/g,""));if(Number.isSafeInteger(count)&&count>=0)traffic.set(date,count)}}
  const sfId=process.env.M238_SF_SPREADSHEET_ID;
  if(process.env.VERCEL_ENV==="production"&&sfId&&sfId!==MASTER_ID&&/^[A-Za-z0-9_-]{20,}$/.test(sfId)){
   // Only finalized historical snapshots (not intraday Today observations) are eligible for YTD.
   const [sfRows]=await (force?getSheetRangesFresh:getSheetRanges)(sfId,[SF_DAILY_RANGE],email,key).catch(()=>[[]]);
   const closed=previousCalendarDate(today);
   const dates=new Set((sfRows??[]).slice(1).map(row=>s(row[0])).filter(date=>date<=closed&&!traffic.has(date)));
   for(const date of dates){const verified=parseSfDailyTotal(sfRows??[],date);if(verified&&/^yesterday(?:\b|\s)/i.test(verified.sourcePeriod)&&verified.capturedAt&&jakartaDateOf(verified.capturedAt)>date)traffic.set(date,verified.traffic)}
  }
  const sales=[...archiveRows,...currentRows].map(row=>({date:iso(row[0]),amount:n(row[8]),qty:n(row[7]),invoice:s(row[3]),kind:kind(row),lob:deviceLob(row)}));
  const payload={...base,...buildOverviewComparison(sales,filter,today,config,traffic)};
  return NextResponse.json(saveOverview(cacheKey,payload),{headers:{"cache-control":"private, max-age=60, stale-while-revalidate=120","x-m238-cache":"MISS"}})
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Gagal membaca Overview"},{status:500})}
}
