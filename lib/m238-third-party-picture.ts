export type ThirdPartyPhotoRow={name:string;qty:number;value:number};
export type ThirdPartyPhotoData={
 periodLabel:string;mode:"week"|"month"|"daily"|"range";supplier?:string;
 rows:ThirdPartyPhotoRow[];total:{qty:number;value:number};
};
const num=new Intl.NumberFormat("id-ID",{maximumFractionDigits:2});
const rupiah=(value:number)=>"Rp"+num.format(value);
export function thirdPartyPhotoPeriod(request:{mode:"week"|"month"|"daily"|"range";period:string;week:string;range:{from:string;to:string}|null},data:{mode?:string;month?:string;week?:string;from?:string;to?:string;periodLabel?:string}|null){
 if(!data?.periodLabel)return null;
 if(request.mode==="month")return data.mode==="month"&&data.month===request.period?data.periodLabel:null;
 if(request.range){
  if(data.mode!=="range"||data.from!==request.range.from||data.to!==request.range.to)return null;
  return [request.week,data.periodLabel].filter(Boolean).join(" · ");
 }
 return data.mode==="week"&&request.week&&data.week===request.week?data.periodLabel:null;
}
export async function thirdPartyPicture(data:ThirdPartyPhotoData):Promise<Blob>{
 const canvas=document.createElement("canvas");
 const w=1080,head=266,line=56,xName=68,xQty=706,xValue=1012;
 const h=head+(data.rows.length+1)*line+70;
 // Keep within mobile canvas limits without dropping rows.
 const scale=Math.min(1,Math.sqrt(15_000_000/(w*h)),16000/h);
 canvas.width=Math.floor(w*scale);canvas.height=Math.floor(h*scale);
 const ctx=canvas.getContext("2d");
 if(!ctx)throw Error("Canvas tidak tersedia");
 ctx.scale(scale,scale);
 const rect=(bg:string,x:number,y:number,width:number,height:number)=>{ctx.fillStyle=bg;ctx.fillRect(x,y,width,height)};
 const text=(s:string,x:number,y:number,color:string,fontSize:number,bold=false,right=false,width?:number)=>{
  ctx.fillStyle=color;ctx.font=`${bold?700:500} ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign=right?"right":"left";ctx.textBaseline="middle";
  if(width)ctx.fillText(s,x,y,width);else ctx.fillText(s,x,y);
 };
 rect("#f1f5f9",0,0,w,h);
 rect("#143472",0,0,w,200);
 text("DIGIMAP PIM 2  •  M238",xName,44,"#bfdbfe",24,true);
 text("Report Third Party",xName,92,"#ffffff",49,true);
 text((data.mode==="week"?"Mingguan":data.mode==="month"?"Bulanan":data.mode==="daily"?"Harian":"Rentang")+"  •  "+data.periodLabel,xName,144,"#dbeafe",27,false,false,944);
 text(data.supplier?"Penjualan Staff  •  "+data.supplier:"Ringkasan Semua Vendor",xName,178,"#ffffff",23,true,false,944);
 rect("#dbeafe",48,214,984,52);
 text(data.supplier?"Nama Staff":"Vendor",xName,240,"#17376e",23,true);
 text("Qty",xQty,240,"#17376e",23,true,true);
 text("Value",xValue,240,"#17376e",23,true,true);
 data.rows.forEach((r,i)=>{
  const y=head+i*line;
  rect(i%2===0?"#ffffff":"#eff6ff",48,y,984,line);
  text(r.name,xName,y+line/2,"#13233e",28,true,false,515);
  text(num.format(r.qty),xQty,y+line/2,"#13233e",27,false,true);
  text(rupiah(r.value),xValue,y+line/2,"#13233e",27,true,true);
 });
 const y=head+data.rows.length*line;
 rect("#143472",48,y,984,line);
 text("Total",xName,y+line/2,"#ffffff",27,true);
 text(num.format(data.total.qty),xQty,y+line/2,"#ffffff",27,true,true);
 text(rupiah(data.total.value),xValue,y+line/2,"#ffffff",27,true,true);
 text("Sumber: Data Copas • M238",xName,h-30,"#435573",22);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("PNG tidak tersedia")),"image/png"));
}
