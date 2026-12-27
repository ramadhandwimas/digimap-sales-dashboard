"use client";
import {useEffect} from "react";
import {evaluateIntradayTraffic,intradayNumber,intradayTime,intradayCvr,type IntradayTrafficSnapshot} from "@/lib/m238-intraday-traffic";
import {attachRate,measuredUpt,metricText,metricTone,ACC_AR_TARGET,VAS_AR_TARGET,UPT_TARGET} from "@/lib/m238-report-kpis";
import {FOCUS_ACC,FOCUS_VAS,type DailyFocusReport,type FocusDetailKind,type FocusDetailRow} from "@/lib/daily-focus-report";

type LiveRow={name:string;liveStatus?:string;statusTone?:string;shiftStart?:string;shiftEnd?:string;shiftProgress?:number;paceTarget?:number};
type VasMetric={qty:number;value:number};
type DailyStaff={id:string;name:string;position:string;status:string;amount:number;accessories:number;vas:number;qty:number;invoices:number;upt:number;atv:number;targets:{amount:number;accessories:number;vas:number};lob:{iphone:number;mac:number;ipad:number;watch:number;airpods:number};vasDetail:{qoala:VasMetric;telkomsel:VasMetric;xl:VasMetric;indosat:VasMetric}};
type DailyPayload={intradayTraffic?:IntradayTrafficSnapshot|null;demo?:boolean;date:string;staff:DailyStaff[];total:{amount:number;target:number;accessories:number;accTarget:number;vas:number;vasTarget:number;qty:number;invoices:number;upt:number};error?:string};
const norm=(v:string)=>v.trim().toUpperCase().replace(/\s+/g," ");
const money=(v:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number.isFinite(v)?v:0);
const num=(v:number)=>new Intl.NumberFormat("id-ID").format(Number.isFinite(v)?v:0);
const pct=(v:number)=>`${new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(Number.isFinite(v)?v:0)}%`;
const ach=(v:number,t:number)=>t?v/t*100:0;
const today=()=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date());
const shareTime=()=>new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Jakarta"}).format(new Date()).replace(":",".");
function rr(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
function clip(ctx:CanvasRenderingContext2D,text:string,max:number){if(ctx.measureText(text).width<=max)return text;let s=text;while(s.length>2&&ctx.measureText(s+"…").width>max)s=s.slice(0,-1);return s+"…"}
async function readShareJson(url:string){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),15000);
 try{
  const r=await fetch(url,{cache:"no-store",signal:controller.signal});
  if(!r.ok)throw new Error("Data terbaru belum berhasil dibaca. Coba lagi.");
  return await r.json().catch(()=>null);
 }finally{clearTimeout(timer)}
}
export async function fetchDailyShare(date:string):Promise<DailyPayload>{
 const j=await readShareJson(`/api/daily-fast?date=${encodeURIComponent(date)}&share=1`);
 if(!j||j.error||j.date!==date||!Array.isArray(j.staff)||typeof j.total?.amount!=="number"||!Number.isFinite(j.total.amount)||j.fastSource==="fixed-error-no-roster")throw new Error("Data terbaru Daily Sales belum bisa diverifikasi. Coba lagi.");
 return j;
}
async function fetchDaily(){return fetchDailyShare(today())}
export async function fetchDailyFocus(date:string,detail?:FocusDetailKind):Promise<DailyFocusReport>{
 const j=await readShareJson(`/api/daily-focus-report?date=${encodeURIComponent(date)}${detail?`&detail=${detail}`:""}`);
 if(!j||j.error||j.date!==date||!Array.isArray(j.acc)||!Array.isArray(j.vas)||(detail&&(j.detail?.kind!==detail||!Array.isArray(j.detail?.rows))))throw new Error("Detail ACC Fokus dan VAS belum berhasil dibaca.");
 return j;
}
function drawFocusPanel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,title:string,names:readonly string[],data:DailyFocusReport["acc"]|undefined,tone:string,empty:string){
 ctx.fillStyle="#fff";ctx.strokeStyle="#dbe4ef";ctx.lineWidth=2;rr(ctx,x,y,w,355,20);ctx.fill();ctx.stroke();
 ctx.fillStyle=tone;ctx.font="800 31px Arial";ctx.fillText(title,x+22,y+48);
 ctx.fillStyle="#f1f5f9";ctx.fillRect(x+1,y+65,w-2,48);
 const qtyX=x+Math.floor(w*.62),valueX=x+w-23;
 ctx.font="800 21px Arial";ctx.fillStyle="#334155";ctx.fillText(title==="ACC Fokus"?"Vendor":"Provider",x+22,y+97);ctx.textAlign="right";ctx.fillText("Qty",qtyX,y+97);ctx.fillText("Value",valueX,y+97);ctx.textAlign="left";
 const total={qty:0,value:0};
 names.forEach((name,i)=>{
  const top=y+113+i*47,value=data?.find(r=>r.label===name);
  if(i%2){ctx.fillStyle="#f8fafc";ctx.fillRect(x+1,top,w-2,47)}
  ctx.fillStyle="#0f172a";ctx.font="700 26px Arial";ctx.fillText(name,x+22,top+32);
  ctx.textAlign="right";ctx.fillText(value?num(value.qty):"—",qtyX,top+32);ctx.fillText(value?money(value.value):"—",valueX,top+32);ctx.textAlign="left";
  if(value){total.qty+=value.qty;total.value+=value.value}
 });
 ctx.fillStyle="#eef2f7";ctx.fillRect(x+1,y+301,w-2,50);
 ctx.fillStyle="#0f172a";ctx.font="800 25px Arial";ctx.fillText(data?"Subtotal":empty,x+22,y+333);
 if(data){ctx.textAlign="right";ctx.fillText(num(total.qty),qtyX,y+333);ctx.fillText(money(total.value),valueX,y+333);ctx.textAlign="left"}
}
export async function makeDailySalesPicture(data:DailyPayload,focusOverride?:DailyFocusReport|null,stamp=shareTime()){
 const focus=focusOverride===undefined?await fetchDailyFocus(data.date).catch(()=>null):focusOverride;
 const rows=data.staff||[],t=data.total,W=1800,p=58,g=20,cw=(W-p*2-g*3)/4,rh=72,hy=636,hh=64,detailY=hy+hh+rh*(rows.length+1)+49,H=detailY+465,c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");if(!x)throw new Error("Canvas tidak tersedia");
 x.fillStyle="#f8fafc";x.fillRect(0,0,W,H);x.fillStyle="#fff";rr(x,28,28,W-56,H-56,28);x.fill();x.fillStyle="#2563eb";x.font="800 22px Arial";x.fillText("M238 • DAILY SALES",p,78);x.fillStyle="#0f172a";x.font="800 42px Arial";x.fillText("Digimap PIM 2",p,130);x.fillStyle="#64748b";x.font="600 24px Arial";x.fillText(new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(data.date+"T12:00:00+07:00")),p,170);x.textAlign="right";x.fillStyle="#94a3b8";x.font="500 18px Arial";x.fillText(`Foto dibuat ${stamp} WIB`,W-p,82);x.textAlign="left";
 const color=(value:number|null,target:number)=>metricTone(value,target)==="positive"?"#08785a":metricTone(value,target)==="negative"?"#be123c":"#64748b";
 const uptValue=(p:{qty:number;invoices:number})=>measuredUpt(p.qty,p.invoices)??(p.invoices===0?0:null);
 const storeUpt=uptValue(t),accAR=attachRate(t.accessories,t.amount),vasAR=attachRate(t.vas,t.amount);
 const cards=[{a:"Target vs Achievement",b:`${money(t.amount)} / ${money(t.target)}`,c:pct(ach(t.amount,t.target)),d:"#2563eb"},{a:"VAS vs Achievement",b:`${money(t.vas)} / ${money(t.vasTarget)}`,c:pct(ach(t.vas,t.vasTarget)),d:"#059669",kpi:vasAR,target:VAS_AR_TARGET},{a:"ACC vs Achievement",b:`${money(t.accessories)} / ${money(t.accTarget)}`,c:pct(ach(t.accessories,t.accTarget)),d:"#7c3aed",kpi:accAR,target:ACC_AR_TARGET},{a:"UPT · Target 2,0",b:metricText(storeUpt,UPT_TARGET),c:`${num(t.qty)} unit / ${num(t.invoices)} transaksi`,d:color(storeUpt,UPT_TARGET),upt:true}];
 cards.forEach((z,i)=>{const xx=p+i*(cw+g),y=215;x.fillStyle="#fff";x.strokeStyle="#e2e8f0";x.lineWidth=2;rr(x,xx,y,cw,182,20);x.fill();x.stroke();x.fillStyle=z.d;rr(x,xx+20,y+20,44,44,12);x.fill();x.fillStyle="#475569";x.font="700 20px Arial";x.fillText(z.a,xx+78,y+49);x.fillStyle=z.upt?z.d:"#0f172a";let size=26;x.font=`800 ${size}px Arial`;while(x.measureText(z.b).width>cw-40&&size>17)x.font=`800 ${--size}px Arial`;x.fillText(clip(x,z.b,cw-40),xx+20,y+102);x.fillStyle="#64748b";x.font="700 20px Arial";x.fillText(z.c,xx+20,y+137);if(z.target!==undefined){x.fillStyle=color(z.kpi??null,z.target);x.fillText(`AR ${metricText(z.kpi??null,z.target,true)} / ${z.target}%`,xx+20,y+166)}});
 const intraday=evaluateIntradayTraffic(data),smallW=(W-p*2-g)/2;
 [{label:"Traffic · SF",value:intradayNumber(intraday.traffic),note:intraday.traffic===null?"Belum terverifikasi":`SF data s.d. ${intradayTime(intraday.sfAsOf)} · pengunjung`},{label:"CVR",value:intradayCvr(intraday.cvr),note:intraday.cvr===null?intraday.reason:`${intradayNumber(intraday.invoices)} invoice · SPW data s.d. ${intradayTime(intraday.spwAsOf)}`}].forEach((card,i)=>{
  const xx=p+i*(smallW+g),yy=414;x.fillStyle="#fff";x.strokeStyle="#e2e8f0";x.lineWidth=2;rr(x,xx,yy,smallW,108,18);x.fill();x.stroke();
  x.font="700 21px Arial";x.fillStyle="#475569";x.fillText(card.label,xx+20,yy+35);x.textAlign="right";x.font="800 33px Arial";x.fillStyle=i?"#2563eb":"#0f172a";x.fillText(card.value,xx+smallW-20,yy+41);x.textAlign="left";x.font="600 20px Arial";x.fillStyle="#64748b";x.fillText(clip(x,card.note,smallW-40),xx+20,yy+83);
 });
 x.fillStyle="#0f172a";x.font="800 30px Arial";x.fillText("Daily Sales Staff",p,574);x.fillStyle="#64748b";x.font="500 19px Arial";x.fillText("Staff sesuai schedule + staff libur/training yang ada penjualan · Target AR ACC 10%, VAS 5%, UPT 2,0",p,607);
 const cols=[{l:"Nama",w:360,a:"left"},{l:"Status",w:150,a:"left"},{l:"Target",w:205,a:"right"},{l:"ACC",w:170,a:"right"},{l:"VAS",w:170,a:"right"},{l:"Achievement",w:220,a:"right"},{l:"%",w:100,a:"right"},{l:"UPT",w:95,a:"right"},{l:"ATV",w:220,a:"right"}] as const;let xx=p;x.fillStyle="#f8fafc";x.fillRect(p,hy,W-p*2,hh);x.strokeStyle="#e2e8f0";x.strokeRect(p,hy,W-p*2,hh);x.font="800 18px Arial";x.fillStyle="#334155";for(const col of cols){x.textAlign=col.a==="right"?"right":"left";x.fillText(col.l,col.a==="right"?xx+col.w-14:xx+14,hy+39);xx+=col.w}x.textAlign="left";
 const row=(r:DailyStaff|undefined,i:number,total=false)=>{const y=hy+hh+i*rh;x.fillStyle=total?"#f1f5f9":i%2?"#fbfdff":"#fff";x.fillRect(p,y,W-p*2,rh);x.strokeStyle="#e2e8f0";x.beginPath();x.moveTo(p,y+rh);x.lineTo(W-p,y+rh);x.stroke();const v=total?["TOTAL","—",money(t.target),money(t.accessories),money(t.vas),money(t.amount),pct(ach(t.amount,t.target)),metricText(storeUpt,UPT_TARGET),money(t.invoices?t.amount/t.invoices:0)]:[r!.name,r!.status,money(r!.targets.amount),money(r!.accessories),money(r!.vas),money(r!.amount),pct(ach(r!.amount,r!.targets.amount)),metricText(uptValue(r!),UPT_TARGET),money(r!.atv)];let rx=p;cols.forEach((col,j)=>{x.textAlign=col.a==="right"?"right":"left";const person=total?t:r!;const kpi=j===3?attachRate(person.accessories,person.amount):j===4?attachRate(person.vas,person.amount):null;const kpiTarget=j===3?ACC_AR_TARGET:VAS_AR_TARGET;x.fillStyle=j===7?color(uptValue(person),UPT_TARGET):"#0f172a";x.font=`${total?"800":"700"} ${j===0?19:18}px Arial`;const tx=col.a==="right"?rx+col.w-14:rx+14;x.fillText(clip(x,v[j],col.w-28),tx,y+(total&&j!==3&&j!==4?43:30));if(j===3||j===4){x.fillStyle=color(kpi,kpiTarget);x.font="800 15px Arial";x.fillText(`AR ${metricText(kpi,kpiTarget,true)}`,tx,y+54)}if(!total&&j===0){x.fillStyle="#94a3b8";x.font="500 15px Arial";x.fillText(clip(x,r!.position||"Sales Advisor",col.w-28),tx,y+54)}rx+=col.w});x.textAlign="left"};rows.forEach((r,i)=>row(r,i));row(undefined,rows.length,true);
 const same=focus?.date===data.date&&focus.rowCount>0,accOK=same&&Math.abs(focus.accValue-t.accessories)<1,vasOK=same&&Math.abs(focus.vasValue-t.vas)<1;
 const missing=!focus?"Detail belum terbaca":!focus.rowCount?"Belum ada transaksi terbaca":"Data belum sinkron";
 const panelW=(W-2*p-g)/2;
 drawFocusPanel(x,p,detailY,panelW,"ACC Fokus",FOCUS_ACC,accOK?focus.acc:undefined,"#6d28d9",missing);
 drawFocusPanel(x,p+panelW+g,detailY,panelW,"VAS",FOCUS_VAS,vasOK?focus.vas:undefined,"#047857",missing);
 x.fillStyle="#64748b";x.font="600 21px Arial";
 x.fillText(accOK&&vasOK?"Subtotal hanya mencakup vendor/provider di atas. Retur mengurangi Qty dan Value.":"Tanda — berarti detail belum terverifikasi; bukan penjualan nol.",p,detailY+399);
 x.fillStyle="#94a3b8";x.font="500 18px Arial";x.fillText(data.demo?"PREVIEW · bukan update live":"Daily sales report • M238 PIM 2",p,H-31);return new Promise<Blob>((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error("Gagal membuat PNG")),"image/png",1))
}

