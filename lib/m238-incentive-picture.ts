export const incentiveCategories=["mac","iphone","ipad","watch","accessories","qoala"] as const;
type Category=typeof incentiveCategories[number];
export type IncentiveRow={id:string;name:string;incentive:Record<Category|"total",number>;qty:Record<Category,number>};
export type IncentiveData={from:string;to:string;total:number;rows:IncentiveRow[]};
export type IncentiveMode="summary"|"detail";
export const incentiveModeLabels={summary:"Ringkas",detail:"Detail LOB"} as const;
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
const amount=(v:number)=>Math.round(v).toLocaleString("id-ID");
const money=(v:number)=>"Rp "+amount(v);
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]!));
const date=(v:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(v+"T00:00:00Z"));
export function incentivePictureRows(data:IncentiveData){
 const staff=[...data.rows].sort((a,b)=>b.incentive.total-a.incentive.total||a.name.localeCompare(b.name,"id"));
 if(!staff.length||!Number.isFinite(data.total)||staff.some(r=>!r.name?.trim()||!r.incentive||[...incentiveCategories,"total" as const].some(k=>!Number.isFinite(r.incentive[k])||r.incentive[k]<0)||Math.abs(sum(incentiveCategories.map(k=>r.incentive[k]))-r.incentive.total)>0.01))throw Error("Rincian incentive belum lengkap. Perbarui data sebelum share.");
 const totals=Object.fromEntries([...incentiveCategories,"total" as const].map(key=>[key,sum(staff.map(r=>r.incentive[key]))])) as IncentiveRow["incentive"];
 if(Math.abs(totals.total-data.total)>0.01)throw Error("Total incentive belum sesuai rincian staff. Perbarui data sebelum share.");
 return{staff,totals,device:sum(incentiveCategories.slice(0,4).map(k=>totals[k])),earning:staff.filter(r=>r.incentive.total>0).length};
}
export function incentivePictureSvg(data:IncentiveData,mode:IncentiveMode,createdAt:string,example=false){
 const {staff,totals,device,earning}=incentivePictureRows(data);
 const width=mode==="detail"?1680:1200,pad=32,rowH=64,tableY=286,bodyY=tableY+54,totalY=bodyY+staff.length*rowH,height=totalY+130;
 const ink="#152842",muted="#5a6f86",blue="#2459bd",teal="#0c725f",white="#ffffff",parts:string[]=[];
 const box=(x:number,y:number,w:number,h:number,fill:string,r=0)=>parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`);
 const write=(s:string,x:number,y:number,size:number,fill=ink,weight=600,anchor="start",max=Infinity)=>{
  // Trim font size for long names/large nominal values before rendering.
  const fit=Math.max(13,Math.min(size,Math.floor(max/Math.max(1,s.length*.58))));
  parts.push(`<text x="${x}" y="${y}" font-size="${fit}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}" font-family="Arial, sans-serif">${esc(s)}</text>`);
 };
 box(0,0,width,height,"#f4f7fb");box(0,0,width,9,blue);
 write("M238  /  DIGIMAP PIM 2",pad,43,23,blue,700);
 write(example?"CONTOH  ·  DATA SIMULASI":"ESTIMASI  ·  INTERNAL",width-pad,43,20,muted,700,"end");
 write("INCENTIVE STAFF",pad,88,43,ink,800);
 write(`${date(data.from)} – ${date(data.to)}`,pad,120,23,muted,600);
 const bw=(width-2*pad-36)/4,summary=[["TOTAL INCENTIVE",money(totals.total)],["DEVICE",money(device)],["ACCESSORIES",money(totals.accessories)],["QOALA",money(totals.qoala)]];
 summary.forEach(([label,val],i)=>{const x=pad+i*(bw+12),active=i===0;box(x,143,bw,102,active?blue:white,15);write(label,x+17,175,17,active?"#e3ecff":muted,700);write(val,x+17,218,30,active?white:ink,800,"start",bw-34)});
 write(`${staff.length} staff · ${earning} dengan incentive · Urut total terbesar · Nominal dalam Rp`,pad,271,20,muted,600,"start",width-2*pad);
 const cols=mode==="summary"?[{head:"#",w:52},{head:"STAFF",w:310},{head:"DEVICE",w:190},{head:"ACC",w:165},{head:"QOALA",w:165},{head:"TOTAL",w:254}]:
 [{head:"#",w:52},{head:"STAFF",w:310},{head:"MAC",w:155},{head:"IPHONE",w:185},{head:"IPAD",w:155},{head:"WATCH",w:155},{head:"ACC",w:190},{head:"QOALA",w:180},{head:"TOTAL",w:234}];
 // Keep the table exactly inside the image, independent of mode.
 const unit=(width-2*pad)/sum(cols.map(c=>c.w)),widths=cols.map(c=>c.w*unit),xs=widths.map((_,i)=>pad+sum(widths.slice(0,i)));
 box(pad,tableY,width-2*pad,54,"#1b3658",10);
 cols.forEach(({head},i)=>write(head,i===0?xs[i]+widths[i]/2:i===1?xs[i]+14:xs[i]+widths[i]-15,tableY+34,19,white,700,i===0?"middle":i===1?"start":"end",widths[i]-20));
 const values=(v:IncentiveRow["incentive"])=>mode==="summary"?[sum(incentiveCategories.slice(0,4).map(k=>v[k])),v.accessories,v.qoala,v.total]:[...incentiveCategories.map(k=>v[k]),v.total];
 const paintRow=(name:string,n:string,inc:IncentiveRow["incentive"],y:number,i:number,total=false)=>{
  box(pad,y,width-2*pad,rowH,total?"#dcefe9":i%2?"#f8fafd":white);
  box(xs[cols.length-1],y,widths[cols.length-1],rowH,total?"#bee5d8":"#e9f1fe");
  write(n,xs[0]+widths[0]/2,y+39,20,muted,700,"middle",widths[0]-8);
  write(name,xs[1]+14,y+39,23,ink,total?800:700,"start",widths[1]-25);
  values(inc).forEach((v,j)=>{const col=j+2,last=col===cols.length-1;write(amount(v),xs[col]+widths[col]-15,y+39,last?26:22,v===0?muted:last?teal:ink,last||total?800:600,"end",widths[col]-25)});
  box(pad,y+rowH-1,width-2*pad,1,"#e2e8f0");
 };
 staff.forEach((r,i)=>paintRow(r.name,String(i+1),r.incentive,bodyY+i*rowH,i));
 paintRow("TOTAL TIM","",totals,totalY,0,true);
 const stamp=new Date(createdAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false});
 write("Estimasi dari Data Copas · bukan incentive yang sudah dicairkan.",pad,totalY+92,20,muted,600);
 write(example?"Simulasi, bukan data staff asli.":`Dibuat ${stamp} WIB`,width-pad,totalY+117,18,muted,500,"end");
 return {width,height,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`};
}
export async function makeIncentivePicture(data:IncentiveData,mode:IncentiveMode,createdAt:string):Promise<Blob>{
 const {width,height,svg}=incentivePictureSvg(data,mode,createdAt);
 const c=document.createElement("canvas");c.width=width;c.height=height;const ctx=c.getContext("2d");if(!ctx)throw Error("Browser belum mendukung gambar.");
 const img=new Image(),url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml;charset=utf-8"}));
 try{await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Gambar incentive belum bisa dibuat."));img.src=url});ctx.drawImage(img,0,0);}
 finally{URL.revokeObjectURL(url)}
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("Gambar incentive belum bisa dibuat.")),"image/png"));
}
