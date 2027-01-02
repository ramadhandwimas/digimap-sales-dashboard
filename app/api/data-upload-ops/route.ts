import {clearCachedSalesSource} from "@/lib/m238-sales-source-cache";
import {GROSS_SHEET} from "@/lib/exchange-detail";
import {readExchangeHistory} from "@/lib/exchange-archive-store";
import {archiveExclusions} from "@/lib/exchange-archive";
import {excludeRemovedInvoices,planRawExchangeEntry} from "@/lib/copas-invoices";
import {commitCutoffRows,acquireCopasLock,releaseCopasLock,readRemovedInvoiceFingerprints,saveRawExchangeInvoice,CopasInvoiceError} from "@/lib/copas-invoice-store";
import type {SpwVoucherLine} from "@/lib/m238-fast-sales";
import {expandActiveSpwForCutoff,chooseCutoffRows,CutoffConflictError,isCutoffVoucher,reconcileBookedSpwQty,type CutoffQtyReconciled} from "@/lib/m238-cutoff-source";
import {acquireSpwLock,releaseSpwLock,SPW_MASTER_ID,SpwWriteError} from "@/lib/spw-store";
import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {batchWriteRanges,getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {buildSummaryFromRawValues,refreshDailySummaryPeriods,upsertDailySummaryRows} from "@/lib/m238-daily-summary-cache";
import {buildDataCopasRepairWrites,planDataCopasRepair,type CopasRepairScope} from "@/lib/data-copas-repair";

const DASHBOARD_ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const RAW_SHEET="Raw Salesperson";
const COPAS_SHEET="Data Copas";

const text=(v:unknown)=>String(v??"").trim();

function cleanCell(v:unknown){
 if(v===null||v===undefined)return"";
 if(typeof v==="number")return Number.isFinite(v)?v:"";
 const s=String(v)
  .replace(/\u00A0/g," ")
  .replace(/[\u200B-\u200D\u2060\uFEFF]/g,"")
  .replace(/[\t\r\n\f\v]+/g," ")
  .replace(/ +/g," ")
  .trim();
 return s;
}
function cleanRow(row:unknown[]){
 return Array.from({length:17},(_,i)=>cleanCell(row[i]));
}
function isoDate(v:unknown){
 if(typeof v==="number")return new Date(Date.UTC(1899,11,30)+v*86400000).toISOString().slice(0,10);
 const x=String(cleanCell(v));
 if(/^\d{4}-\d{2}-\d{2}/.test(x))return x.slice(0,10);
 const m=x.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
 if(m)return`${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`;
 return"";
}
function keyPart(v:unknown){
 const x=cleanCell(v);
 if(typeof x==="number")return Number.isFinite(x)?String(x):"";
 return String(x).toUpperCase();
}
function numericKeyPart(v:unknown){
 const x=cleanCell(v);
 if(typeof x==="number")return Number.isFinite(x)?String(x):"";
 const raw=String(x);
 if(!raw)return"";
 const n=Number(raw.replace(/,/g,""));
 return Number.isFinite(n)?String(n):raw.toUpperCase();
}
function fingerprint(row:unknown[]){
 return[
  isoDate(row[0]),
  keyPart(row[1]),
  keyPart(row[3]),
  keyPart(row[4]),
  numericKeyPart(row[7]),
  numericKeyPart(row[8]),
  keyPart(row[15])
 ].join("|");
}
function hasData(row:unknown[]){return row.some(v=>String(cleanCell(v))!=="")}
function validCutoffRow(row:unknown[]){
 if(!hasData(row))return false;
 if(!isoDate(row[0]))return false;
 const required=[keyPart(row[1]),keyPart(row[3]),keyPart(row[4]),numericKeyPart(row[7]),numericKeyPart(row[8])];
 return required.every(Boolean);
}
function rowAmount(row:unknown[]){
 const value=Number(cleanCell(row[8]));
 return Number.isFinite(value)?value:0;
}
function inCutoffPeriod(row:unknown[],mode:"date"|"month",value:string){
 const date=isoDate(row[0]);
 return mode==="date"?date===value:date.startsWith(value);
}
function cutoffPlanId(rows:unknown[][],mode:"date"|"month",value:string){
 return createHash("sha256").update(JSON.stringify([mode,value,rows.map(row=>row.map(cleanCell))])).digest("hex");
}
function creds(){const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;if(!email||!key)throw new Error("Google Sheets belum dikonfigurasi");return{email,key}}
function repairPlanId(candidates:ReturnType<typeof planDataCopasRepair>["candidates"],scope:CopasRepairScope){return createHash("sha256").update(JSON.stringify([scope,candidates.map(row=>[row.row,row.article,row.changes])])).digest("hex")}

export async function GET(req:NextRequest){
 try{
  const invoice=text(req.nextUrl.searchParams.get("invoice"));
  if(!invoice)return NextResponse.json({error:"No Invoice wajib diisi"},{status:400});
  const{email,key}=creds();
  const[helper,noExchange]=await getSheetRanges(DASHBOARD_ID,[`'${RAW_SHEET}'!AB2:AR50000`,`'${RAW_SHEET}'!Y2:Y50000`],email,key);
  const wanted=invoice.toUpperCase();
  const idx=(helper||[]).findIndex(r=>text(r[3]).toUpperCase()===wanted);
  if(idx<0)return NextResponse.json({error:"Invoice tidak ditemukan."},{status:404});
  const row=helper[idx]||[],existing=text(noExchange?.[idx]?.[0]);
  return NextResponse.json({found:true,rowNumber:idx+2,existingNoExchange:existing,preview:{date:isoDate(row[0]),staffId:text(row[1]),staff:text(row[2]),invoice:text(row[3]),article:text(row[4]),description:text(row[5]),qty:Number(row[7]??0)||0,amount:Number(row[8]??0)||0}},{headers:{"cache-control":"no-store"}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Gagal mencari invoice"},{status:500})}
}

export async function POST(req:NextRequest){
 let copasLocked=false,copasUnlockSafe=true,cutoffOwner:string|undefined,spwOwner:string|undefined;
 let qtyReconciled:CutoffQtyReconciled[]=[];
 let voucherExcluded={count:0,amount:0,storedCount:0,storedAmount:0};
 try{
  const body=await req.json(),action=text(body.action),{email,key}=creds();
  if(action==="repair-copas"){
   const scope=body.scope===undefined?"all":text(body.scope);
   if(scope!=="all"&&scope!=="device"&&scope!=="accessory-vas")return NextResponse.json({error:"Kategori pemeriksaan tidak valid."},{status:400});
   if(body.dryRun!==true){await acquireCopasLock({email,key});copasLocked=true}
   const[master,copas]=await getSheetRangesFresh(DASHBOARD_ID,["'Master'!A1:L100000",`'${COPAS_SHEET}'!A2:Q50000`],email,key);
   const dryRun=body.dryRun===true,plan=planDataCopasRepair(master||[],copas||[],scope,dryRun),planId=repairPlanId(plan.candidates,scope);
   const summary={scope,checkedRows:plan.checkedRows,rowsWithNA:plan.rowsWithNA,totalRowsWithNA:plan.totalRowsWithNA,totalNACells:plan.totalNACells,outOfScopeNARows:plan.outOfScopeNARows,outOfScopeSamples:plan.outOfScopeSamples,naRepairRows:plan.naRepairRows,vendorRows:plan.vendorRows,typeRows:plan.typeRows,rowsWithBlankType:plan.rowsWithBlankType,recommendationRows:plan.recommendationRows,masterSuggestionRows:plan.masterSuggestionRows,staleRows:plan.staleRows,repairRows:plan.candidates.length,changedCells:plan.changedCells,unresolvedNARows:plan.unresolvedNARows,repairItems:plan.candidates.slice(0,300),repairItemsTotal:plan.candidates.length,issues:plan.issues,planId};
   if(dryRun||!plan.candidates.length){
    const message=plan.candidates.length
     ?`Ditemukan ${plan.candidates.length} baris yang aman diperbaiki: ${plan.typeRows} baris Type/model, ${plan.vendorRows} baris Vendor, dan ${plan.recommendationRows} rekomendasi dari pola artikel lama.${plan.unresolvedNARows?` ${plan.unresolvedNARows} baris perlu diperiksa manual.`:""}`
     :plan.unresolvedNARows?`Belum ada data yang aman diperbaiki. ${plan.unresolvedNARows} baris N/A perlu diperiksa manual.`:plan.outOfScopeNARows?`Tidak ada N/A pada kategori ${scope==="device"?"Device":"Aksesoris & VAS"} yang dapat diperbaiki di menu ini. Masih ada ${plan.outOfScopeNARows} baris N/A di luar kategori tersebut.`:"Data Copas pada kategori ini sudah sesuai dengan Master terbaru.";
    return NextResponse.json({ok:true,dryRun,...summary,message},{headers:{"cache-control":"no-store"}});
   }
   if(text(body.planId)!==planId)return NextResponse.json({error:"Data Master atau Data Copas berubah setelah pengecekan. Silakan cek ulang sebelum memperbaiki."},{status:409});

   const writes=buildDataCopasRepairWrites(plan.candidates,COPAS_SHEET,500);
   try{
    for(let index=0;index<writes.length;index+=50)await batchWriteRanges(DASHBOARD_ID,writes.slice(index,index+50),email,key,"RAW");
   }catch(error){
    const detail=error instanceof Error?error.message:"";
    if(/protected cell|protected range|proteksi/i.test(detail))return NextResponse.json({error:"Kolom klasifikasi Data Copas masih diproteksi untuk akun dashboard. Berikan izin edit hanya pada kolom G dan J:N, lalu cek ulang."},{status:409});
    throw error;
   }
   let cacheWarning="";
   try{
    const periods=[...new Set(plan.candidates.map(row=>isoDate(row.date).slice(0,7)).filter(period=>/^20\d{2}-\d{2}$/.test(period)))];
    if(periods.length)await refreshDailySummaryPeriods(periods,{email,key});
   }catch(error){cacheWarning=error instanceof Error?error.message:"Cache ringkasan gagal diperbarui";console.warn("M238_PERF",{op:"repair-copas-summary-cache",error:cacheWarning})}
   return NextResponse.json({ok:true,dryRun:false,...summary,writeBatches:writes.length,dailySummaryCache:{ok:!cacheWarning,warning:cacheWarning||null},message:`Data Copas berhasil diperbaiki: ${plan.candidates.length} baris dan ${plan.changedCells} sel klasifikasi/Vendor disesuaikan.${plan.recommendationRows?` ${plan.recommendationRows} baris memakai rekomendasi pola artikel lama yang konsisten.`:""}${plan.unresolvedNARows?` ${plan.unresolvedNARows} baris tetap masuk daftar pemeriksaan manual.`:""}`},{headers:{"cache-control":"no-store"}});
  }
  if(action==="cutoff"){
   const mode=body.mode==="month"?"month":"date",value=text(body.value);
   if(mode==="date"&&!/^\d{4}-\d{2}-\d{2}$/.test(value))return NextResponse.json({error:"Tanggal cut off tidak valid"},{status:400});
   if(mode==="month"&&!/^\d{4}-\d{2}$/.test(value))return NextResponse.json({error:"Periode cut off tidak valid"},{status:400});
   if(body.dryRun!==true&&process.env.VERCEL_ENV==="preview")return NextResponse.json({error:"Preview hanya untuk Cek Data. Konfirmasi Cut Off tersedia di production."},{status:403});
   if(body.dryRun!==true){spwOwner=await acquireSpwLock({email,key});cutoffOwner=await acquireCopasLock({email,key},true);copasLocked=true}
   const [[source,table,master],[normalized,spw238,spw996],{history,sheets}]=await Promise.all([
    getSheetRangesFresh(DASHBOARD_ID,[`'${GROSS_SHEET}'!A2:Q65536`,`'${COPAS_SHEET}'!A1:Q`,"'Master'!A1:L100000"],email,key),
    getSheetRangesFresh(SPW_MASTER_ID,["'SALES DASHBOARD DATA'!A2:Q65537","'SPW M238'!A2:C65537","'SPW M996'!A2:C65537"],email,key),
    readExchangeHistory({email,key})
   ]);
   const header=table?.[0]??[];
   if(![[0,"DATE"],[1,"SALES ID"],[3,"INVOICE"],[4,"SAP ARTICLE"],[7,"QTY"],[8,"AMOUNT"],[15,"STORE"]].every(([i,v])=>keyPart(header[Number(i)])===v))
    throw new CopasInvoiceError("Header Data Copas berubah. Tidak ada transaksi yang dikirim.",409);
   const destination=table.slice(1);
   const vouchers:SpwVoucherLine[]=[];
   const estimatedQty=new Set<unknown[]>();
   const active=expandActiveSpwForCutoff(normalized||[],spw238||[],spw996||[],row=>vouchers.push(row),row=>estimatedQty.add(row));
   const excluded=archiveExclusions(history);
   const selectedPeriod=(r:unknown[])=>inCutoffPeriod(r,mode,value)&&validCutoffRow(r);
   const activeScopes=new Set([...active.map(r=>`${isoDate(r[0])}|${keyPart(r[15])}`),...vouchers.map(r=>`${r.date}|${r.store}`)]);
   const selectedVouchers=vouchers.filter(r=>mode==="date"?r.date===value:r.date.startsWith(value));
   const legacyVouchers=(source||[]).map(cleanRow).filter(r=>selectedPeriod(r)&&isCutoffVoucher(r)&&!activeScopes.has(`${isoDate(r[0])}|${keyPart(r[15])}`));
   const storedVouchers=destination.map(cleanRow).filter(r=>selectedPeriod(r)&&isCutoffVoucher(r));
   voucherExcluded={count:selectedVouchers.length+legacyVouchers.length,amount:selectedVouchers.reduce((sum,r)=>sum+r.amount,0)+legacyVouchers.reduce((sum,r)=>sum+rowAmount(r),0),storedCount:storedVouchers.length,storedAmount:storedVouchers.reduce((sum,r)=>sum+rowAmount(r),0)};
   const inPeriod=(r:unknown[])=>selectedPeriod(r)&&!isCutoffVoucher(r);
   const activePeriod=active.filter(inPeriod);
   const legacyPeriod=(source||[]).map(cleanRow).filter(inPeriod);
   const bookedPeriod=destination.map(cleanRow).filter(inPeriod);
   const reconciliation=reconcileBookedSpwQty(activePeriod,legacyPeriod,bookedPeriod,estimatedQty,excluded);
   qtyReconciled=reconciliation.reconciled;
   const cleanedSource=chooseCutoffRows(legacyPeriod,reconciliation.rows,bookedPeriod,excluded,selectedVouchers.map(r=>`${r.date}|${r.store}`));

   // Apply the same Master mapping to newly cut-off rows. This does not edit
   // RAW, and older Data Copas rows still use the reviewable repair flow.
   if(master?.length){
    const classification=planDataCopasRepair(master,cleanedSource);
    const columns={G:6,J:9,K:10,L:11,M:12,N:13};
    for(const candidate of classification.candidates)for(const change of candidate.changes)cleanedSource[candidate.row-2][columns[change.column]]=change.to;
   }
   let ignoredCount=(source||[]).map(cleanRow).filter(r=>!hasData(r)||(inCutoffPeriod(r,mode,value)&&!validCutoffRow(r))).length;
   let selected:unknown[][]=[];
   for(const row of cleanedSource){
    if(!hasData(row)){ignoredCount++;continue}
    const d=isoDate(row[0]);
    const inPeriod=mode==="date"?d===value:d.startsWith(value);
    if(!inPeriod)continue;
    if(!validCutoffRow(row)){ignoredCount++;continue}
    selected.push(row);
   }
   selected=selected.filter(row=>!excluded(isoDate(row[0]),text(row[3])));
   const removed=excludeRemovedInvoices(selected,await readRemovedInvoiceFingerprints({email,key},sheets));
   selected=removed.rows;
   if(!selected.length){
    return NextResponse.json({
     ok:true,dryRun:body.dryRun===true,voucherExcluded,qtyReconciled,rows:0,sourceCount:0,sourceAmount:0,currentCount:0,currentAmount:0,
     newCount:0,newAmount:0,skippedCount:0,skippedAmount:0,ignoredCount,projectedCount:0,projectedAmount:0,
     differenceCount:0,differenceAmount:0,isBalanced:true,bulkSales:[],bulkSalesCount:0,planId:cutoffPlanId([],mode,value),
     excludedCount:removed.excludedCount,excludedAmount:removed.excludedAmount,
     message:removed.excludedCount?`${removed.excludedCount} baris exchange/cancel dilewati. Tidak ada transaksi baru untuk Cut Off.`:"Tidak ada data penjualan valid pada periode yang dipilih."
    },{headers:{"cache-control":"no-store"}});
   }

   const availableExisting=new Map<string,number>();
   const destinationPeriod:unknown[][]=[];
   for(const row of destination||[]){
    if(!inCutoffPeriod(row,mode,value))continue;
    const cleaned=cleanRow(row);
    if(!validCutoffRow(cleaned)||isCutoffVoucher(cleaned))continue;
    destinationPeriod.push(cleaned);
    const keyValue=fingerprint(cleaned);
    availableExisting.set(keyValue,(availableExisting.get(keyValue)||0)+1);
   }

   const newRows:unknown[][]=[];
   let skippedCount=0;
   let skippedAmount=0;
   for(const row of selected){
    const keyValue=fingerprint(row);
    const existingCount=availableExisting.get(keyValue)||0;
    if(existingCount>0){
     availableExisting.set(keyValue,existingCount-1);
     skippedCount++;
     skippedAmount+=rowAmount(row);
     continue
    }
    newRows.push(row);
   }

   const dryRun=body.dryRun===true;
   const selectedAmount=selected.reduce((sum,row)=>sum+rowAmount(row),0);
   const newAmount=newRows.reduce((sum,row)=>sum+rowAmount(row),0);
   const currentCount=destinationPeriod.length;
   const currentAmount=destinationPeriod.reduce((sum,row)=>sum+rowAmount(row),0);
   const projectedCount=currentCount+newRows.length;
   const projectedAmount=currentAmount+newAmount;
   // RAW Salesperson is the active upload, while Data Copas is an accumulated
   // period. They are intentionally different scopes, so the accumulated
   // projection must not be compared directly with the active RAW total.
   // A safe cut off only needs every selected RAW occurrence to be accounted
   // for exactly once: either it already exists or it will be appended.
   const reconciledCount=skippedCount+newRows.length;
   const reconciledAmount=skippedAmount+newAmount;
   const differenceCount=selected.length-reconciledCount;
   const differenceAmount=selectedAmount-reconciledAmount;
   const occurrenceGroups=new Map<string,{row:unknown[];count:number}>();
   for(const row of selected){
    const keyValue=fingerprint(row),entry=occurrenceGroups.get(keyValue);
    if(entry)entry.count++;
    else occurrenceGroups.set(keyValue,{row,count:1});
   }
   const bulkSales=[...occurrenceGroups.values()]
    .filter(entry=>entry.count>1)
    .sort((a,b)=>b.count-a.count)
    .slice(0,50)
    .map(entry=>({
     salesId:text(entry.row[1]),salesName:text(entry.row[2]),invoice:text(entry.row[3]),article:text(entry.row[4]),
     description:text(entry.row[5]),count:entry.count,qtyEach:Number(entry.row[7])||0,amountEach:rowAmount(entry.row),
     totalAmount:entry.count*rowAmount(entry.row)
    }));
   const planId=cutoffPlanId(newRows,mode,value);
   const check={
    voucherExcluded,qtyReconciled,excludedCount:removed.excludedCount,excludedAmount:removed.excludedAmount,
    sourceCount:selected.length,sourceAmount:selectedAmount,currentCount,currentAmount,
    newCount:newRows.length,newAmount,skippedCount,skippedAmount,ignoredCount,
    projectedCount,projectedAmount,differenceCount,differenceAmount,
    isBalanced:differenceCount===0&&Math.abs(differenceAmount)<0.5,bulkSales,bulkSalesCount:bulkSales.length,planId
   };
   if(!newRows.length){
    return NextResponse.json({
     ok:true,dryRun,rows:0,...check,
     message:check.isBalanced?"Data sudah sesuai. Seluruh transaksi pada periode ini sudah ada di Data Copas.":"Tidak ada data baru, tetapi total RAW dan Data Copas belum sesuai. Periksa daftar sebelum melanjutkan."
    },{headers:{"cache-control":"no-store"}});
   }

   if(!dryRun&&text(body.planId)!==planId)return NextResponse.json({error:"Data RAW SalesPerson atau Data Copas berubah setelah pengecekan. Silakan cek data ulang sebelum Cut Off."},{status:409});
   if(!dryRun){
    const sheet=sheets.find(item=>item.title===COPAS_SHEET);
    if(!sheet||!cutoffOwner)throw new CopasInvoiceError("Struktur atau kunci Data Copas tidak terverifikasi.",409);
    await commitCutoffRows({email,key},{owner:cutoffOwner,sheet,existingRows:destination.length,values:newRows,dateKey:isoDate});
    copasLocked=false;
   }
   let cacheWarning="";
   if(!dryRun){
    try{
     // The cache row is a full day, not just this append batch. Release the
     // SPW lock first because upsertDailySummaryRows acquires it internally.
     if(spwOwner){await releaseSpwLock({email,key},spwOwner);spwOwner=undefined}
     const changedDates=new Set(newRows.map(row=>isoDate(row[0])));
     const fullDays=[...destinationPeriod,...newRows].filter(row=>changedDates.has(isoDate(row[0])));
     const summary=await buildSummaryFromRawValues(fullDays,{email,key},"CUT_OFF");
     await upsertDailySummaryRows(summary,{email,key})
    }catch(error){
     cacheWarning=error instanceof Error?error.message:"Daily Summary cache gagal diperbarui";
     console.warn("M238_PERF",{op:"cutoff-summary-cache",error:cacheWarning})
    }
   }
   const message=`Cut Off berhasil: ${newRows.length} data baru ditambahkan, ${skippedCount} data lama dilewati, dan ${ignoredCount} baris kosong/tidak valid diabaikan.`;
   return NextResponse.json({
    ok:true,dryRun,rows:newRows.length,...check,
    dailySummaryCache:{ok:dryRun||!cacheWarning,warning:cacheWarning||null},
    message:dryRun?`Pengecekan selesai: ${selected.length} transaksi RAW senilai Rp${Math.round(selectedAmount).toLocaleString("id-ID")}. ${newRows.length} transaksi senilai Rp${Math.round(newAmount).toLocaleString("id-ID")} siap ditambahkan.`:message
   },{headers:{"cache-control":"no-store"}});
  }
  if(action==="exchange"){
   let invoice:string;
   try{invoice=planRawExchangeEntry([],body.noExchange).invoice}catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Nomor invoice exchange wajib diisi."},{status:400})}
   cutoffOwner=await acquireCopasLock({email,key});copasLocked=true;
   const saved=await saveRawExchangeInvoice({email,key},invoice,cutoffOwner);
   if(saved.added){copasLocked=false;clearCachedSalesSource();} // The atomic Y write also releases the lock.
   return NextResponse.json({ok:true,verified:true,added:saved.added,noExchange:saved.invoice,rowNumber:saved.rowNumber,message:saved.added?"Nomor invoice exchange berhasil disimpan dan terverifikasi di kolom Y.":"Nomor invoice exchange sudah terdaftar di kolom Y."},{headers:{"cache-control":"no-store"}});
  }
  return NextResponse.json({error:"Action tidak dikenal"},{status:400});
 }catch(e){if(e instanceof CutoffConflictError)return NextResponse.json({error:e.message,differences:e.differences,voucherExcluded,qtyReconciled},{status:409,headers:{"cache-control":"no-store"}});if(e instanceof CopasInvoiceError)copasUnlockSafe=e.safeToUnlock;const message=e instanceof Error?e.message:"Operasi gagal";return NextResponse.json({error:message},{status:e instanceof CopasInvoiceError||e instanceof SpwWriteError?e.status:/429/.test(message)?503:500})}
 finally{if(copasLocked&&copasUnlockSafe){const{email,key}=creds();await releaseCopasLock({email,key},cutoffOwner).catch(error=>console.error("Cutoff unlock failed",error))}if(spwOwner){const{email,key}=creds();await releaseSpwLock({email,key},spwOwner).catch(error=>console.error("SPW lock release failed",error))}}
}
