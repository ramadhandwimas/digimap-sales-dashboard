import {achievementTable,achievementRemaining,achievementKeys,homeAchievementKpis,type AchievementKey,type AchievementReport} from "./m238-home-daily-achievement";

const month=(period:string)=>new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(period+"-01T00:00:00Z"));
const date=(v:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(v));
const clock=(v:string)=>new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Jakarta"}).format(new Date(v)).replace(":",".");
export async function fetchHomeAchievement():Promise<AchievementReport>{
 const response=await fetch("/api/home-daily-achievement",{cache:"no-store"});
 const report=await response.json() as AchievementReport&{error?:string};
 if(!response.ok||report.error||!report.period||!report.checkedAt||!report.target||!report.actual||!report.point||!report.estimate||!report.daySales)throw Error(report.error||"Data terbaru belum berhasil dibaca.");
 return report;
}
export const achievementPictureSize={width:1200,height:1450};
export function paintHomeAchievement(ctx:CanvasRenderingContext2D,report:AchievementReport){
 const W=1200,H=1450,ink="#172236",muted="#62748c",blue="#2358dc",green="#067d60",red="#bb2746";
 const rect=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 const box=(x:number,y:number,w:number,h:number,color:string,r=22)=>{ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();ctx.fill()};
 const write=(v:string,x:number,y:number,size:number,color:string,align:CanvasTextAlign="left",max=1000,weight=700)=>{
  ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillStyle=color;ctx.font=`${weight} ${size}px Arial, sans-serif`;
  while(ctx.measureText(v).width>max&&size>12){size--;ctx.font=`${weight} ${size}px Arial, sans-serif`}
  ctx.fillText(v,x,y);
 };
 const rows=achievementTable(report),metrics=(k:AchievementKey)=>rows.map(r=>r.cells[achievementKeys.indexOf(k)].text);
 const rupiah=(n:number)=>`${n<0?"-":""}Rp ${Math.abs(Math.round(n)).toLocaleString("id-ID")}`;
 const {remaining,perDay}=achievementRemaining(report),total=metrics("amount");
 const bar=(x:number,y:number,w:number,h:number,k:AchievementKey)=>{box(x,y,w,h,"#e2e9f5",h/2);if(report.target[k]>0){const width=Math.max(0,Math.min(1,report.actual[k]/report.target[k]))*w;if(width>0)box(x,y,width,h,blue,Math.min(h/2,width/2));}};
 rect(0,0,W,H,"#f1f5fb");rect(0,0,W,12,blue);
 write("M238   /   DIGIMAP PIM 2",36,48,24,blue,"left",690,800);
 write("DAILY SALES UPDATE",36,94,42,ink,"left",785,800);
 write(month(report.period),1164,54,25,ink,"right",330);
 write(`${date(report.checkedAt)}  •  ${clock(report.checkedAt)} WIB`,1164,92,19,muted,"right",380,500);
 // Hero: monthly actual, total point and target pace.
 box(36,130,1128,254,"#ffffff",26);rect(36,154,7,205,blue);
 write("MONTH TO DATE  /  TOTAL SALES",62,164,22,muted);
 write(total[1],62,217,52,ink,"left",740,800);
 write(`Target   ${total[0]}`,62,270,25,muted,"left",700,500);
 bar(62,302,735,17,"amount");
 write(`${total[2]} tercapai`,62,345,25,blue);
 write(`Gap  ${total[3]}`,797,345,25,report.actual.amount<report.target.amount?red:green,"right",450);
 box(830,151,308,211,"#e8efff",22);
 write("POINT STORE",984,184,21,blue,"center",280);
 write(total[6],984,238,58,blue,"center",280,800);
 write("dari 100 poin",984,280,20,muted,"center",260,500);
 write("Device 60 · ACC 30 · VAS 10",984,331,17,muted,"center",280);
 // Daily pace: distinguish an old source date from current day.
 const dataDate=report.asOf?date(report.asOf+"T00:00:00+07:00"):"Belum ada data";
 const currentDate=new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date(report.checkedAt));
 const dailyLabel=report.asOf===currentDate?"SALES HARI INI":"SALES TERAKHIR";
 const kpis=[
  [dailyLabel,report.asOf?rupiah(report.daySales.amount):"—",dataDate],
  ["ESTIMASI AKHIR BULAN",total[4],`${total[5]} dari target`],
  ["KEJAR TARGET / HARI",perDay.amount===null?"—":rupiah(perDay.amount),remaining===null?"Belum ada data":remaining===0?"Periode data berakhir":`${remaining} hari setelah tanggal data`],
 ];
 kpis.forEach(([label,value,detail],i)=>{const x=36+380*i;box(x,404,368,150,"#ffffff",20);write(label,x+18,434,19,muted,"left",332);write(value,x+18,480,32,ink,"left",332,800);write(detail,x+18,527,20,blue,"left",332,500)});
 write("BREAKDOWN PER KATEGORI",36,594,27,ink);
 write("MTD vs target bulanan",1164,594,20,muted,"right",400,500);
 const cols=[{k:"device" as const,name:"DEVICE",color:"#2358dc"},{k:"accessories" as const,name:"ACCESSORIES",color:"#7757c7"},{k:"vas" as const,name:"VAS",color:"#087e68"}];
 cols.forEach(({k,name,color},i)=>{
  const x=36+i*380,m=metrics(k);box(x,623,368,548,"#ffffff",22);
  box(x+18,642,332,44,"#edf2fa",14);write(name,x+32,664,21,color,"left",300,800);
  write("MTD SALES",x+18,714,18,muted);write(m[1],x+18,750,32,ink,"left",332,800);bar(x+18,779,332,12,k);
  write(m[2],x+18,818,30,color);write(`${m[6]} poin`,x+350,818,21,muted,"right",170);
  const pairs=[["Target",m[0],ink],["Variance",m[3],report.actual[k]<report.target[k]?red:green],["Estimasi",m[4],ink],["% Estimasi",m[5],color],["Sales tanggal data",report.asOf?rupiah(report.daySales[k]):"—",ink],["Kejar / hari",perDay[k]===null?"—":rupiah(perDay[k]!),blue]];
  pairs.forEach(([label,value,tone],j)=>{const y=855+j*49;if(j%2===0)rect(x+12,y-18,344,44,"#f5f7fb");write(label,x+18,y+4,17,muted,"left",143,500);write(value,x+350,y+4,22,tone,"right",187)});
 });
 write("SELLING KPI  ·  Target ACC 10% / VAS 5% / UPT 2,0",36,1203,21,ink,"left",1128,800);
 homeAchievementKpis(report).forEach((k,i)=>{const x=36+i*380;box(x,1225,368,121,"#ffffff",16);write(k.label,x+18,1244,19,muted);write("DAILY",x+18,1276,16,muted);write("MTD",x+350,1276,16,muted,"right");const tone=(t:string|undefined)=>t==="negative"?red:t==="positive"?green:muted;write(k.daily.text,x+18,1318,32,tone(k.daily.tone));write(k.mtd.text,x+350,1318,32,tone(k.mtd.tone),"right")});
 write(`Data s.d. ${dataDate}${report.liveToday?" · SPW aktif":""}`,36,1378,22,ink,"left",740,700);
 write("Estimasi = MTD ÷ hari data × hari bulan",1164,1378,17,muted,"right",575,500);
 write(report.demo?"PREVIEW · ANGKA ILUSTRASI":"M238  •  INTERNAL STORE REPORT",36,1418,18,muted,"left",780,600);
 write("Target harian = gap ÷ hari setelah tanggal data",1164,1418,17,muted,"right",580,500);
}
export type AchievementDesign="table"|"cards";
export const achievementTablePictureSize={width:1440,height:1096};
export function paintHomeAchievementTable(ctx:CanvasRenderingContext2D,report:AchievementReport){
 const W=achievementTablePictureSize.width,H=achievementTablePictureSize.height;
 const ink="#192b3d",muted="#687b8e",navy="#16385d",blue="#1263b6",green="#08785a",red="#b42342";
 const rect=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 const write=(v:string,x:number,y:number,size:number,color:string,align:CanvasTextAlign="left",max=1000,weight=700)=>{
  ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillStyle=color;ctx.font=`${weight} ${size}px Arial, sans-serif`;
  while(ctx.measureText(v).width>max&&size>12){size--;ctx.font=`${weight} ${size}px Arial, sans-serif`}
  ctx.fillText(v,x,y);
 };
 const rows=achievementTable(report),total=rows.map(r=>r.cells[0].text),{remaining,perDay}=achievementRemaining(report);
 const money=(n:number)=>`${n<0?"-":""}Rp ${Math.abs(Math.round(n)).toLocaleString("id-ID")}`;
 const d=report.asOf?date(report.asOf+"T00:00:00+07:00"):"Belum ada data";
 const currentDate=new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Jakarta"}).format(new Date(report.checkedAt));
 const dailyLabel=report.asOf===currentDate?"Sales hari ini":"Sales terakhir";
 rect(0,0,W,H,"#f0f5f9");rect(0,0,W,10,navy);
 write("M238   /   DIGIMAP PIM 2",36,45,23,blue,"left",600,800);
 write("REKAP SALES HARIAN",36,91,39,ink,"left",760,800);
 write(month(report.period),1404,46,25,ink,"right",390);
 write(`Update ${date(report.checkedAt)}, ${clock(report.checkedAt)} WIB`,1404,91,20,muted,"right",510,500);
 const summaries=[
  ["MTD SALES",total[1],total[2]+" achievement"],
  [dailyLabel.toUpperCase(),report.asOf?money(report.daySales.amount):"—",d],
  ["KEJAR / HARI",perDay.amount===null?"—":money(perDay.amount),remaining===null?"Belum ada data":remaining===0?"Periode data berakhir":remaining+" hari setelah tanggal data"],
  ["POINT STORE",total[6]+" / 100","60 Device · 30 ACC · 10 VAS"]
 ];
 summaries.forEach(([label,value,detail],i)=>{const x=36+i*346;rect(x,124,330,126,i===0?navy:"#ffffff");rect(x,124,330,5,i===0?"#5cc1fd":"#c3d5e6");write(label,x+16,153,19,i===0?"#b8dcff":muted,"left",298);write(value,x+16,188,29,i===0?"#ffffff":ink,"left",300,800);write(detail,x+16,226,17,i===0?"#c4dfff":blue,"left",298,500)});
 const xx=[36,259,545,831,1117,1404],top=276,header=54,h=60;
 const labels=["METRIK","TOTAL SALES","DEVICE","ACCESSORIES","VAS"];
 rect(36,top,1368,header,navy);
 labels.forEach((v,i)=>{write(v,i===0?xx[0]+18:(xx[i]+xx[i+1])/2,top+header/2,23,"#ffffff",i===0?"left":"center",xx[i+1]-xx[i]-30)});
 const displayRows=[
  rows[0],rows[1],rows[2],rows[3],rows[4],rows[5],rows[6],
  {label:dailyLabel,cells:achievementKeys.map(k=>({text:report.asOf?money(report.daySales[k]):"—",tone:undefined}))},
  {label:"Kejar / hari",cells:achievementKeys.map(k=>({text:perDay[k]===null?"—":money(perDay[k]!),tone:"blue"}))}
 ];
 displayRows.forEach((row,ri)=>{
  const y=top+header+h*ri;
  rect(36,y,1368,h,ri===1?"#e4eefb":ri===6?"#daeee8":ri%2?"#f6f9fb":"#ffffff");
  rect(36,y+h-1,1368,1,"#dce6ec");
  write(row.label,54,y+h/2,23,ink,"left",190,ri===1||ri===6?800:600);
  row.cells.forEach((c,ci)=>{const right=xx[ci+2]-16;write(c.text,right,y+h/2,25,c.tone==="negative"?red:c.tone==="positive"?green:c.tone==="blue"?blue:ink,"right",xx[ci+2]-xx[ci+1]-30,ci===0||ri===1||ri===6?800:600)});
 });
 rect(xx[1],top+header,2,h*displayRows.length,"#ceddeb");
 write("SELLING KPI  ·  TARGET ACC 10% / VAS 5% / UPT 2,0",36,891,19,ink,"left",1368,800);
 homeAchievementKpis(report).forEach((k,i)=>{const x=36+i*462;rect(x,907,444,100,"#ffffff");write(k.label,x+16,928,20,muted);write("DAILY",x+16,956,15,muted);write("MTD",x+428,956,15,muted,"right");const tone=(t:string|undefined)=>t==="negative"?red:t==="positive"?green:muted;write(k.daily.text,x+16,983,27,tone(k.daily.tone));write(k.mtd.text,x+428,983,27,tone(k.mtd.tone),"right")});
 write(`Data s.d. ${d}${report.liveToday?" · SPW aktif":""}`,36,1045,21,ink,"left",750);
 write("Estimasi = MTD ÷ hari data × hari bulan",1404,1045,18,muted,"right",590,500);
 write(report.demo?"PREVIEW · ANGKA ILUSTRASI":"INTERNAL STORE REPORT  •  M238",36,1076,17,muted,"left",720,500);
 write("Kejar per hari = sisa target ÷ hari setelah tanggal data",1404,1076,17,muted,"right",720,500);
}
export async function makeHomeAchievementPicture(report:AchievementReport,design:AchievementDesign="cards"):Promise<Blob>{
 const canvas=document.createElement("canvas"),size=design==="table"?achievementTablePictureSize:achievementPictureSize;canvas.width=size.width;canvas.height=size.height;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Browser belum mendukung gambar report.");
 if(design==="table")paintHomeAchievementTable(ctx,report);else paintHomeAchievement(ctx,report);
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Gambar gagal dibuat.")),"image/png"));
}
