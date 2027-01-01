import type {MonthlyTeamTargets} from "./m238-team-monthly-targets";

const KEYS=["amount","device","accessories","vas"] as const;
const LABELS=["VALUE","DEVICE","ACC","VAS"] as const;
const money=(n:number|null)=>n===null?"—":`Rp ${n.toLocaleString("id-ID")}`;
const monthLabel=(period:string)=>new Date(period+"-01T00:00:00Z").toLocaleDateString("id-ID",{month:"long",year:"numeric",timeZone:"UTC"});

export function staffTargetOnlySize(data:MonthlyTeamTargets){
 return {width:1560,height:266+(data.staff.length+1)*68+92,row:68};
}

export function paintStaffTargetOnly(ctx:CanvasRenderingContext2D,data:MonthlyTeamTargets,checkedAt:string){
 const {width:w,height,row:h}=staffTargetOnlySize(data),p=32,right=w-p,ink="#17263b",muted="#65768b",blue="#1e58cd";
 const rect=(x:number,y:number,ww:number,hh:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,ww,hh)};
 const write=(v:string,x:number,y:number,size:number,color=ink,align:CanvasTextAlign="left",max=1000,weight=700)=>{
  ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillStyle=color;ctx.font=`${weight} ${size}px Arial, sans-serif`;
  while(ctx.measureText(v).width>max&&size>12){size--;ctx.font=`${weight} ${size}px Arial, sans-serif`}
  ctx.fillText(v,x,y,max);
 };
 rect(0,0,w,height,"#f1f5fb");rect(0,0,w,10,blue);
 write("M238  /  DIGIMAP PIM 2",p,42,23,blue);
 write("TARGET BULANAN STAFF",p,84,40,ink,"left",900);
 write(monthLabel(data.period),right,42,25,ink,"right",450);
 const current=new Date(checkedAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false});
 write(`Dibuat ${current} WIB`,right,82,19,muted,"right",450,500);
 const bw=(w-2*p-21*3)/4;
 KEYS.forEach((k,i)=>{const x=p+i*(bw+21);rect(x,112,bw,92,i===0?"#214c9b":"#ffffff");write(`TARGET TOKO ${LABELS[i]}`,x+16,136,19,i===0?"#cfddff":muted);write(money(data.store[k]),x+16,175,32,i===0?"#ffffff":ink,"left",bw-32,800)});
 const widths=[350,315,315,258,258],xs=widths.map((_,i)=>p+widths.slice(0,i).reduce((a,b)=>a+b,0));
 rect(p,222,w-2*p,44,"#1c3d75");
 ["STAFF",...LABELS].forEach((label,i)=>write(label,i===0?xs[i]+16:xs[i]+widths[i]-16,244,22,"#ffffff",i===0?"left":"right",widths[i]-28));
 const staff=[...data.staff].sort((a,b)=>a.name.localeCompare(b.name,"id"));
 const rows=[{name:"TOTAL ALOKASI STAFF",targets:data.allocated,targetExempt:false},...staff];
 rows.forEach((r,i)=>{
  const y=266+i*h;
  rect(p,y,w-2*p,h-2,i===0?"#dfebff":i%2?"#ffffff":"#f8fafd");
  write(r.name,p+14,y+h/2,25,ink,"left",widths[0]-28,800);
  KEYS.forEach((k,j)=>write(r.targetExempt?(j===0?"Tanpa target":"—"):money(r.targets[k]),xs[j+1]+widths[j+1]-16,y+h/2,26,r.targetExempt||r.targets[k]===null?muted:ink,"right",widths[j+1]-28,i===0?800:600));
 });
 const bottom=266+rows.length*h;
 write(`Target sesuai alokasi bobot Config · ${staff.length} staff · — = target belum tersedia.`,p,bottom+28,20,muted,"left",w-2*p,500);
 if(Math.abs(data.shareTotal-1)>1e-7)write("Bobot staff belum 100%; total alokasi dapat berbeda dari target toko.",p,bottom+60,19,"#a44b14","left",w-2*p,600);
}

const validTargets=(value:unknown):boolean=>!!value&&typeof value==="object"&&KEYS.every(k=>{const n=(value as Record<string,unknown>)[k];return n===null||(typeof n==="number"&&Number.isSafeInteger(n)&&n>=0)});

export async function fetchStaffTargetOnly(period:string):Promise<MonthlyTeamTargets>{
 const res=await fetch(`/api/team-monthly-targets?period=${encodeURIComponent(period)}`,{cache:"no-store"});
 const data=await res.json() as MonthlyTeamTargets&{error?:string};
 if(!res.ok||data.error||data.period!==period||!validTargets(data.store)||!validTargets(data.allocated)||!Number.isFinite(data.shareTotal)||!Array.isArray(data.staff)||!data.staff.length||data.staff.some(r=>!r||typeof r.name!=="string"||!r.name.trim()||!validTargets(r.targets)))throw Error(data.error||"Target staff belum berhasil dimuat.");
 return data;
}
export async function makeStaffTargetOnlyPicture(data:MonthlyTeamTargets,checkedAt:string):Promise<Blob>{
 const c=document.createElement("canvas"),{width,height}=staffTargetOnlySize(data);c.width=width;c.height=height;
 const ctx=c.getContext("2d");if(!ctx)throw Error("Browser belum mendukung gambar report.");
 paintStaffTargetOnly(ctx,data,checkedAt);
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("Gambar gagal dibuat.")),"image/png"));
}