export function focusDetailPages(rows:FocusDetailRow[],pageSize=16){
 const pages:FocusDetailRow[][]=[];
 for(let i=0;i<rows.length;i+=pageSize)pages.push(rows.slice(i,i+pageSize));
 return pages.length?pages:[[]];
}
function productLines(ctx:CanvasRenderingContext2D,value:string,width:number){
 const words=value.split(/\s+/);let first="",second="";
 for(const word of words){if(!second&&ctx.measureText(first?first+" "+word:word).width<=width)first+=(first?" ":"")+word;else second+=(second?" ":"")+word;}
 if(!first)return [clip(ctx,value,width),""];
 return [first,clip(ctx,second,width)];
}
export async function makeFocusDetailPictures(report:DailyFocusReport,kind:FocusDetailKind,stamp:string){
 if(report.detail?.kind!==kind)throw new Error("Detail produk belum tersedia.");
 const pages=focusDetailPages(report.detail.rows),title=kind==="acc"?"Detail ACC Fokus":"Detail VAS";
 const tone=kind==="acc"?"#6d28d9":"#047857";
 const out:Blob[]=[];
 for(let i=0;i<pages.length;i++){
  const page=pages[i],w=1200,pad=38,line=108,top=222,h=Math.max(460,top+page.length*line+125);
  const c=document.createElement("canvas");c.width=w;c.height=h;
  const x=c.getContext("2d");if(!x)throw new Error("Canvas tidak tersedia");
  x.fillStyle="#f1f5f9";x.fillRect(0,0,w,h);x.fillStyle="#fff";rr(x,16,16,w-32,h-32,26);x.fill();
  x.fillStyle=tone;x.font="800 22px Arial";x.fillText("M238 • DIGIMAP PIM 2",pad,63);
  x.fillStyle="#0f172a";x.font="800 48px Arial";x.fillText(title,pad,116);
  x.font="600 23px Arial";x.fillStyle="#475569";x.fillText(new Intl.DateTimeFormat("id-ID",{dateStyle:"long",timeZone:"Asia/Jakarta"}).format(new Date(report.date+"T12:00:00+07:00"))+` · Foto dibuat ${stamp} WIB`,pad,154);
  x.textAlign="right";x.fillText(`Foto ${i+1}/${pages.length}`,w-pad,154);x.textAlign="left";
  x.fillStyle="#eef2f7";x.fillRect(pad,176,w-2*pad,46);
  const qtyX=840,valueX=w-pad-14;
  x.fillStyle="#334155";x.font="800 22px Arial";x.fillText("Produk / Staff / "+(kind==="acc"?"Vendor":"Provider"),pad+14,207);
  x.textAlign="right";x.fillText("Qty",qtyX,207);x.fillText("Value",valueX,207);x.textAlign="left";
  let qtySum=0,valueSum=0;
  for(const [row,item] of page.entries()){
   const y=top+row*line;
   if(row%2){x.fillStyle="#f8fafc";x.fillRect(pad,y,w-2*pad,line)}
   x.fillStyle="#0f172a";x.font="800 29px Arial";
   const [first,second]=productLines(x,item.product,710);
   x.fillText(first,pad+14,y+33);if(second)x.fillText(second,pad+14,y+64);
   x.fillStyle=tone;x.font="600 22px Arial";x.fillText(clip(x,`${item.staff} · ${item.group}`,710),pad+14,y+(second?91:73));
   x.textAlign="right";x.fillStyle="#0f172a";x.font="800 26px Arial";x.fillText(num(item.qty),qtyX,y+54);x.fillText(money(item.value),valueX,y+54);x.textAlign="left";
   qtySum+=item.qty;valueSum+=item.value;
  }
  const end=top+page.length*line;
  if(page.length){
   x.fillStyle="#eaf0f7";x.fillRect(pad,end,w-2*pad,53);x.fillStyle="#0f172a";x.font="800 26px Arial";
   x.fillText(pages.length>1?"Subtotal foto ini":"Subtotal detail",pad+14,end+36);
   x.textAlign="right";x.fillText(num(qtySum),qtyX,end+36);x.fillText(money(valueSum),valueX,end+36);x.textAlign="left";
  }else{
   x.fillStyle="#475569";x.font="700 25px Arial";
   x.fillText(report.rowCount?"Belum ada transaksi untuk kategori fokus ini.":"Belum ada transaksi yang terbaca untuk tanggal ini.",pad+14,end+73);
  }
  x.fillStyle="#64748b";x.font="600 20px Arial";x.fillText("Retur mengurangi Qty dan Value. Foto ini terpisah dari ringkasan Daily Sales.",pad,h-45);
  out.push(await canvasBlob(c));
 }
 return out;
}

