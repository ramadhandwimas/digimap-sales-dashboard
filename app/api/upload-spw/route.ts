import {readExchangeState} from "@/lib/exchange-detail-store";
import {adjustExchangeSales,assertExchangePosSafety} from "@/lib/exchange-detail";
import {NextRequest,NextResponse} from "next/server";
import {ensureSheets,getGoogleSheetRequestCount,getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {checkSpwSnapshot,combineSpw,isSpwStore,spwReviewId,spwSheet} from "@/lib/spw-stores";
import {acquireSpwLock,releaseSpwLock,replaceSpwRanges,SpwWriteError} from "@/lib/spw-store";
import {parseSpwWorkbook} from "@/lib/spw-upload";
import {aggregateDaily,buildClassificationMap,mergeMasterClassifications,cacheHeaders,cacheValues,classificationHeaders,classificationMapFromValues,classificationValues,normalizedHeaders,normalizedValues,parseSpwToNormalized,rowClass,type FastSalesRow} from "@/lib/m238-fast-sales";
import {buildSummaryFromFastSales,prepareDailySummaryReplacement,rememberDailySummaryReplacement} from "@/lib/m238-daily-summary-cache";

const MASTER_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk",SOURCE_ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const NORMALIZED="SALES DASHBOARD DATA",CACHE="DAILY SALES CACHE",CLASS_CACHE="FAST SALES CLASSIFICATION";
const text=(v:unknown)=>String(v??"").trim(),num=(v:unknown)=>typeof v==="number"?v:Number(String(v??"").replace(/[^0-9.-]/g,""))||0;
const iso=(v:unknown)=>{const x=text(v);if(/^\d{2}-\d{2}-\d{4}$/.test(x)){const[d,m,y]=x.split("-");return`${y}-${m}-${d}`}if(/^\d{4}-\d{2}-\d{2}/.test(x))return x.slice(0,10);return""};
function creds(){const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;if(!email||!key)throw new Error("Koneksi Google Sheets belum dikonfigurasi.");return{email,key}}
function rawToFast(r:unknown[]):FastSalesRow{return{date:iso(r[0]),id:text(r[1]),name:text(r[2]),invoice:text(r[3]),article:text(r[4]).toUpperCase(),description:text(r[5]),type:text(r[6]),qty:num(r[7]),amount:num(r[8]),category:text(r[9]).toUpperCase(),brand:text(r[10]).toUpperCase(),core:text(r[11]).toUpperCase(),scheme:text(r[12]).toUpperCase(),vendor:text(r[13]).toUpperCase(),week:text(r[14]),store:text(r[15]).toUpperCase()||"M238",key:`M238|${iso(r[0])}|${text(r[3])}|${text(r[4]).toUpperCase()}|${text(r[1])}`}}
function signature(rows:ReturnType<typeof aggregateDaily>){return [...rows].sort((a,b)=>a.id.localeCompare(b.id)).map(r=>[r.id,r.accessories,r.vas,r.amount,r.invoices,r.qty,r.iphone,r.mac,r.ipad,r.watch,r.airpods,r.qoalaQty,r.qoalaValue,r.telkomselQty,r.telkomselValue,r.xlQty,r.xlValue,r.indosatQty,r.indosatValue].join("|")).join("\n")}
function friendly(e:unknown){const raw=e instanceof Error?e.message:"Fast processing gagal";if(/429|Too Many Requests/i.test(raw))return"Google Sheets sedang membatasi request. Sistem sudah mencoba kembali beberapa kali; silakan ulangi upload setelah beberapa saat.";return raw}

export async function POST(req:NextRequest){
 let locked=false,lockOwner:string|undefined,credentials:{email:string;key:string}|undefined;
 const started=Date.now(),apiStart=getGoogleSheetRequestCount();let reportRows=0,fileName="",sheetName="",masterSales=0,report:ReturnType<typeof parseSpwWorkbook>|undefined;
 const timing={parse:0,read:0,clear:0,write:0,cache:0,summary:0,total:0};
 try{
  const{email,key}=creds(),form=await req.formData(),file=form.get("file"),store=text(form.get("store")||"M238").toUpperCase();credentials={email,key};if(!isSpwStore(store))return NextResponse.json({error:"Pilih toko M238 atau M996."},{status:400});if(!(file instanceof File))return NextResponse.json({error:"Pilih file Excel terlebih dahulu."},{status:400});
  fileName=file.name;if(!/\.xlsx?$/i.test(file.name))return NextResponse.json({error:"Gunakan file Excel dengan format .xlsx atau .xls."},{status:400});
  let t=Date.now();report=parseSpwWorkbook(await file.arrayBuffer());timing.parse=Date.now()-t;reportRows=report.rows.length;sheetName=report.sheetName;masterSales=report.detailTotal;
  if(report.rows.length>65536)return NextResponse.json({error:"File SPW melebihi kapasitas 65.536 baris."},{status:400});
  const dates=report.rows.filter(r=>typeof r[0]==="string"&&/^\d{2}-\d{2}-\d{4}$/.test(String(r[0]))).length,staff=report.rows.filter(r=>typeof r[0]==="string"&&/^\d{6,}\s*\/\s*\S+/.test(String(r[0]))).length;if(!dates||!staff)return NextResponse.json({error:"Pola file SPW tidak valid."},{status:422});

  // Preview can validate a real file locally without replacing live sheets.
  if(process.env.VERCEL_ENV==="preview"){
   const parsed=parseSpwToNormalized(report.rows,new Map(),store);
   return NextResponse.json({ok:true,previewOnly:true,store,uploadedSalesAmount:parsed.rows.reduce((sum,row)=>sum+row.amount,0),uploadedVoucherAmount:parsed.voucherAmount,uploadedVoucherCount:parsed.voucherCount,processedRows:parsed.rows.length,message:"Simulasi upload. Data toko belum diubah."},{headers:{"cache-control":"no-store"}});
  }
  lockOwner=await acquireSpwLock(credentials);locked=true;
  await ensureSheets(MASTER_ID,[{title:spwSheet("M238"),headers:["Report","Article / Invoice","Amount"]},{title:spwSheet("M996"),headers:["Report","Article / Invoice","Amount"]}],email,key);
  const [saved238,saved996,legacy]=await getSheetRangesFresh(MASTER_ID,["'SPW M238'!A2:C65537","'SPW M996'!A2:C65537","'SPW'!A1:C65536"],email,key);
  const snapshots={M238:saved238.length?saved238:!saved996.length?legacy:[],M996:saved996};
  const approvedReview=text(form.get("spwReviewId")),review=checkSpwSnapshot(snapshots[store],report.rows,store);
  if(review){
   const id=await spwReviewId(store,snapshots[store],report.rows);
   if(approvedReview!==id)return NextResponse.json({
    error:"File ini berisi lebih sedikit transaksi daripada SPW aktif untuk tanggal yang sama. Data aktif belum diganti.",
    review:{...review,id,store},
   },{status:409,headers:{"cache-control":"no-store"}});
  }else if(approvedReview){
   return NextResponse.json({error:"Data aktif sudah berubah. Mulai ulang upload untuk mengecek file ini terhadap data terbaru."},{status:409,headers:{"cache-control":"no-store"}});
  }
  snapshots[store]=report.rows;
  if(snapshots.M238.length+snapshots.M996.length>65536)return NextResponse.json({error:"Gabungan SPW melebihi kapasitas 65.536 baris."},{status:422});
  try{
   t=Date.now();let classRows:unknown[][]=[];
   try{[classRows]=await getSheetRanges(MASTER_ID,[`'${CLASS_CACHE}'!A2:I20000`],email,key)}catch{await ensureSheets(MASTER_ID,[{title:NORMALIZED,headers:normalizedHeaders},{title:CACHE,headers:cacheHeaders},{title:CLASS_CACHE,headers:classificationHeaders}],email,key);[classRows]=await getSheetRanges(MASTER_ID,[`'${CLASS_CACHE}'!A2:I20000`],email,key)}
   let classMap=classificationMapFromValues(classRows||[]),sourceRaw:unknown[][]=[],classificationRefreshed=false,parsed=parseSpwToNormalized(report.rows,classMap,"M238");
   if(!classMap.size||parsed.unknownClassification>0){const source=await getSheetRanges(SOURCE_ID,["'Data Copas'!A2:Q50000","'RAW SalesPerson'!AB2:AR50000"],email,key);const copas=source[0]||[];sourceRaw=source[1]||[];const fresh=buildClassificationMap([copas,sourceRaw]);for(const[k,v]of fresh)classMap.set(k,v);classificationRefreshed=true;parsed=parseSpwToNormalized(report.rows,classMap,"M238")}
   const [master]=await getSheetRangesFresh(SOURCE_ID,["'Master'!A1:L100000"],email,key);
   classMap=mergeMasterClassifications(classMap,master);classificationRefreshed=true;
   parsed=parseSpwToNormalized(report.rows,classMap,store);
   const combined=combineSpw(snapshots,classMap);
   const exchangeState=await readExchangeState({email,key});assertExchangePosSafety(combined.rows,exchangeState);
   const netRows=adjustExchangeSales(combined.rows,exchangeState);
   timing.read=Date.now()-t;if(!parsed.rows.length)throw new Error("Tidak ada sales row valid yang dapat diproses dari SPW.");

   t=Date.now();let validation=combined.unknownClassification?"PENDING_CLASSIFICATION":"PENDING_AUDIT";if(sourceRaw.length&&!snapshots.M996.length){const uploadDates=new Set(parsed.rows.map(r=>r.date)),legacy=sourceRaw.map(rawToFast).filter(r=>uploadDates.has(r.date)&&r.id&&r.amount!==0&&!/VOUCHER/i.test(`${r.scheme} ${r.description}`));if(legacy.length){const fastTotal=parsed.rows.reduce((a,r)=>a+r.amount,0),legacyTotal=legacy.reduce((a,r)=>a+r.amount,0);validation=Math.abs(fastTotal-legacyTotal)<=1&&signature(aggregateDaily(parsed.rows,"MATCH"))===signature(aggregateDaily(legacy,"MATCH"))?"MATCH":"MISMATCH"}}
   const cache=aggregateDaily(netRows,validation),debug={deviceRows:parsed.rows.filter(r=>rowClass(r)==="DEVICE").length,accRows:parsed.rows.filter(r=>rowClass(r)==="ACC").length,vasRows:parsed.rows.filter(r=>rowClass(r)==="VAS").length,unclassifiedRows:parsed.rows.filter(r=>rowClass(r)==="UNCLASSIFIED").length};timing.cache=Date.now()-t;if(parsed.unclassified.length)console.warn("M238 fast sales UNCLASSIFIED",parsed.unclassified.slice(0,20));

   const replacements=[{title:spwSheet("M238"),startRow:1,width:3,values:snapshots.M238},{title:spwSheet("M996"),startRow:1,width:3,values:snapshots.M996},{title:"SPW",startRow:0,width:3,values:combined.raw},{title:NORMALIZED,startRow:1,width:17,values:combined.rows.map(normalizedValues)},{title:CACHE,startRow:1,width:26,values:cache.map(cacheValues)}];
   if(classificationRefreshed)replacements.push({title:CLASS_CACHE,startRow:1,width:9,values:classificationValues(classMap)});
   t=Date.now();const summary=await buildSummaryFromFastSales(netRows,{email,key},"SPW",false);const summaryPlan=await prepareDailySummaryReplacement(summary,credentials,true);timing.summary=Date.now()-t;
   t=Date.now();await replaceSpwRanges(credentials,[...replacements,...summaryPlan.replacements],lockOwner);locked=false;timing.write=Date.now()-t;
   rememberDailySummaryReplacement(summaryPlan);
   timing.total=Date.now()-started;const apiRequests=getGoogleSheetRequestCount()-apiStart;console.info("M238_PERF",{op:"upload-spw",timing,apiRequests,rows:report.rows.length,processed:parsed.rows.length,validation});
   const warning=validation==="MISMATCH"?"Fast processing mismatch detected":validation==="PENDING_CLASSIFICATION"?`${combined.unknownClassification} article belum memiliki mapping classification existing`:null;
   return NextResponse.json({ok:true,store,sources:combined.sources,combinedRows:combined.rows.length,voucherCount:combined.voucherCount,voucherAmount:combined.voucherAmount,uploadedVoucherCount:parsed.voucherCount,uploadedVoucherAmount:parsed.voucherAmount,uploadedSalesAmount:parsed.rows.reduce((sum,row)=>sum+row.amount,0),combinedAmount:netRows.reduce((sum,row)=>sum+row.amount,0),fast:{ok:true,validation,warning},dailySummaryCache:{ok:true,warning:null},rows:report.rows.length,processedRows:parsed.rows.length,newRows:parsed.rows.length,updatedRows:0,duplicateSkipped:parsed.duplicateSkipped,processingMs:timing.total,masterSales,debug,performance:{...timing,apiRequests},message:"SPW berhasil diupload dan Daily Sales sudah diperbarui."},{headers:{"cache-control":"no-store"}})
  }catch(fastError){
   if(fastError instanceof SpwWriteError&&!fastError.safeToUnlock)locked=false;
   const message=friendly(fastError);console.warn("M238_SPW_UPLOAD_FAILED",{phase:"prepare-or-save",status:fastError instanceof SpwWriteError?fastError.status:500,elapsedMs:Date.now()-started,uncertain:fastError instanceof SpwWriteError&&!fastError.safeToUnlock});return NextResponse.json({error:message,ok:false,rows:reportRows},{status:fastError instanceof SpwWriteError?fastError.status:500});
  }
 }catch(e){timing.total=Date.now()-started;console.warn("M238_SPW_UPLOAD_FAILED",{phase:"parse-or-acquire",status:e instanceof SpwWriteError?e.status:500,elapsedMs:timing.total,uncertain:e instanceof SpwWriteError&&!e.safeToUnlock});return NextResponse.json({error:friendly(e),rows:reportRows,file:fileName,sheet:sheetName,masterSales,performance:{...timing,apiRequests:getGoogleSheetRequestCount()-apiStart}},{status:e instanceof SpwWriteError?e.status:500})}finally{if(locked&&credentials&&lockOwner)await releaseSpwLock(credentials,lockOwner).catch(error=>console.error("SPW unlock failed",error))}
}
