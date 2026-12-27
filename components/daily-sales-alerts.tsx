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
const cleanMoney=(value:number)=>money(value).replace(/\s/g,"");
function cleanText(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,size:number,weight=600,color="#13213a",align:CanvasTextAlign="left"){
 ctx.fillStyle=color;ctx.textAlign=align;ctx.font=`${weight} ${size}px Arial`;
 while(ctx.measureText(text).width>width&&size>13)ctx.font=`${weight} ${--size}px Arial`;
 // Never ellipsize a monetary value, metric, status, or name in the export.
 ctx.fillText(text,x,y,width);ctx.textAlign="left";
}
function cleanBox(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,fill="#fff",stroke="#d9e2ef",radius=24){
 ctx.fillStyle=fill;rr(ctx,x,y,w,h,radius);ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke()}
}
function wrapFull(ctx:CanvasRenderingContext2D,text:string,width:number,size:number,weight=600){
 ctx.font=`${weight} ${size}px Arial`;
 const lines:string[]=[];let line="";
 for(const word of text.trim().split(/\s+/)){
  const candidate=line?line+" "+word:word;
  if(ctx.measureText(candidate).width<=width){line=candidate;continue}
  if(line){lines.push(line);line=""}
  if(ctx.measureText(word).width<=width){line=word;continue}
  for(const char of Array.from(word)){if(line&&ctx.measureText(line+char).width>width){lines.push(line);line=""}line+=char;}
 }
 if(line)lines.push(line);return lines.length?lines:["—"];
}
function drawFocusPanel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,title:string,names:readonly string[],data:DailyFocusReport["acc"]|undefined,tone:string,empty:string){
 const qtyX=x+Math.floor(w*.55),valueX=x+w-28;
 cleanBox(ctx,x,y,w,310);cleanText(ctx,title,x+24,y+46,w-48,30,800,tone);
 cleanBox(ctx,x+16,y+63,w-32,40,"#e8eef8","",12);
 cleanText(ctx,"Vendor / Provider",x+26,y+91,w*.47,21,800,"#64748b");
 cleanText(ctx,"Qty",qtyX,y+91,130,21,800,"#64748b","right");cleanText(ctx,"Value",valueX,y+91,w*.4,21,800,"#64748b","right");
 const total={qty:0,value:0};
 names.forEach((name,i)=>{const yy=y+132+i*37,v=data?.find(r=>r.label===name);cleanText(ctx,name,x+26,yy,w*.43,24,500);cleanText(ctx,v?num(v.qty):"—",qtyX,yy,115,24,500,"#13213a","right");cleanText(ctx,v?cleanMoney(v.value):"—",valueX,yy,w*.4,24,500,"#13213a","right");if(v){total.qty+=v.qty;total.value+=v.value}});
 ctx.fillStyle="#d9e2ef";ctx.fillRect(x+24,y+269,w-48,2);
 cleanText(ctx,data?"Subtotal":empty,x+26,y+298,data?w*.43:w-52,24,800);
 if(data){cleanText(ctx,num(total.qty),qtyX,y+298,115,24,800,"#13213a","right");cleanText(ctx,cleanMoney(total.value),valueX,y+298,w*.4,24,800,"#13213a","right");}
}
export async function makeDailySalesPicture(data:DailyPayload,focusOverride?:DailyFocusReport|null,stamp=shareTime()){
 const focus=focusOverride===undefined?await fetchDailyFocus(data.date).catch(()=>null):focusOverride;
 const rows=data.staff||[],t=data.total,W=1800,p=48,g=20,inner=W-p*2,c=document.createElement("canvas"),x=c.getContext("2d");
 if(!x)throw new Error("Canvas tidak tersedia");
 const color=(value:number|null,target:number)=>metricTone(value,target)==="positive"?"#08785a":metricTone(value,target)==="negative"?"#be123c":"#64748b";
 const uptValue=(person:{qty:number;invoices:number})=>measuredUpt(person.qty,person.invoices)??(person.invoices===0?0:null);
 const arText=(value:number|null,target:number)=>{const text=metricText(value,target,true);return text.startsWith("<")?`<${target.toLocaleString("id-ID",{minimumFractionDigits:2,maximumFractionDigits:2})}%`:text};
 const storeUpt=uptValue(t),accAR=attachRate(t.accessories,t.amount),vasAR=attachRate(t.vas,t.amount),intraday=evaluateIntradayTraffic(data);
 const cols=[{l:"Nama",w:300,a:"left"},{l:"Status",w:118,a:"left"},{l:"Target",w:200,a:"right"},{l:"ACC / AR",w:184,a:"right"},{l:"VAS / AR",w:184,a:"right"},{l:"Achievement",w:220,a:"right"},{l:"%",w:104,a:"right"},{l:"UPT",w:100,a:"right"},{l:"ATV",w:262,a:"right"}] as const;
 const rowLayouts=rows.map(r=>{const names=wrapFull(x,r.name,cols[0].w-22,22,800),positions=wrapFull(x,r.position||"Sales Advisor",cols[0].w-22,16,500),status=wrapFull(x,r.status||"—",cols[1].w-18,21,500);return{names,positions,status,h:Math.max(70,names.length*24+positions.length*19+18,status.length*24+18)}});
 const tableTop=650,headerY=757,headerHeight=51,rowsY=headerY+headerHeight+6,totalY=rowsY+rowLayouts.reduce((sum,r)=>sum+r.h,0),tableEnd=totalY+70+27,detailY=tableEnd+20,H=detailY+400;
 c.width=W;c.height=H;
 x.fillStyle="#f0f4fa";x.fillRect(0,0,W,H);
 // Approved clean concept: full nominal sales hero and compact traffic card.
 cleanBox(x,p,39,69,69,"#2155d9","",20);[[19,25,9,23,"#bfd5ff"],[32,13,9,35,"#fff"],[45,2,9,46,"#a7efda"]].forEach(([bx,by,bw,bh,bg])=>cleanBox(x,p+Number(bx),39+Number(by),Number(bw),Number(bh),String(bg),"",5));
 cleanText(x,"M238 / SALES UPDATE",134,58,700,21,800,"#2155d9");cleanText(x,"Digimap PIM 2",134,109,900,47,800);
 cleanText(x,new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(data.date+"T12:00:00+07:00")),p,154,900,27,500,"#64748b");
 cleanBox(x,W-p-380,47,380,53,"#e5edfd","",17);cleanText(x,data.demo?`${stamp} WIB • ILUSTRASI`:`Foto dibuat ${stamp} WIB`,W-p-190,82,346,23,800,"#2155d9","center");
 cleanText(x,`SPW ${intraday.spwAsOf?"data s.d. "+intradayTime(intraday.spwAsOf):"data terakhir"} · ${intraday.trafficSource==="daily"?"SF Daily: "+intraday.dailyPeriod:"SF data s.d. "+intradayTime(intraday.sfAsOf)}`,W-p,161,880,21,500,"#64748b","right");
 const heroY=181,heroH=245,heroW=965,trafficX=p+heroW+g,trafficW=inner-heroW-g;
 cleanBox(x,p,heroY,heroW,heroH,"#1945b5","",28);
 cleanText(x,"TOTAL SALES",p+34,heroY+50,heroW-68,27,800,"#dce7ff");
 cleanText(x,cleanMoney(t.amount),p+34,heroY+128,heroW-68,68,800,"#fff");
 cleanText(x,`Target ${cleanMoney(t.target)}`,p+34,heroY+179,heroW-210,28,500,"#dce7ff");
 cleanText(x,pct(ach(t.amount,t.target)),p+heroW-34,heroY+182,160,34,800,"#fff","right");
 const barX=p+34,barW=heroW-68,barY=heroY+201,progress=Math.max(0,Math.min(1,t.target>0?t.amount/t.target:0));
 cleanBox(x,barX,barY,barW,16,"#4d72c8","",8);if(progress>0)cleanBox(x,barX,barY,Math.max(1,barW*progress),16,"#dce7ff","",8);
 cleanBox(x,trafficX,heroY,trafficW,heroH);
 cleanText(x,"TRAFFIC & CONVERSION",trafficX+30,heroY+49,trafficW-60,26,800,"#64748b");
 const half=(trafficW-60)/2,mid=trafficX+30+half;
 cleanText(x,intradayNumber(intraday.traffic),trafficX+30,heroY+130,half-24,67,800);
 cleanText(x,intradayCvr(intraday.cvr??intraday.provisionalCvr),mid+30,heroY+130,half-25,67,800,"#2155d9");
 cleanText(x,intraday.traffic===null?"Traffic belum terverifikasi":intraday.trafficSource==="daily"?"Pengunjung · SF Daily":intraday.trafficSource==="intervals"&&!data.demo?"Subtotal interval SF":"Pengunjung",trafficX+30,heroY+166,half-20,25,500,"#64748b");
 cleanText(x,intraday.invoices===null?"Invoice SPW —":`${intradayNumber(intraday.invoices)} invoice SPW${intraday.provisionalCvr!==null?" · CVR sementara":""}`,mid+30,heroY+166,half-25,25,500,"#64748b");
 x.fillStyle="#d9e2ef";x.fillRect(mid,heroY+73,2,92);x.fillRect(trafficX+30,heroY+181,trafficW-60,2);
 if(intraday.peak.length){const peak=intraday.peak.map(r=>r.from.replace(":00","")+"–"+r.to.replace(":00","")).join(", ");cleanText(x,intraday.cvr===null?`${intraday.peakPartial?"Peak sementara":"Peak"} ${peak} · ${intradayNumber(intraday.peak[0].traffic)} pengunjung`:`${intraday.peakPartial?"Peak sementara":"Peak"} ${peak}`,trafficX+30,heroY+222,half+10,24,800);cleanText(x,intraday.provisionalCvr!==null?"Periode belum sinkron":intraday.cvr===null?intraday.reason:`${intradayNumber(intraday.peak[0].traffic)} pengunjung`,trafficX+trafficW-30,heroY+222,half-15,24,500,"#64748b","right");}
 else cleanText(x,intraday.reason||"Peak belum terverifikasi",trafficX+30,heroY+222,trafficW-60,21,600,"#64748b");
 // KPI row exactly follows approved ACC, VAS and UPT ordering and thresholds.
 const kpiY=446,kpiW=(inner-2*g)/3,kpis=[{label:"AR ACC",value:arText(accAR,ACC_AR_TARGET),target:"Target ≥ 10%",tone:color(accAR,ACC_AR_TARGET),sub:cleanMoney(t.accessories)},{label:"AR VAS",value:arText(vasAR,VAS_AR_TARGET),target:"Target ≥ 5%",tone:color(vasAR,VAS_AR_TARGET),sub:cleanMoney(t.vas)},{label:"UPT",value:metricText(storeUpt,UPT_TARGET),target:"Target ≥ 2,0",tone:color(storeUpt,UPT_TARGET),sub:`${num(t.qty)} unit / ${num(t.invoices)} invoice`}];
 kpis.forEach((k,i)=>{const xx=p+i*(kpiW+g);cleanBox(x,xx,kpiY,kpiW,177);cleanText(x,k.label,xx+24,kpiY+44,255,26,800,"#64748b");const bg=k.tone==="#08785a"?"#e5f5ee":k.tone==="#be123c"?"#fcebed":"#eef2f7";cleanBox(x,xx+kpiW-232,kpiY+21,208,41,bg,"",15);cleanText(x,k.target,xx+kpiW-128,kpiY+48,190,21,800,k.tone,"center");cleanText(x,k.value,xx+24,kpiY+106,kpiW-48,53,800,k.tone);cleanText(x,k.sub,xx+24,kpiY+154,kpiW-48,25,500);});
 // Preserve all existing staff fields. Wrap full names/positions/status and
 // dynamically grow rows; currency cells shrink to fit without truncation.
 cleanBox(x,p,tableTop,inner,tableEnd-tableTop);
 cleanText(x,"Daily Sales Staff",p+24,tableTop+51,inner-48,34,800);
 cleanText(x,"Staff sesuai schedule + staff libur/training yang ada penjualan · AR dibandingkan nominal achievement",p+24,tableTop+87,inner-48,22,500,"#64748b");
 const tableX=p+16,tableW=inner-32;
 cleanBox(x,tableX,headerY,tableW,headerHeight,"#e8eef8","",14);let offset=tableX;
 for(const col of cols){cleanText(x,col.l,col.a==="right"?offset+col.w-10:offset+10,headerY+33,col.w-20,23,800,"#64748b",col.a);offset+=col.w}
 const drawRow=(r:DailyStaff|undefined,idx:number,y:number,h:number,layout:typeof rowLayouts[number]|null)=>{
  const total=!r,person=r||t;
  if(total||idx%2===0)cleanBox(x,tableX,y,tableW,h-2,total?"#e6edfa":"#f5f8fc","",10);
  const a=r? r.targets.amount:t.target,amount=person.amount,percent=ach(amount,a);
  const cells=[r?.name||"TOTAL",r?.status||"—",cleanMoney(a),cleanMoney(person.accessories),cleanMoney(person.vas),cleanMoney(amount),pct(percent),metricText(uptValue(person),UPT_TARGET),cleanMoney(r?r.atv:t.invoices?t.amount/t.invoices:0)];
  let left=tableX;
  cols.forEach((col,j)=>{const tx=col.a==="right"?left+col.w-10:left+10,w=col.w-20;
   if(layout&&j===0){layout.names.forEach((line,i)=>cleanText(x,line,tx,y+27+i*24,w,22,800));layout.positions.forEach((line,i)=>cleanText(x,line,tx,y+27+layout.names.length*24+i*19-3,w,16,500,"#64748b"));}
   else if(layout&&j===1){layout.status.forEach((line,i)=>cleanText(x,line,tx,y+29+i*24,w,21,500,"#64748b"));}
   else{const k=j===3?attachRate(person.accessories,amount):j===4?attachRate(person.vas,amount):null,target=j===3?ACC_AR_TARGET:VAS_AR_TARGET;
    cleanText(x,cells[j],tx,y+29,w,23,total||j===5||j===6||j===7?800:500,j===6?(a>0?color(percent,100):"#64748b"):j===7?color(uptValue(person),UPT_TARGET):"#13213a",col.a);
    if(j===3||j===4)cleanText(x,arText(k,target),tx,y+55,w,21,800,color(k,target),"right");
   }
   left+=col.w;
  });
 };
 let ry=rowsY;rows.forEach((r,i)=>{const layout=rowLayouts[i];drawRow(r,i,ry,layout.h,layout);ry+=layout.h});drawRow(undefined,rows.length,totalY,70,null);
 const same=focus?.date===data.date&&focus.rowCount>0,accOK=same&&Math.abs(focus.accValue-t.accessories)<1,vasOK=same&&Math.abs(focus.vasValue-t.vas)<1;
 const missing=!focus?"Detail belum terbaca":!focus.rowCount?"Belum ada transaksi terbaca":"Data belum sinkron",panelW=(inner-g)/2;
 drawFocusPanel(x,p,detailY,panelW,"ACC Fokus",FOCUS_ACC,accOK?focus.acc:undefined,"#6551cc",missing);
 drawFocusPanel(x,p+panelW+g,detailY,panelW,"VAS",FOCUS_VAS,vasOK?focus.vas:undefined,"#08785a",missing);
 cleanText(x,accOK&&vasOK?"Subtotal hanya mencakup vendor/provider di atas. Retur mengurangi Qty dan Value.":"Tanda — berarti detail belum terverifikasi; bukan penjualan nol.",p,detailY+348,inner,21,500,"#64748b");
 cleanText(x,data.demo?"PREVIEW · bukan update live • Data hanya contoh":"Merah: di bawah target · Hijau: target tercapai",p,H-29,inner-300,21,500,"#64748b");
 cleanText(x,"M238 • DAILY SALES",W-p,H-29,280,21,800,"#2155d9","right");
 return new Promise<Blob>((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error("Gagal membuat PNG")),"image/png",1));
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