function baseReportCanvas(title:string,sub:string,rows:number){
 const W=2048,p=28,headerY=112,theadY=170,theadH=54,rowH=48,H=Math.max(620,theadY+theadH+(rows+1)*rowH+38);
 const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas tidak tersedia");
 ctx.fillStyle="#f8fafc";ctx.fillRect(0,0,W,H);
 ctx.fillStyle="#ffffff";ctx.fillRect(8,8,W-16,H-16);
 ctx.fillStyle="#0f172a";ctx.font="800 30px Arial";ctx.fillText(title,p,58);
 ctx.fillStyle="#64748b";ctx.font="500 20px Arial";ctx.fillText(sub,p,91);
 return{canvas,ctx,W,H,p,theadY,theadH,rowH};
}
function drawTableHeader(ctx:CanvasRenderingContext2D,p:number,y:number,w:number,h:number,cols:{label:string;width:number;align:"left"|"right"}[]){
 ctx.fillStyle="#eef2f7";ctx.fillRect(p,y,w,h);
 let x=p;ctx.font="800 17px Arial";ctx.fillStyle="#61738c";
 for(const col of cols){ctx.textAlign=col.align;ctx.fillText(col.label,col.align==="right"?x+col.width-10:x+10,y+34);x+=col.width}
 ctx.textAlign="left";
}
function drawGridRow(ctx:CanvasRenderingContext2D,p:number,y:number,w:number,h:number,cols:{width:number;align:"left"|"right"}[],values:string[],index:number,total=false){
 ctx.fillStyle=total?"#f1f5f9":index%2?"#f8fafc":"#ffffff";ctx.fillRect(p,y,w,h);
 ctx.strokeStyle="#e5e7eb";ctx.beginPath();ctx.moveTo(p,y+h);ctx.lineTo(p+w,y+h);ctx.stroke();
 let x=p;ctx.font=`${total?"800":"700"} 18px Arial`;ctx.fillStyle="#111827";
 cols.forEach((col,i)=>{ctx.textAlign=col.align;ctx.fillText(clip(ctx,values[i]||"",col.width-20),col.align==="right"?x+col.width-10:x+10,y+31);x+=col.width});
 ctx.textAlign="left";
}
async function canvasBlob(canvas:HTMLCanvasElement){return new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Gagal membuat PNG")),"image/png",1))}
export async function makeLobPicture(data:DailyPayload,stamp:string){
 const rows=data.staff||[],base=baseReportCanvas("LOB Apple Daily",`M238 PIM 2 • Foto dibuat ${stamp} WIB • iPhone, MacBook, iPad, dan Watch = device Apple • AirPods = accessories Apple`,rows.length);
 const cols=[{label:"NAMA",width:520,align:"left" as const},{label:"IPHONE (DEVICE)",width:300,align:"right" as const},{label:"MACBOOK (DEVICE)",width:300,align:"right" as const},{label:"IPAD (DEVICE)",width:260,align:"right" as const},{label:"APPLE WATCH (DEVICE)",width:330,align:"right" as const},{label:"AIRPODS (ACCESSORIES)",width:282,align:"right" as const}];
 drawTableHeader(base.ctx,base.p,base.theadY,base.W-base.p*2,base.theadH,cols);
 const totals={iphone:0,mac:0,ipad:0,watch:0,airpods:0};
 rows.forEach((r,i)=>{totals.iphone+=r.lob?.iphone||0;totals.mac+=r.lob?.mac||0;totals.ipad+=r.lob?.ipad||0;totals.watch+=r.lob?.watch||0;totals.airpods+=r.lob?.airpods||0;drawGridRow(base.ctx,base.p,base.theadY+base.theadH+i*base.rowH,base.W-base.p*2,base.rowH,cols,[r.name,String(r.lob?.iphone||0),String(r.lob?.mac||0),String(r.lob?.ipad||0),String(r.lob?.watch||0),String(r.lob?.airpods||0)],i)});
 drawGridRow(base.ctx,base.p,base.theadY+base.theadH+rows.length*base.rowH,base.W-base.p*2,base.rowH,cols,["TOTAL",String(totals.iphone),String(totals.mac),String(totals.ipad),String(totals.watch),String(totals.airpods)],rows.length,true);
 return canvasBlob(base.canvas)
}
export async function makeVasPicture(data:DailyPayload,stamp:string){
 const rows=data.staff||[],base=baseReportCanvas("VAS Daily",`M238 PIM 2 • Foto dibuat ${stamp} WIB • Sumber RAW SalesPerson AB–AR`,rows.length);
 const cols=[{label:"NAMA",width:560,align:"left" as const},{label:"QOALA QTY / VALUE",width:390,align:"right" as const},{label:"TELKOMSEL QTY / VALUE",width:390,align:"right" as const},{label:"XL QTY / VALUE",width:340,align:"right" as const},{label:"INDOSAT QTY / VALUE",width:310,align:"right" as const}];
 drawTableHeader(base.ctx,base.p,base.theadY,base.W-base.p*2,base.theadH,cols);
 const keys=["qoala","telkomsel","xl","indosat"] as const,totals={qoala:{qty:0,value:0},telkomsel:{qty:0,value:0},xl:{qty:0,value:0},indosat:{qty:0,value:0}};
 rows.forEach((r,i)=>{const vals=keys.map(k=>{const v=r.vasDetail?.[k]||{qty:0,value:0};totals[k].qty+=v.qty;totals[k].value+=v.value;return `${v.qty} / ${money(v.value)}`});drawGridRow(base.ctx,base.p,base.theadY+base.theadH+i*base.rowH,base.W-base.p*2,base.rowH,cols,[r.name,...vals],i)});
 const totalVals=keys.map(k=>`${totals[k].qty} / ${money(totals[k].value)}`);
 drawGridRow(base.ctx,base.p,base.theadY+base.theadH+rows.length*base.rowH,base.W-base.p*2,base.rowH,cols,["TOTAL",...totalVals],rows.length,true);
 return canvasBlob(base.canvas)
}
export async function makeShareFiles(data:DailyPayload){
 const stamp=shareTime();
 const [daily,lob,vas]=await Promise.all([makeDailySalesPicture(data),makeLobPicture(data,stamp),makeVasPicture(data,stamp)]);
 return{
  stamp,
  files:[
   new File([daily],`01-M238-Daily-Sales-${data.date}-${stamp}.png`,{type:"image/png"}),
   new File([lob],`02-M238-LOB-Apple-Daily-${data.date}-${stamp}.png`,{type:"image/png"}),
   new File([vas],`03-M238-VAS-Daily-${data.date}-${stamp}.png`,{type:"image/png"})
  ]
 }
}
function downloadFiles(files:File[]){
 files.forEach((file,index)=>setTimeout(()=>{const u=URL.createObjectURL(file),a=document.createElement("a");a.href=u;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1600)},index*180))
}
export default function DailySalesAlerts(){
 useEffect(()=>{
  let stopped=false,lastFetch=0,data:{staff?:LiveRow[]}|null=null;
  const findTable=()=>{const section=Array.from(document.querySelectorAll("section")).find(x=>x.textContent?.includes("Daily Sales Staff"));return section?.querySelector("table")||null};
  const apply=()=>{const table=findTable();if(!table||!data?.staff)return;const head=Array.from(table.querySelectorAll("thead th")).map(x=>(x.textContent||"").trim().toLowerCase()),idx=head.findIndex(x=>x==="status");if(idx<0)return;const byName=new Map(data.staff.map(x=>[norm(x.name),x]));for(const tr of Array.from(table.querySelectorAll("tbody tr"))){const cells=Array.from(tr.querySelectorAll("td"));if(!cells.length||cells[0]?.textContent?.trim()==="TOTAL")continue;const meta=byName.get(norm(cells[0]?.querySelector("b")?.textContent||cells[0]?.textContent||""));if(meta&&cells[idx])cells[idx].textContent=meta.liveStatus||"—"}};
  const refresh=async()=>{if(!findTable())return;const now=Date.now();if(data&&now-lastFetch<55000){apply();return}lastFetch=now;try{const r=await fetch(`/api/daily-fast?date=${today()}&t=${now}`,{cache:"no-store"}),j=await r.json();if(!stopped&&r.ok){data=j;apply()}}catch{}};
  const inject=()=>{const h=Array.from(document.querySelectorAll("h1")).find(x=>(x.textContent||"").trim()==="Daily Sales") as HTMLElement|undefined;if(!h)return;const root=h.closest("div.space-y-5") as HTMLElement|null;if(!root||root.querySelector("[data-daily-share]"))return;const box=document.createElement("div");box.dataset.dailyShare="1";box.className="export-hide rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-950";box.innerHTML='<div class="flex flex-wrap items-center justify-between gap-3"><div><p class="font-black">Share Report</p><p class="mt-1 text-xs text-slate-500">Pilih report yang ingin dibagikan ke WhatsApp</p></div><div class="relative flex flex-wrap gap-2"><button data-pic class="rounded-xl border px-4 py-2 text-sm font-black">Buat 3 Foto</button><button data-share class="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-black text-white">Share WhatsApp ▾</button><div data-share-menu class="absolute right-0 top-full z-50 mt-2 hidden min-w-[220px] overflow-hidden rounded-2xl border bg-white p-1.5 shadow-xl dark:bg-slate-950"><button data-share-kind="daily" class="flex w-full items-center rounded-xl px-3 py-3 text-left text-sm font-black hover:bg-slate-50 dark:hover:bg-slate-900">Daily Sales Staff</button><button data-share-kind="lob" class="flex w-full items-center rounded-xl px-3 py-3 text-left text-sm font-black hover:bg-slate-50 dark:hover:bg-slate-900">LOB Daily</button><button data-share-kind="vas" class="flex w-full items-center rounded-xl px-3 py-3 text-left text-sm font-black hover:bg-slate-50 dark:hover:bg-slate-900">VAS Daily</button></div></div></div><p data-note class="mt-2 text-xs font-semibold text-slate-500"></p>';const header=h.parentElement?.parentElement;if(header?.nextSibling)root.insertBefore(box,header.nextSibling);else root.prepend(box);const note=box.querySelector("[data-note]") as HTMLElement;const build=async()=>{const d=await fetchDaily();return{data:d,...await makeShareFiles(d)}};(box.querySelector("[data-pic]") as HTMLButtonElement).onclick=async()=>{try{note.textContent="Membuat 3 foto report…";const{files}=await build();downloadFiles(files);note.textContent="3 foto berhasil dibuat: Daily Sales Staff, LOB Apple, dan VAS Daily."}catch(e){note.textContent=e instanceof Error?e.message:"Gagal membuat picture"}};const shareMenu=box.querySelector("[data-share-menu]") as HTMLElement,shareButton=box.querySelector("[data-share]") as HTMLButtonElement;shareButton.onclick=()=>shareMenu.classList.toggle("hidden");const shareOne=async(kind:"daily"|"lob"|"vas")=>{try{shareMenu.classList.add("hidden");note.textContent="Menyiapkan foto untuk dibagikan…";const d=await fetchDaily(),stamp=shareTime();let blob:Blob,fileName="",title="",text="";if(kind==="daily"){blob=await makeDailySalesPicture(d);fileName=`M238-Daily-Sales-${d.date}-${stamp}.png`;title="M238 Daily Sales";text=`M238 PIM 2\nFoto dibuat ${stamp} WIB`}else if(kind==="lob"){blob=await makeLobPicture(d,stamp);fileName=`M238-LOB-Daily-${d.date}-${stamp}.png`;title="M238 LOB Daily";text=`M238 PIM 2\nLOB Daily • Foto dibuat ${stamp} WIB`}else{blob=await makeVasPicture(d,stamp);fileName=`M238-VAS-Daily-${d.date}-${stamp}.png`;title="M238 VAS Daily";text=`M238 PIM 2\nVAS Daily • Foto dibuat ${stamp} WIB`}const file=new File([blob],fileName,{type:"image/png"});if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){await navigator.share({files:[file],title,text});note.textContent=`${title} siap dibagikan • update ${stamp} WIB`}else{downloadFiles([file]);note.textContent="Browser belum mendukung share file. PNG sudah dibuat untuk dikirim manual ke WhatsApp."}}catch(e){if(!(e instanceof DOMException&&e.name==="AbortError"))note.textContent=e instanceof Error?e.message:"Gagal share"}};box.querySelectorAll<HTMLButtonElement>("[data-share-kind]").forEach(btn=>btn.onclick=()=>void shareOne(btn.dataset.shareKind as "daily"|"lob"|"vas"));document.addEventListener("click",e=>{const target=e.target as Node;if(!box.contains(target))shareMenu.classList.add("hidden")},{once:false});
  };
  inject();void refresh();const timer=setInterval(()=>{inject();void refresh()},2000);return()=>{stopped=true;clearInterval(timer)};
 },[]);
 return null;
}
