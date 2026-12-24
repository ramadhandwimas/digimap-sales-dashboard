import {achievementTable,achievementRemaining,achievementKeys,type AchievementKey,type AchievementReport} from "./m238-home-daily-achievement";

const month=(period:string)=>new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(period+"-01T00:00:00Z"));
const date=(v:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(v));
const clock=(v:string)=>new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Jakarta"}).format(new Date(v)).replace(":",".");
export async function fetchHomeAchievement():Promise<AchievementReport>{
 const response=await fetch("/api/home-daily-achievement",{cache:"no-store"});
 const report=await response.json() as AchievementReport&{error?:string};
 if(!response.ok||report.error||!report.period||!report.checkedAt||!report.target||!report.actual||!report.point||!report.estimate||!report.daySales)throw Error(report.error||"Data terbaru belum berhasil dibaca.");
 return report;
}
export const achievementPictureSize={width:1200,height:1280};
export function paintHomeAchievement(ctx:CanvasRenderingContext2D,report:AchievementReport){
 const W=1200,H=1280,ink="#172236",muted="#62748c",blue="#2358dc",green="#067d60",red="#bb2746";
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
 write(`Data s.d. ${dataDate}${report.liveToday?" · SPW aktif":""}`,36,1208,22,ink,"left",740,700);
 write("Estimasi = MTD ÷ hari data × hari bulan",1164,1208,17,muted,"right",575,500);
 write("M238  •  INTERNAL STORE REPORT",36,1248,18,muted,"left",780,600);
 write("Target harian = gap ÷ hari setelah tanggal data",1164,1248,17,muted,"right",580,500);
}
export async function makeHomeAchievementPicture(report:AchievementReport):Promise<Blob>{
 const canvas=document.createElement("canvas");canvas.width=achievementPictureSize.width;canvas.height=achievementPictureSize.height;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Browser belum mendukung gambar report.");
 paintHomeAchievement(ctx,report);
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Gambar gagal dibuat.")),"image/png"));
}
