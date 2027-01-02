import {dailyTargetFromConfig,withDatedTargetRange,withM238DatedRoster,useDatedTargetWeights} from "@/lib/daily-target-plan";
import {buildTargetRecovery} from "@/lib/target-recovery";
import {NextRequest,NextResponse} from "next/server";
import {getSheetRanges,getSheetRangesFresh,getSheetReadGeneration} from "@/lib/google-sheets";
import {getCachedSalesSource} from "@/lib/m238-sales-source-cache";
import {parseSalesRow,vasKey,type SalesRow} from "@/lib/m238-sales-sanitize";
import {buildOverviewCategoryGroups} from "@/lib/m238-category-products";
import {validOverviewPeriod,overviewNeedsArchive,overviewLiveDate,overviewCompareThroughMonth} from "@/lib/m238-overview-period";

const ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const STORE="M238";
const DEVICE_LOBS=["iPhone","iPad","Mac","Apple Watch","AirPods"] as const;
const OVERVIEW_CACHE_TTL=90*1000;
const overviewCache=new Map<string,{at:number;data:unknown}>();
function cachedOverview(key:string){const hit=overviewCache.get(key);if(hit&&Date.now()-hit.at<OVERVIEW_CACHE_TTL)return hit.data;overviewCache.delete(key)}
function saveOverview(key:string,data:unknown){overviewCache.set(key,{at:Date.now(),data});if(overviewCache.size>30){const oldest=[...overviewCache.entries()].sort((a,b)=>a[1].at-b[1].at)[0]?.[0];if(oldest)overviewCache.delete(oldest)}return data}
const n=(v:unknown)=>typeof v==="number"?v:Number(String(v??"").replace(/[^0-9.-]/g,""))||0;
const s=(v:unknown)=>String(v??"").trim();
const up=(v:unknown)=>s(v).toUpperCase();
function iso(v:unknown){if(typeof v==="number")return new Date(Date.UTC(1899,11,30)+v*86400000).toISOString().slice(0,10);const x=s(v);if(/^\d{4}-\d{2}-\d{2}/.test(x))return x.slice(0,10);const m=x.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);return m?`${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`:""}
function jakartaToday(){return new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date())}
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
function monthSeries(rows:unknown[][],year:number){return Array.from({length:12},(_,i)=>{const period=`${year}-${String(i+1).padStart(2,"0")}`,rr=rows.filter(r=>iso(r[0]).startsWith(period)),devices=rr.filter(r=>kind(r)==="device"),lobs:Record<string,{amount:number;qty:number}>={};for(const lob of DEVICE_LOBS)lobs[lob]={amount:0,qty:0};lobs["Other Device"]={amount:0,qty:0};for(const r of devices){const lob=deviceLob(r),cur=lobs[lob]||{amount:0,qty:0};lobs[lob]={amount:cur.amount+n(r[8]),qty:cur.qty+n(r[7])}}return{period,amount:sumAmount(rr),qty:sumQty(rr),device:sumAmount(devices),deviceQty:sumQty(devices),lobs}})}
function rawRow(r:SalesRow):unknown[]{return[r.date,r.id,r.name,r.invoice,r.article,r.description,r.type,r.qty,r.amount,r.category,r.brand,r.core,r.scheme,r.vendor,"",r.store,r.key||""]}

