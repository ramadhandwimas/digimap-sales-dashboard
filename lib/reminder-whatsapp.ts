// Reminder photo data is derived from verified reminder results only.
type MissingLobRow={name:string;label:string;on:number[];cover:number[];unknown:number[]};
type MissingLobSummary={from:string;date:string;rows:MissingLobRow[]};
export type ReminderPhotoData={
 title:string;date:string;count:string;filename:string;
 sections:{title:string;rows:{name:string;detail?:string}[];neutral?:boolean}[];
};
const clean=(v:string)=>v.trim().replace(/[\r\n]+/g," ");
const displayDate=(date:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(date+"T00:00:00+07:00"));
export function cxReminderPicture(date:string,missing:readonly {name:string}[],verified:boolean):ReminderPhotoData|null{
 if(!verified||!missing.length)return null;
 const names=missing.map(row=>clean(row.name)).filter(Boolean);
 if(!names.length)return null;
 return {title:"REMINDER CX & NEW MEMBER",date:displayDate(date),count:names.length+" staff belum isi",filename:"M238-Reminder-CX-"+date+".png",
  sections:[{title:"Staff terjadwal masuk yang belum isi",rows:names.map(name=>({name}))}]};
}
export function feedbackReminderPicture(date:string,missing:readonly {name:string}[],verified:boolean):ReminderPhotoData|null{
 if(!verified||!missing.length)return null;
 const names=missing.map(row=>clean(row.name)).filter(Boolean);
 if(!names.length)return null;
 return {title:"REMINDER FEEDBACK",date:displayDate(date),count:names.length+" staff belum isi",filename:"M238-Reminder-Feedback-"+date+".png",
  sections:[{title:"Staff masuk belum achieve dan wajib feedback",rows:names.map(name=>({name}))}]};
}
export function lobReminderPicture(summary:MissingLobSummary|null,verified:boolean):ReminderPhotoData|null{
 if(!verified||!summary)return null;
 const champions=summary.rows.filter(row=>row.on.length);
 const coverage=summary.rows.filter(row=>row.cover.length);
 const unknown=summary.rows.filter(row=>row.unknown.length);
 if(!champions.length&&!coverage.length)return null;
 const sections:ReminderPhotoData["sections"]=[];
 if(champions.length)sections.push({title:"Champion belum report",rows:champions.map(row=>({name:clean(row.name),detail:clean(row.label)+" • Tgl "+row.on.join(", ")}))});
 if(coverage.length)sections.push({title:"Report Store belum masuk (Champion OFF / tugas lain)",rows:coverage.map(row=>({name:clean(row.label),detail:"Tgl "+row.cover.join(", ")}))});
 if(unknown.length)sections.push({title:"Jadwal belum terverifikasi (bukan reminder pribadi)",neutral:true,rows:unknown.map(row=>({name:clean(row.label),detail:"Tgl "+row.unknown.join(", ")}))});
 const count=[...champions.map(row=>row.on.length),...coverage.map(row=>row.cover.length)].reduce((a,b)=>a+b,0);
 return {title:"REMINDER LOB CHAMPION",date:summary.from===summary.date?displayDate(summary.date):displayDate(summary.from)+" – "+displayDate(summary.date),count:count+" laporan belum masuk (terverifikasi)",filename:"M238-Reminder-LOB-"+summary.date+".png",sections};
}

const WIDTH=1000, PAD=44, INNER=WIDTH-PAD*2;
function lines(ctx:CanvasRenderingContext2D,value:string,limit:number):string[]{
 const result:string[]=[];let line="";
 for(const word of value.split(/\s+/).filter(Boolean)){
  if(line&&ctx.measureText(line+" "+word).width<=limit){line+=" "+word;continue}
  if(line){result.push(line);line=""}
  for(const character of word){
   if(line&&ctx.measureText(line+character).width>limit){result.push(line);line=""}
   line+=character;
  }
 }
 if(line)result.push(line);
 return result;
}
const font=(size:number,weight=500)=>weight+" "+size+"px Arial, sans-serif";
const rounded=(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string)=>{
 ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();ctx.fill();
};
// Render synchronously inside the share click to retain the iOS user gesture.
export function renderReminderPhoto(data:ReminderPhotoData):{file:File;url:string}{
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
 if(!ctx)throw new Error("PNG tidak dapat dibuat.");
 const wrap=(value:string,size:number,weight:number,maxWidth:number)=>{ctx.font=font(size,weight);return lines(ctx,value,maxWidth)};
 const title=wrap(data.title,42,800,INNER);
 const date=wrap(data.date,28,500,INNER);
 const count=wrap(data.count,35,800,INNER-52);
 const sections=data.sections.map(section=>{
  const heading=wrap(section.title,28,800,INNER-56);
  const rows=section.rows.map(row=>{
   const names=wrap(row.name,34,700,INNER-90),details=row.detail?wrap(row.detail,27,500,INNER-90):[];
   return {names,details,height:names.length*43+details.length*36+40+(details.length?4:0)};
  });
  return {heading,rows,neutral:section.neutral,height:28+heading.length*37+12+rows.reduce((total,row)=>total+row.height,0)+16};
 });
 const headerHeight=82+title.length*51+date.length*37+22;
 const countHeight=count.length*44+44;
 const height=PAD+headerHeight+countHeight+24+sections.reduce((total,section)=>total+section.height+22,0)+66;
 canvas.width=WIDTH;canvas.height=height;
 ctx.fillStyle="#eef2fa";ctx.fillRect(0,0,WIDTH,height);
 ctx.textBaseline="top";
 const draw=(list:string[],x:number,y:number,size:number,weight:number,color:string,step:number)=>{
  ctx.font=font(size,weight);ctx.fillStyle=color;
  for(const line of list){ctx.fillText(line,x,y);y+=step}
  return y;
 };
 let y=PAD;
 draw(["M238  /  DIGIMAP PIM 2"],PAD,y,25,800,"#2353c9",32);y+=42;
 y=draw(title,PAD,y,42,800,"#172642",51);
 y=draw(date,PAD,y+5,28,500,"#52647b",37)+22;
 rounded(ctx,PAD,y,INNER,countHeight,20,"#1c46b6");
 draw(count,PAD+26,y+22,35,800,"#ffffff",44);y+=countHeight+24;
 for(const section of sections){
  rounded(ctx,PAD,y,INNER,section.height,18,"#ffffff");
  let rowY=draw(section.heading,PAD+28,y+28,28,800,section.neutral?"#64748b":"#244bb0",37)+12;
  section.rows.forEach((row,i)=>{
   if(i){ctx.fillStyle="#e6ebf3";ctx.fillRect(PAD+28,rowY,INNER-56,2)}
   rounded(ctx,PAD+30,rowY+28,9,9,4,section.neutral?"#94a3b8":"#d97706");
   let nameY=draw(row.names,PAD+54,rowY+20,34,700,"#172642",43);
   if(row.details.length)draw(row.details,PAD+54,nameY+4,27,500,"#52647b",36);
   rowY+=row.height;
  });
  y+=section.height+22;
 }
 draw(["Mohon segera lengkapi report yang belum masuk."],PAD,y+14,25,500,"#52647b",31);
 const url=canvas.toDataURL("image/png");
 if(!url.startsWith("data:image/png;base64,"))throw new Error("PNG tidak dapat dibuat.");
 const binary=atob(url.slice(url.indexOf(",")+1)),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return {url,file:new File([bytes],data.filename,{type:"image/png"})};
}
