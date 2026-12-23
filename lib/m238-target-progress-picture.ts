import {TARGET_LABELS,targetProgressMetric,type TargetProgress} from "./m238-target-progress";
import {TEAM_TARGET_KEYS,type TeamTargetKind} from "./m238-team-monthly-targets";
const format=new Intl.NumberFormat("id-ID",{maximumFractionDigits:0});
export const targetMoney=(n:number|null)=>n===null?"—":`Rp${format.format(n)}`;
export const targetPercent=(n:number|null)=>n===null?"—":`${n.toLocaleString("id-ID",{maximumFractionDigits:1})}%`;
export const targetDate=(date:string)=>new Date(date+"T00:00:00Z").toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
export async function targetProgressPicture(data:TargetProgress,key:TeamTargetKind|"combined",label:string){
 const combined=key==="combined";
 const c=document.createElement("canvas"),w=1440,p=36,h=combined?165:74,top=290,head=56;
 const rows=[data.store,...data.staff],bottom=top+head+rows.length*h;
 c.width=w;c.height=bottom+186;
 const x=c.getContext("2d");if(!x)throw Error("Gambar belum dapat dibuat.");
 x.fillStyle="#f3f6fc";x.fillRect(0,0,w,c.height);x.fillStyle="#fff";x.fillRect(16,16,w-32,c.height-32);
 const write=(s:string,at:number,y:number,size=25,color="#10172b",weight=650,align:CanvasTextAlign="left",width=w-2*p)=>{
  x.font=`${weight} ${size}px Arial`;x.fillStyle=color;x.textAlign=align;
  while(x.measureText(s).width>width&&size>20){size--;x.font=`${weight} ${size}px Arial`}
  if(x.measureText(s).width>width){let end=s.length;while(end>0&&x.measureText(s.slice(0,end)+"…").width>width)end--;s=s.slice(0,end)+"…"}
  x.fillText(s,at,y);
 };
 write("M238 · DIGIMAP PIM 2",p,62,24,"#0759f9",800);
 write(`Target ${data.mode==="weekly"?"Mingguan":"Bulanan"} · ${combined?"Gabungan":TARGET_LABELS[key]}`,p,120,44,"#10172b",800);
 write(label,p,171,30,"#0759f9",800);
 write(`${targetDate(data.from)} s.d. ${targetDate(data.to)}`,p,215,26,"#475569");
 write(data.asOf?`Aktual s.d. ${targetDate(data.asOf)}${data.live?" · termasuk penjualan live (belum cutoff)":""}`:"Aktual belum tersedia",p,253,24,"#475569");
 x.fillStyle="#e9f0ff";x.fillRect(p,top,w-2*p,head);
 if(combined){
  const width=(w-2*p)/4;
  TEAM_TARGET_KEYS.forEach((k,j)=>write(TARGET_LABELS[k],p+14+j*width,top+36,25,"#10172b",800));
  rows.forEach((r,i)=>{
   const y=top+head+i*h;
   x.fillStyle=i===0?"#dfebff":i%2?"#f8fafc":"#fff";x.fillRect(p,y,w-2*p,h-1);
   write(r.targetExempt?`${r.name} · Tanpa target`:r.name,p+14,y+32,28,"#10172b",800);
   TEAM_TARGET_KEYS.forEach((k,j)=>{
    const b=p+j*width,v=targetProgressMetric(r,k);
    if(j){x.fillStyle="#dbe5f2";x.fillRect(b,y+44,1,112)}
    const right=b+width-12;
    write("Target",b+14,y+62,22,"#475569");write(targetMoney(v.target),right,y+62,25,"#10172b",700,"right",width-104);
    write("Aktual",b+14,y+92,22,"#475569");write(targetMoney(v.actual),right,y+92,25,"#10172b",700,"right",width-104);
    write("Ach",b+14,y+119,22,"#475569");write(targetPercent(v.ach),right,y+119,23,"#475569",650,"right",width-104);
    write("Sisa",b+14,y+148,22,"#475569");write(targetMoney(v.gap),right,y+148,25,v.gap===null?"#475569":v.gap>0?"#b42318":"#187343",800,"right",width-104);
   });
  });
 }else{
 const columns=[{x:p+14,width:344},{x:672,width:251},{x:932,width:250},{x:1050,width:109},{x:w-p-14,width:290}];
 ["STAFF","TARGET","AKTUAL","ACH","SISA TARGET"].forEach((s,i)=>write(s,columns[i].x,top+36,22,"#10172b",800,i?"right":"left",columns[i].width));
 rows.forEach((r,i)=>{
  const y=top+head+i*h,v=targetProgressMetric(r,key);
  x.fillStyle=i===0?"#dfebff":i%2?"#f8fafc":"#fff";x.fillRect(p,y,w-2*p,h-1);
  [r.targetExempt?`${r.name} · Tanpa target`:r.name,targetMoney(v.target),targetMoney(v.actual),targetPercent(v.ach),targetMoney(v.gap)].forEach((s,j)=>write(s,columns[j].x,y+47,j?28:27,j===4&&v.gap!==null?(v.gap>0?"#b42318":"#187343"):"#10172b",i===0||j===4?800:650,j?"right":"left",columns[j].width));
 });
 }
 write("Sisa target = target periode − aktual (minimum Rp0). Target staff mengikuti bobot Config.",p,bottom+37,23,"#475569");
 if(data.missingDates.length)write(`Data belum tercatat untuk ${data.missingDates.length} hari; aktual dan sisa target masih sementara.`,p,bottom+76,23,"#b42318",750);
 if(data.staff.length===0||Math.abs(data.shareTotal-1)>1e-7)write(data.staff.length===0?"Daftar staff Config belum tersedia.":"Total bobot staff belum 100%; rincian tetap mengikuti Config.",p,bottom+110,22,"#b42318",750);
 if(data.missingTargetMonths?.length)write(`Target Config belum lengkap (${data.missingTargetMonths.join(", ")}); target yang tidak tersedia tidak dihitung.`,p,bottom+144,22,"#b42318",750);
 return new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("Gambar gagal dibuat.")),"image/png"));
}
