import {TEAM_TARGET_KEYS,type TeamTargetKind} from "./m238-team-monthly-targets";
import {targetProgressMetric,type TargetProgress,type TargetProgressRow} from "./m238-target-progress";

export type ComparisonMode=TeamTargetKind|"combined";
export const comparisonLabels={combined:"Semua kategori",amount:"Total Sales",device:"Device",accessories:"ACC",vas:"VAS"} as const;
const money=(n:number|null)=>n===null?"—":`Rp ${Math.round(n).toLocaleString("id-ID")}`;
const pct=(n:number|null)=>n===null?"—":`${n.toLocaleString("id-ID",{maximumFractionDigits:1})}%`;
const dateLabel=(d:string)=>new Date(d+"T00:00:00Z").toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const monthLabel=(d:string)=>new Date(d+"-01T00:00:00Z").toLocaleDateString("id-ID",{month:"long",year:"numeric",timeZone:"UTC"});

export function staffComparisonRows(data:TargetProgress){
 const staff=[...data.staff].sort((a,b)=>a.name.localeCompare(b.name,"id"));
 const sums=(field:"target"|"actual")=>Object.fromEntries(TEAM_TARGET_KEYS.map(k=>{
  const values=staff.map(r=>r[field][k]).filter((v):v is number=>v!==null);
  return [k,values.length?values.reduce((a,b)=>a+b,0):null];
 })) as TargetProgressRow["target"];
 return {staff,total:{name:"TOTAL ALOKASI STAFF",target:sums("target"),actual:sums("actual")} satisfies TargetProgressRow};
}
export function staffComparisonSize(data:TargetProgress,mode:ComparisonMode){
 const row=mode==="combined"?81:66;
 return {width:mode==="combined"?1560:1440,height:278+data.staff.length*row+row+122,row};
}
export function paintStaffComparison(ctx:CanvasRenderingContext2D,data:TargetProgress,mode:ComparisonMode,checkedAt:string){
 const {width:w,height,row:h}=staffComparisonSize(data,mode),p=32,right=w-p,ink="#17263b",muted="#65768b",blue="#1e58cd",red="#b52343",green="#08785a";
 const rect=(x:number,y:number,ww:number,hh:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,ww,hh)};
 const write=(v:string,x:number,y:number,size:number,color=ink,align:CanvasTextAlign="left",max=1000,weight=700)=>{
  ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillStyle=color;ctx.font=`${weight} ${size}px Arial, sans-serif`;
  while(ctx.measureText(v).width>max&&size>12){size--;ctx.font=`${weight} ${size}px Arial, sans-serif`}
  ctx.fillText(v,x,y);
 };
 const {staff,total}=staffComparisonRows(data),rows:TargetProgressRow[]=[total,...staff],combined=mode==="combined";
 rect(0,0,w,height,"#f1f5fb");rect(0,0,w,10,blue);
 write("M238  /  DIGIMAP PIM 2",p,43,23,blue);
 write("COMPARISON TARGET STAFF",p,84,40,ink);
 write(monthLabel(data.period),right,43,25,ink,"right",450);
 const current=new Date(checkedAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false});
 write(`Dibuat ${current} WIB`,right,83,19,muted,"right",480,500);
 const selected=mode==="combined"?"amount":mode;
 const summary=targetProgressMetric(total,selected);
 const boxes=[["TARGET ALOKASI",money(summary.target)],["AKTUAL STAFF",money(summary.actual)],["ACHIEVEMENT",pct(summary.ach)],["SISA TARGET",money(summary.gap)]];
 const bw=(w-2*p-24*3)/4;
 boxes.forEach(([label,value],i)=>{const x=p+i*(bw+24);rect(x,112,bw,92,i===0?"#214c9b":"#ffffff");write(label,x+16,137,18,i===0?"#cfddff":muted);write(value,x+16,174,30,i===0?"#ffffff":i===3&&summary.gap!==null&&summary.gap>0?red:ink,"left",bw-32,800)});
 write(`${comparisonLabels[mode]} · ${staff.length} staff · ${data.asOf?`Aktual s.d. ${dateLabel(data.asOf)}${data.live?" (termasuk SPW aktif)":""}`:"Aktual belum tersedia"}${combined?" · Urut %Ach Total":""}`,p,232,23,muted,"left",w-2*p,600);
 if(combined){
  const widths=[300,250,250,180,172,172,172],xs=widths.map((_,i)=>p+widths.slice(0,i).reduce((a,b)=>a+b,0));
  const rateColor=(n:number|null)=>n===null?{fg:muted,bg:"#e8edf4"}:n>=100?{fg:"#08785a",bg:"#dff3e9"}:n>=80?{fg:"#9b6409",bg:"#fff2d6"}:{fg:"#b52343",bg:"#fce7ec"};
  const ranked=[...staff].sort((a,b)=>(targetProgressMetric(b,"amount").ach??-Infinity)-(targetProgressMetric(a,"amount").ach??-Infinity)||a.name.localeCompare(b.name,"id"));
  const ordered:TargetProgressRow[]=[total,...ranked];
  rect(p,255,w-2*p,45,"#1c3d75");
  ["STAFF","TARGET TOTAL","AKTUAL TOTAL","ACH TOTAL","DEVICE","ACC","VAS"].forEach((label,i)=>write(label,i===0?xs[i]+16:xs[i]+widths[i]/2,278,21,"#ffffff",i===0?"left":"center",widths[i]-22));
  const top=300;
  ordered.forEach((r,i)=>{
   const y=top+i*h,v=targetProgressMetric(r,"amount");
   rect(p,y,w-2*p,h-2,i===0?"#dfebff":i%2?"#ffffff":"#f8fafd");
   write(r.name,p+14,y+h/2-(r.targetExempt?11:0),25,ink,"left",widths[0]-26,800);
   if(r.targetExempt)write("Tanpa target",p+14,y+h/2+17,19,muted,"left",widths[0]-26,500);
   write(money(v.actual),xs[2]+widths[2]-14,y+h/2,24,ink,"right",widths[2]-20,700);
   write(r.targetExempt?"Tanpa target":money(v.target),xs[1]+widths[1]-14,y+h/2,24,muted,"right",widths[1]-20,600);
   TEAM_TARGET_KEYS.forEach((k,j)=>{
    const metric=targetProgressMetric(r,k),x=xs[j+3],ww=widths[j+3],tone=rateColor(metric.ach);
    rect(x+9,y+11,ww-18,h-24,tone.bg);
    write(pct(metric.ach),x+ww/2,y+h/2,30,tone.fg,"center",ww-24,800);
   });
  });
 }else{
  const top=278,head=44,cols=[p+16,606,887,1017,right-16],max=[378,214,260,110,340];
  rect(p,top-23,w-2*p,head,"#1c3d75");
  ["STAFF","TARGET","AKTUAL","ACH","GAP"].forEach((label,i)=>write(label,cols[i],top,22,"#ffffff",i?"right":"left",max[i]));
  rows.forEach((r,i)=>{
   const y=top+21+i*h,v=targetProgressMetric(r,mode);
   rect(p,y,w-2*p,h-1,i===0?"#dfebff":i%2?"#ffffff":"#f8fafd");
   [r.name,r.targetExempt?"Tanpa target":money(v.target),money(v.actual),pct(v.ach),money(v.gap)].forEach((t,j)=>write(t,cols[j],y+h/2,25,j===4?v.gap===null?muted:v.gap>0?red:green:j===3&&v.ach!==null&&v.ach>=100?green:ink,j?"right":"left",max[j],i===0||j===3||j===4?800:600));
  });
 }
 const bottom=(combined?300:299)+rows.length*h;
 write(combined?"Hijau ≥100% · Kuning 80–<100% · Merah <80% · — tanpa target/data. Nominal per kategori tersedia terpisah.":"Gap = sisa target (minimum Rp0) · Staff tanpa target tetap menampilkan aktual.",p,bottom+27,19,muted,"left",w-2*p,500);
 let note="Target mengikuti alokasi %T Config; seluruh staff terdaftar ditampilkan.";
 if(data.missingDates.length)note=`${data.missingDates.length} hari belum tercatat; aktual/gap masih sementara. `+note;
 if(Math.abs(data.shareTotal-1)>1e-7)note+=" Bobot staff belum 100%.";
 write(note,p,bottom+59,18,data.missingDates.length||Math.abs(data.shareTotal-1)>1e-7?red:muted,"left",w-2*p,600);
}
export async function fetchStaffComparison(period:string):Promise<TargetProgress>{
 const res=await fetch(`/api/report-target-progress?period=${encodeURIComponent(period)}&mode=monthly`,{cache:"no-store"});
 const data=await res.json() as TargetProgress&{error?:string};
 if(!res.ok||data.error||data.period!==period||data.mode!=="monthly"||!Array.isArray(data.staff)||!data.staff.length||!Array.isArray(data.missingDates))throw Error(data.error||"Target staff belum berhasil dimuat.");
 return data;
}
export async function makeStaffComparisonPicture(data:TargetProgress,mode:ComparisonMode,checkedAt:string):Promise<Blob>{
 const c=document.createElement("canvas"),{width,height}=staffComparisonSize(data,mode);c.width=width;c.height=height;
 const ctx=c.getContext("2d");if(!ctx)throw Error("Browser belum mendukung gambar report.");
 paintStaffComparison(ctx,data,mode,checkedAt);
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("Gambar gagal dibuat.")),"image/png"));
}
