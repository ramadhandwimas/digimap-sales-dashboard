"use client";
import {useEffect,useRef,useState} from "react";
import {Share2,FileDown} from "lucide-react";
import {shareWasCancelled} from "@/lib/m238-share-cancelled";
type Staff={id:string;name:string;amount:number;device:number;accessories:number;vas:number;target?:number;targets?:{amount:number};qty:number;invoices:number;upt:number;atv:number};
type Overview={target:{amount:number;device:number;accessories:number;vas:number};summary:{amount:number;device:number;accessories:number;vas:number;qty:number;invoices:number;upt:number;atv:number};staff:Staff[]};
type Summary={from?:string;to?:string;summary:{totalSales:number;invoice:number;traffic:number;cvr:number;growthPct:number|null;trafficAvailable?:boolean;cvrAvailable?:boolean;cvrProvisional?:boolean;trafficCoveredDays?:number;trafficTotalDays?:number}};
const money=(n:number)=>"Rp"+new Intl.NumberFormat("id-ID",{maximumFractionDigits:0}).format(n);
const number=(n:number)=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(n);
const percent=(n:number)=>number(n)+"%";
type Photo={file:File;url:string;scope:string;created:number};
export default function PeriodShare({overview,range,label,summary,staffOnly=false}:{overview:Overview;range:{from:string;to:string};label:string;summary:Summary|null;staffOnly?:boolean}){
 const [photo,setPhoto]=useState<Photo|null>(null),[note,setNote]=useState(""),[busy,setBusy]=useState(false);
 const sequence=useRef(0),sharing=useRef(false);
 const scope=range.from+":"+range.to+":"+overview.summary.amount+":"+overview.summary.invoices+":"+overview.target.amount+":"+String(summary?.summary.traffic)+":"+String(summary?.summary.cvr)+":"+String(summary?.summary.growthPct);
 useEffect(()=>{sequence.current++;setPhoto(null);setBusy(false);setNote("");},[scope]);
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo.url)},[photo]);
 useEffect(()=>{const reset=()=>{sequence.current++;setPhoto(null);setBusy(false);setNote("Data berubah. Buat foto lagi.")};window.addEventListener("m238:data-activity",reset);return()=>{sequence.current++;window.removeEventListener("m238:data-activity",reset)}},[]);
 const displayed=photo?.scope===scope?photo:null;
 const prepare=async()=>{
  if(busy)return;setBusy(true);setNote("");setPhoto(null);const token=++sequence.current;
  try{
   const t=overview.summary, target=overview.target, staff=[...overview.staff].sort((a,b)=>b.amount-a.amount);
   const same=summary?.from===range.from&&summary?.to===range.to&&summary.summary.totalSales===t.amount&&summary.summary.invoice===t.invoices, metrics=same?summary?.summary:null;
   const W=1440,H=(staffOnly?230:590)+(staff.length+1)*52+94,c=document.createElement("canvas");c.width=W;c.height=H;
   const g=c.getContext("2d");if(!g)throw Error("Canvas tidak tersedia");
   const rect=(color:string,x:number,y:number,w:number,h:number,r=0)=>{g.fillStyle=color;g.beginPath();if(typeof g.roundRect==="function"){g.roundRect(x,y,w,h,r)}else{const radius=Math.max(0,Math.min(r,w/2,h/2));if(radius===0){g.rect(x,y,w,h)}else{g.moveTo(x+radius,y);g.arcTo(x+w,y,x+w,y+h,radius);g.arcTo(x+w,y+h,x,y+h,radius);g.arcTo(x,y+h,x,y,radius);g.arcTo(x,y,x+w,y,radius);g.closePath()}}g.fill()};
   const write=(s:string,x:number,y:number,size=24,color="#172337",bold=false,align:CanvasTextAlign="left",max?:number)=>{g.font=(bold?"700 ":"500 ")+size+"px Arial, sans-serif";g.fillStyle=color;g.textAlign=align;g.fillText(s,x,y,max)};
   rect("#eef2f8",0,0,W,H);rect("#1553c8",38,32,60,60,15);write("M",68,76,35,"#fff",true,"center");write("M238 / SALES UPDATE",116,50,19,"#154bb7",true);write("Digimap PIM 2",116,88,41,"#172337",true);
   write(label,38,137,27,"#526379",true);write(range.from===range.to?range.from:range.from+" s.d. "+range.to,38,170,22,"#526379");
   write("Foto dibuat "+new Intl.DateTimeFormat("id-ID",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date())+" WIB",W-40,65,20,"#526379",false,"right");
   let y=193;
   if(!staffOnly){
    rect("#1645ad",38,y,880,162,20);write("TOTAL SALES",65,y+37,22,"#dbe8ff",true);write(money(t.amount),65,y+98,53,"#fff",true,"left",818);write("Target "+(target.amount?money(target.amount):"—"),65,y+135,24,"#dbe8ff");write(target.amount?percent(t.amount/target.amount*100):"—",884,y+135,28,"#fff",true,"right");
    rect("#ffffff",936,y,466,162,20);write("TRAFFIC & CONVERSION",960,y+35,20,"#526379",true);write(metrics?.trafficAvailable?number(metrics.traffic):"—",960,y+95,43,"#172337",true);write(metrics?.cvrAvailable?percent(metrics.cvr):"—",1375,y+95,43,"#1553c8",true,"right");write(metrics?.cvrProvisional?"CVR sementara":"Traffic / CVR SF + SPW",960,y+132,19,"#526379");
    y+=180;
    for(const [i,name,value,tar] of [[0,"Device",t.device,target.device],[1,"Accessories",t.accessories,target.accessories],[2,"VAS",t.vas,target.vas]] as const){const x=38+i*459;rect("#fff",x,y,446,98,15);write(name,x+20,y+30,22,"#526379",true);write(money(value),x+20,y+68,30,"#172337",true,"left",406);write(tar?percent(value/tar*100):"—",x+426,y+88,16,"#1553c8",true,"right")}
    y+=110;rect("#fff",38,y,W-76,78,15);const kpis=[["Invoice",number(t.invoices)],["Qty",number(t.qty)],["UPT",number(t.upt)],["AR ACC",t.amount?percent(t.accessories/t.amount*100):"—"],["AR VAS",t.amount?percent(t.vas/t.amount*100):"—"],["Growth",metrics?.growthPct==null?"—":percent(metrics.growthPct)]];
    kpis.forEach(([k,v],i)=>{const x=60+i*226;write(k,x,y+28,18,"#526379");write(v,x,y+57,27,"#172337",true)});y+=94;
   }
   rect("#fff",38,y,W-76,(staff.length+1)*52+70,18);write("Pencapaian Staff · "+label,60,y+32,23,"#172337",true,"left",W-120);y+=51;
   const cols=[70,540,742,944,1100,1238,1380];rect("#e4ebf7",52,y,W-104,36,8);
   ["Staff","Sales","Target","ACC","VAS","Ach","UPT"].forEach((v,i)=>write(v,cols[i],y+25,18,"#526379",true,i?"right":"left"));
   y+=36;
   for(const [i,p] of staff.entries()){if(i%2===0)rect("#f2f5fa",52,y,W-104,49,2);const aim=p.targets?.amount??p.target??0;write(p.name,cols[0],y+31,20,"#172337",true,"left",285);write(money(p.amount),cols[1],y+31,20,"#172337",true,"right",178);write(aim?money(aim):"—",cols[2],y+31,19,"#526379",false,"right",184);write(money(p.accessories),cols[3],y+31,19,"#172337",false,"right",181);write(money(p.vas),cols[4],y+31,19,"#172337",false,"right",138);write(aim?percent(p.amount/aim*100):"—",cols[5],y+31,20,aim&&p.amount>=aim?"#087962":"#ad2544",true,"right");write(number(p.upt),cols[6],y+31,20,"#172337",true,"right");y+=52}
   write("SPW sales · SF traffic jika tersedia dan terverifikasi · — belum tersedia",38,H-25,18,"#526379");write("M238 · PERIOD REPORT",W-38,H-25,19,"#1553c8",true,"right");
   const blob=await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("Foto gagal dibuat")),"image/png"));
   if(sequence.current!==token)return;const file=new File([blob],"M238-"+(staffOnly?"Staff":"Sales")+"-"+range.from+"-"+range.to+".png",{type:"image/png"});setPhoto({file,url:URL.createObjectURL(file),scope,created:Date.now()});
  }catch(e){if(sequence.current===token)setNote(e instanceof Error?e.message:"Foto gagal dibuat.")}
  finally{if(sequence.current===token)setBusy(false)}
 };
 const share=async()=>{if(!displayed||sharing.current)return;if(Date.now()-displayed.created>=60000){setPhoto(null);setNote("Preview kedaluwarsa. Buat ulang.");return}sharing.current=true;try{const files=[displayed.file];if(navigator.share&&(!navigator.canShare||navigator.canShare({files})))await navigator.share({files,title:"M238 · "+label,text:"Digimap PIM 2 · "+label});else setNote("Unduh PNG dan kirim ke WhatsApp.")}catch(e){if(!shareWasCancelled(e))setNote("Share gagal. Gunakan Unduh PNG.")}finally{sharing.current=false}};
 return <div className="space-y-2"><strong>{staffOnly?"Foto Pencapaian Staff":"Foto Sales Report"}</strong><p className="text-sm">{label} · {range.from} s.d. {range.to}</p><button type="button" className="m238m-primary" disabled={busy} onClick={()=>void prepare()}>{busy?"Menyiapkan foto…":"Buat foto periode"}</button>{displayed?<><img className="w-full rounded-xl border" src={displayed.url} alt={"Preview report "+label}/><button type="button" className="m238m-primary" onClick={()=>void share()}><Share2 size={16}/> Share foto ke WhatsApp</button><a href={displayed.url} download={displayed.file.name} onClick={e=>{if(Date.now()-displayed.created>=60000){e.preventDefault();setPhoto(null);setNote("Preview kedaluwarsa. Buat ulang.")}}}><FileDown size={16}/> Unduh PNG</a></>:null}{note?<p role="status" className="text-sm">{note}</p>:null}</div>
}
