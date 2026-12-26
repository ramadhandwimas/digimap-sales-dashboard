import {staffAttachRate,arPercentText,staffAchievementModeLabel,type AchievementReport} from "./staff-achievement-report";
const money=(v:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(v);
const color=(v:number|null,target:number)=>v===null?"#64748b":v>=target?"#087443":"#c42e39";
export async function staffARPicture(data:AchievementReport){
 const rows=[...data.staff,data.total],c=document.createElement("canvas");
 const w=1540,p=42,top=244,head=66,rh=76;
 c.width=w;c.height=top+head+rows.length*rh+122+(data.warnings.length?34:0);
 const x=c.getContext("2d");if(!x)throw Error("Gambar belum dapat dibuat.");
 x.fillStyle="#eef3f9";x.fillRect(0,0,w,c.height);x.fillStyle="#fff";x.fillRect(16,16,w-32,c.height-32);
 x.fillStyle="#1f50be";x.font="800 22px Arial";x.fillText("M238 · DIGIMAP PIM 2",p,64);
 x.fillStyle="#111c32";x.font="800 43px Arial";x.fillText("Staff Sales & Attach Rate",p,119);
 x.fillStyle="#64748b";x.font="600 25px Arial";x.fillText(`${staffAchievementModeLabel(data.mode)} · ${data.from===data.to?data.to:`${data.from} s.d. ${data.to}`}`,p,159);
 x.fillStyle="#e9f1ff";x.fillRect(p,183,w-2*p,44);x.fillStyle="#1749ad";x.font="800 22px Arial";x.fillText("TARGET AR   ·   ACC 10%     ·     VAS 5%  dari total value pencapaian",p+15,212);
 const cols=[["STAFF",0,345],["TOTAL VALUE",345,272],["ACC VALUE",617,245],["AR ACC",862,143],["VAS VALUE",1005,245],["AR VAS",1250,206]] as const;
 const left=(v:number)=>p+v, wtable=w-2*p;
 const fit=(value:string,xx:number,y:number,width:number,right:boolean,size=24,weight=700)=>{let z=size;x.font=`${weight} ${z}px Arial`;while(x.measureText(value).width>width&&z>17)x.font=`${weight} ${--z}px Arial`;x.textAlign=right?"right":"left";x.fillText(value,xx,y);x.textAlign="left"};
 x.fillStyle="#172841";x.fillRect(p,top,wtable,head);x.fillStyle="#fff";
 for(const [i,[label,start,width]] of cols.entries())fit(label,left(start)+(i?width-11:12),top+40,width-22,i>0,21,800);
 rows.forEach((person,i)=>{
  const r=staffAttachRate(person),y=top+head+i*rh,total=person.id==="TOTAL";
  x.fillStyle=total?"#e8f1ff":i%2?"#f7f9fc":"#fff";x.fillRect(p,y,wtable,rh-1);
  const cells=[person.name,money(r.totalValue),money(r.accessories),arPercentText(r.accAR),money(r.vas),arPercentText(r.vasAR)];
  cols.forEach(([,start,width],j)=>{
   x.fillStyle=j===3?color(r.accAR,10):j===5?color(r.vasAR,5):"#142039";
   fit(cells[j],left(start)+(j?width-11:12),y+(j===2||j===4?32:46),width-22,j>0,j===0?22:24,total?800:700);
   if(j===2||j===4){const target=j===2?r.accTarget:r.vasTarget;x.fillStyle="#64748b";fit(target===null?"Target —":"Target "+money(target),left(start)+width-11,y+57,width-22,true,16,500)}
  });
 });
 const bottom=top+head+rows.length*rh;
 x.fillStyle="#64748b";x.font="600 19px Arial";x.fillText("AR = value ACC atau VAS ÷ total value aktual. Hijau mencapai target, merah di bawah target; — jika total ≤ 0.",p,bottom+36);
 x.font="500 17px Arial";x.fillText(data.source.startsWith("PREVIEW")?"PREVIEW · angka ilustrasi, bukan data toko":data.mode==="daily"?"MTD mengikuti sumber Data Copas/cutoff laporan staff.":"Sumber: laporan penjualan staff sesuai tanggal.",p,bottom+67);
 if(data.warnings.length)x.fillText(`Ada ${data.warnings.length} catatan data; periksa sebelum membagikan.`,p,bottom+94);
 return new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("Gambar AR gagal dibuat.")),"image/png"));
}
