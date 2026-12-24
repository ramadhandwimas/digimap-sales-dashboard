import {achievementTable,type AchievementReport} from "./m238-home-daily-achievement";

const month=(period:string)=>new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(period+"-01T00:00:00Z"));
const date=(v:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(v));
const clock=(v:string)=>new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Jakarta"}).format(new Date(v)).replace(":",".");
export async function fetchHomeAchievement():Promise<AchievementReport>{
 const response=await fetch("/api/home-daily-achievement",{cache:"no-store"});
 const report=await response.json() as AchievementReport&{error?:string};
 if(!response.ok||report.error||!report.period||!report.checkedAt||!report.target||!report.actual||!report.point||!report.estimate)throw Error(report.error||"Data terbaru belum berhasil dibaca.");
 return report;
}
export function paintHomeAchievement(ctx:CanvasRenderingContext2D,report:AchievementReport){
 const x=[32,208,500,790,1054,1312],top=32,header=128,h=64;
 const rect=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 const write=(v:string,x:number,y:number,size:number,color:string,align:CanvasTextAlign="left",max=1000,weight=700)=>{
  ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillStyle=color;ctx.font=`${weight} ${size}px Arial, sans-serif`;
  while(ctx.measureText(v).width>max&&size>12){size--;ctx.font=`${weight} ${size}px Arial, sans-serif`}
  ctx.fillText(v,x,y);
 };
 rect(0,0,1344,744,"#f4f8fa");rect(x[0],top,x[5]-x[0],header,"#101929");
 write(`Daily Achievement — ${month(report.period)}`,64,75,32,"#ffffff","left",745);
 const rows=achievementTable(report);
 write(`Point Store (60/30/10): ${rows[6].cells[0].text}`,64,121,23,"#c5d1e2","left",740);
 write(`Digimap Report · ${date(report.checkedAt)}, ${clock(report.checkedAt)} WIB`,1288,75,20,"#a9b8ca","right",460);
 write(report.asOf?`Data s.d. ${date(report.asOf+"T00:00:00+07:00")}${report.liveToday?" · SPW aktif":""}`:"Belum ada penjualan tercatat",1288,121,18,"#a9b8ca","right",490);
 const labels=["Metrik","Total Amount","Revenue Device","Accessories","VAS"];
 for(let i=0;i<5;i++){rect(x[i],top+header,x[i+1]-x[i],h,i===1?"#f2e3c4":"#202d40");write(labels[i],i===0?x[i]+22:x[i+1]-22,top+header+h/2,24,i===1?"#6b4b18":"#ffffff",i===0?"left":"right",x[i+1]-x[i]-38)}
 rows.forEach((r,ri)=>{
  const y=top+header+h*(ri+1),last=ri===rows.length-1;
  for(let i=0;i<5;i++){const c=i===0?{text:r.label,tone:undefined}:r.cells[i-1],bg=last?"#d4f1e8":ri===0?"#fcf9ef":c.tone==="negative"?"#fff0f0":ri%2?"#ffffff":"#f4f8fa";rect(x[i],y,x[i+1]-x[i],h,bg);write(c.text,i===0?x[i]+22:x[i+1]-22,y+h/2,24,c.tone==="negative"?"#c20036":c.tone==="positive"?"#00694b":c.tone==="blue"?"#1748d8":"#142033",i===0?"left":"right",x[i+1]-x[i]-38)}
 });
 ctx.strokeStyle="#bdc9d6";ctx.lineWidth=1.2;
 for(const col of x){ctx.beginPath();ctx.moveTo(col,top+header);ctx.lineTo(col,top+header+h*8);ctx.stroke()}
 for(let i=0;i<=8;i++){const y=top+header+i*h;ctx.beginPath();ctx.moveTo(x[0],y);ctx.lineTo(x[5],y);ctx.stroke()}
 write("Digimap PIM 2 · M238 Dashboard",32,713,20,"#50637a","left",650);
 write("Estimasi: MTD ÷ hari data × jumlah hari bulan",1312,713,17,"#50637a","right",620,500);
}
export async function makeHomeAchievementPicture(report:AchievementReport):Promise<Blob>{
 const canvas=document.createElement("canvas");canvas.width=1344;canvas.height=744;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Browser belum mendukung gambar report.");
 paintHomeAchievement(ctx,report);
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Gambar gagal dibuat.")),"image/png"));
}