export async function GET(req:NextRequest){
 const period=req.nextUrl.searchParams.get("period")||jakartaToday().slice(0,7),from=req.nextUrl.searchParams.get("from")||"",to=req.nextUrl.searchParams.get("to")||"",rangeLabel=req.nextUrl.searchParams.get("label")||"",lite=req.nextUrl.searchParams.get("lite")==="1",force=req.nextUrl.searchParams.get("refresh")==="1";
 const compareYear=Math.max(2026,Number(period.slice(0,4))||2026);
 const rangeMode=validDate(from)&&validDate(to)&&from<=to,cacheKey=[STORE,period,from,to,rangeLabel,lite?"lite":"full",getSheetReadGeneration(ID)].join("|"),hit=force?undefined:cachedOverview(cacheKey);
 if(hit)return NextResponse.json(hit,{headers:{"cache-control":"private, max-age=60, stale-while-revalidate=120","x-m238-cache":"HIT"}});

 if(!validOverviewPeriod(period))return NextResponse.json({error:"Period harus format YYYY-MM mulai 2025"},{status:400});
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return NextResponse.json({error:"Google Sheets belum dikonfigurasi"},{status:503});
 try{
  const needsArchive=overviewNeedsArchive(lite,period,rangeMode?from:undefined),sheetRanges=needsArchive?["'Data Copas Archive 2025'!A2:S32755","Config!A1:AZ120"]:["Config!A1:AZ120"];
  const [fetched,source]=await Promise.all([(force?getSheetRangesFresh:getSheetRanges)(ID,withDatedTargetRange(sheetRanges,rangeMode?to:period),email,key),getCachedSalesSource(email,key,force)]);
  const rows2025=needsArchive?(fetched[0]||[]):[],config=(needsArchive?fetched[1]:fetched[0])||[];
  const liveRows=source.dataCopas.filter(row=>overviewLiveDate(row.date)).map(rawRow);
  const currentRows=scoped(liveRows),archiveRows=archiveScoped(rows2025),selectedSource=period.startsWith("2025-")?archiveRows:currentRows;
  const periodRows=rangeMode?[...archiveRows,...currentRows].filter(r=>{const d=iso(r[0]);return d>=from&&d<=to}):selectedSource.filter(r=>iso(r[0]).startsWith(period)),all2026=lite?[]:currentRows,all2025=lite?[]:archiveRows;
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
  const previousYear=compareYear-1,series2025=monthSeries(previousYear===2025?all2025:all2026,previousYear),series2026=monthSeries(all2026,compareYear),currentMonth=overviewCompareThroughMonth(today,compareYear);
  const compare=series2025.map((x,i)=>{const y=series2026[i],started=i+1<=currentMonth||y.amount>0,diff=started?y.amount-x.amount:null,growth=started&&x.amount?((y.amount-x.amount)/x.amount)*100:null,qtyDiff=started?y.qty-x.qty:null,qtyGrowth=started&&x.qty?((y.qty-x.qty)/x.qty)*100:null,deviceDiff=started?y.device-x.device:null,deviceGrowth=started&&x.device?((y.device-x.device)/x.device)*100:null,deviceQtyDiff=started?y.deviceQty-x.deviceQty:null,deviceQtyGrowth=started&&x.deviceQty?((y.deviceQty-x.deviceQty)/x.deviceQty)*100:null;const lobs=Object.keys({...x.lobs,...y.lobs}).map(lob=>{const a=x.lobs[lob]||{amount:0,qty:0},b=y.lobs[lob]||{amount:0,qty:0},amount2026=started?b.amount:null,qty2026=started?b.qty:null,lobDiff=started?(amount2026||0)-a.amount:null,lobGrowth=started&&a.amount?(((amount2026||0)-a.amount)/a.amount)*100:null,lobQtyDiff=started?(qty2026||0)-a.qty:null,lobQtyGrowth=started&&a.qty?(((qty2026||0)-a.qty)/a.qty)*100:null;return{lob,amount2025:a.amount,amount2026,qty2025:a.qty,qty2026,diff:lobDiff,growth:lobGrowth,qtyDiff:lobQtyDiff,qtyGrowth:lobQtyGrowth}});return{month:i+1,period2025:x.period,period2026:y.period,amount2025:x.amount,amount2026:started?y.amount:null,qty2025:x.qty,qty2026:started?y.qty:null,diff,growth,qtyDiff,qtyGrowth,device2025:x.device,device2026:started?y.device:null,deviceQty2025:x.deviceQty,deviceQty2026:started?y.deviceQty:null,deviceDiff,deviceGrowth,deviceQtyDiff,deviceQtyGrowth,lobs,started}});
  const ytdRows=compare.filter(x=>x.month<=currentMonth),sum=(key:string)=>ytdRows.reduce((a,x)=>a+Number((x as unknown as Record<string,unknown>)[key]||0),0),ytd2025=sum("amount2025"),ytd2026=sum("amount2026"),ytdQty2025=sum("qty2025"),ytdQty2026=sum("qty2026"),ytdDevice2025=sum("device2025"),ytdDevice2026=sum("device2026"),ytdDeviceQty2025=sum("deviceQty2025"),ytdDeviceQty2026=sum("deviceQty2026");
  const ytdLobs=DEVICE_LOBS.map(lob=>{const amount2025=ytdRows.reduce((a,r)=>a+(r.lobs.find(x=>x.lob===lob)?.amount2025||0),0),amount2026=ytdRows.reduce((a,r)=>a+(r.lobs.find(x=>x.lob===lob)?.amount2026||0),0),qty2025=ytdRows.reduce((a,r)=>a+(r.lobs.find(x=>x.lob===lob)?.qty2025||0),0),qty2026=ytdRows.reduce((a,r)=>a+(r.lobs.find(x=>x.lob===lob)?.qty2026||0),0);return{lob,amount2025,amount2026,qty2025,qty2026,diff:amount2026-amount2025,growth:amount2025?(amount2026-amount2025)/amount2025*100:null,qtyDiff:qty2026-qty2025,qtyGrowth:qty2025?(qty2026-qty2025)/qty2025*100:null}});
  const selectedMonth=Number(period.slice(5,7)),lfl=compare[selectedMonth-1]||null;
  const payload={...base,compareYears:{previous:previousYear,current:compareYear},lfl,compare,ytd:{amount2025:ytd2025,amount2026:ytd2026,qty2025:ytdQty2025,qty2026:ytdQty2026,diff:ytd2026-ytd2025,growth:ytd2025?(ytd2026-ytd2025)/ytd2025*100:0,qtyDiff:ytdQty2026-ytdQty2025,qtyGrowth:ytdQty2025?(ytdQty2026-ytdQty2025)/ytdQty2025*100:0,device2025:ytdDevice2025,device2026:ytdDevice2026,deviceQty2025:ytdDeviceQty2025,deviceQty2026:ytdDeviceQty2026,deviceDiff:ytdDevice2026-ytdDevice2025,deviceGrowth:ytdDevice2025?(ytdDevice2026-ytdDevice2025)/ytdDevice2025*100:0,deviceQtyDiff:ytdDeviceQty2026-ytdDeviceQty2025,deviceQtyGrowth:ytdDeviceQty2025?(ytdDeviceQty2026-ytdDeviceQty2025)/ytdDeviceQty2025*100:0,lobs:ytdLobs,throughMonth:currentMonth}};
  return NextResponse.json(saveOverview(cacheKey,payload),{headers:{"cache-control":"private, max-age=60, stale-while-revalidate=120","x-m238-cache":"MISS"}})
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Gagal membaca Overview"},{status:500})}
}
