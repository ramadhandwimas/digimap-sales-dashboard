import type {CategoryShareInput} from "./m238-home-category-share";
import type {OverviewCategoryGroup,OverviewProduct} from "./m238-category-products";

type PictureRow={kind:"summary";group:OverviewCategoryGroup}|{kind:"group";group:OverviewCategoryGroup;continued:boolean}|{kind:"product";product:OverviewProduct}|{kind:"empty";message:string};
export type CategoryPicturePage={rows:PictureRow[];index:number;count:number};
const formatNum=new Intl.NumberFormat("id-ID",{maximumFractionDigits:3});
const formatMoney=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const money=(v:number)=>formatMoney.format(v).replace(/\s+/g,"");
const clean=(s:string)=>String(s??"").replace(/\s+/g," ").trim();

// A selected category should be one readable report image whenever its full
// set fits. Only split for genuinely long reports or canvas limits.
const MAX_CARD_ROWS=48,MAX_CARD_BODY_HEIGHT=3500;
export function buildHomeCategoryPicturePages(input:CategoryShareInput,measureRow?:(row:PictureRow)=>number):CategoryPicturePage[]{
 const pages:PictureRow[][]=[];let rows:PictureRow[]=[],bodyHeight=0;
 const rowHeight=(row:PictureRow)=>measureRow?measureRow(row):row.kind==="product"?Math.max(78,24+Math.max(1,Math.ceil(row.product.name.length/38))*31+(row.product.article?24:0)):row.kind==="group"?56:76;
 const fits=(next:PictureRow[])=>rows.length+next.length<=MAX_CARD_ROWS&&bodyHeight+next.reduce((height,row)=>height+rowHeight(row),0)<=MAX_CARD_BODY_HEIGHT;
 const append=(row:PictureRow)=>{rows.push(row);bodyHeight+=rowHeight(row)};
 const flush=()=>{if(rows.length){pages.push(rows);rows=[];bodyHeight=0}};
 if(input.mode==="summary"){
  for(const group of input.groups){const row:PictureRow={kind:"summary",group};if(rows.length&&!fits([row]))flush();append(row)}
 }else{
  for(const group of input.groups){
   const products=group.products||[];
   const header:PictureRow={kind:"group",group,continued:false};
   const first:PictureRow=products.length?{kind:"product",product:products[0]}:{kind:"empty",message:"Belum ada penjualan produk"};
   if(rows.length&&!fits([header,first]))flush();
   append(header);append(first);
   for(const product of products.slice(1)){
    const row:PictureRow={kind:"product",product};
    if(!fits([row])){flush();append({kind:"group",group,continued:true})}
    append(row);
   }
  }
 }
 if(!rows.length&&!pages.length)append({kind:"empty",message:"Belum ada penjualan pada periode ini"});
 flush();
 return pages.map((rows,index)=>({rows,index,count:pages.length}));
}

const W=1080,P=32,TABLE_Y=350,HEADER_H=49,INK="#142238",MUTED="#66748b",BLUE="#204bb2",PALE="#e8eef9";
function wrap(ctx:CanvasRenderingContext2D,text:string,width:number,size:number,weight=600){
 ctx.font=`${weight} ${size}px Arial, sans-serif`;
 const lines:string[]=[];let line="";
 for(const word of clean(text).split(" ")){
  const candidate=line?line+" "+word:word;
  if(ctx.measureText(candidate).width<=width){line=candidate;continue}
  if(line){lines.push(line);line=""}
  let part="";for(const char of word){if(part&&ctx.measureText(part+char).width>width){lines.push(part);part=""}part+=char}line=part;
 }
 if(line)lines.push(line);
 return lines.length?lines:["—"];
}
function rowLayout(ctx:CanvasRenderingContext2D,row:PictureRow){
 if(row.kind==="product"){
  const name=wrap(ctx,row.product.name,565,27,700),sku=row.product.article?wrap(ctx,row.product.article,565,20,500):[];
  return{row,height:Math.max(78,24+name.length*31+sku.length*24),name,sku};
 }
 if(row.kind==="summary"||row.kind==="group"){
  const name=wrap(ctx,row.group.label+(row.kind==="group"&&row.continued?" (lanjutan)":""),565,row.kind==="group"?24:29,800);
  return{row,height:Math.max(row.kind==="group"?56:76,24+name.length*33),name,sku:[]};
 }
 return{row,height:64,name:wrap(ctx,row.message,870,24,500),sku:[]};
}
export function homeCategoryPictureSize(ctx:CanvasRenderingContext2D,page:CategoryPicturePage){
 return{width:W,height:TABLE_Y+HEADER_H+page.rows.reduce((sum,row)=>sum+rowLayout(ctx,row).height,0)+80};
}
export function paintHomeCategoryPicture(ctx:CanvasRenderingContext2D,input:CategoryShareInput,page:CategoryPicturePage){
 const {height:H}=homeCategoryPictureSize(ctx,page);
 const rect=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 const box=(x:number,y:number,w:number,h:number,color:string,r=20)=>{ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();ctx.fill()};
 const text=(value:string,x:number,y:number,size:number,color=INK,weight=600,align:CanvasTextAlign="left",max=1000)=>{
  let s=size;ctx.font=`${weight} ${s}px Arial, sans-serif`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";
  while(ctx.measureText(value).width>max&&s>16){s--;ctx.font=`${weight} ${s}px Arial, sans-serif`};
  ctx.fillText(value,x,y,max)
 };
 rect(0,0,W,H,"#eef2f8");
 box(P,26,66,66,BLUE,17);box(P+15,58,9,20,"#fff",4);box(P+29,46,9,32,"#fff",4);box(P+43,36,9,42,"#80d2ff",4);
 text("M238 / SALES UPDATE",116,41,22,BLUE,800,"left",620);
 text("Digimap PIM 2",116,76,40,INK,800,"left",670);
 text(input.periodLabel,1048,75,25,MUTED,600,"right",330);
 const title=clean(input.groupLabel||input.categoryLabel).toUpperCase();
 box(P,112,1016,180,BLUE,23);
 text(`TOTAL PENJUALAN ${title}`,P+24,146,24,"#dce8ff",800,"left",970);
 text(money(input.total),P+24,209,57,"#ffffff",800,"left",700);
 text(input.mode==="products"?"Detail produk terjual":"Ringkasan per kategori",P+24,260,22,"#e0ebff",500,"left",690);
 rect(792,175,2,94,"#7193e9");
 text(formatNum.format(input.qty),818,214,45,"#ffffff",800,"left",204);
 text(input.unit.toUpperCase(),818,260,23,"#dce8ff",700,"left",204);
 text(input.mode==="summary"?"Rincian Kategori":`Detail Produk • ${title}`,P,326,29,INK,800,"left",900);
 const bodyH=H-TABLE_Y-60;
 box(P,TABLE_Y,1016,bodyH,"#fff",19);
 box(P+10,TABLE_Y+8,996,HEADER_H-8,PALE,10);
 text(input.mode==="summary"?"Kategori":"Produk / SKU",P+24,TABLE_Y+28,21,MUTED,800,"left",570);
 text("Qty",784,TABLE_Y+28,21,MUTED,800,"right",110);
 text("Nominal",1022,TABLE_Y+28,21,MUTED,800,"right",220);
 let y=TABLE_Y+HEADER_H;
 page.rows.forEach((row,index)=>{
  const layout=rowLayout(ctx,row),h=layout.height;
  if(row.kind==="group"){
   rect(P+10,y,996,h-2,"#dbe7fb");
   layout.name.forEach((line,i)=>text(line,P+24,y+(h-(layout.name.length-1)*33)/2+i*33,24,BLUE,800,"left",570));
   text(formatNum.format(row.group.qty),784,y+h/2,24,BLUE,800,"right",110);
   text(money(row.group.value),1022,y+h/2,24,BLUE,800,"right",220);
  }else if(row.kind==="empty"){
   layout.name.forEach((line,i)=>text(line,P+24,y+22+i*26,24,MUTED,500,"left",870));
  }else{
   rect(P+10,y,996,h-2,index%2?"#f6f8fc":"#fff");
   const nameY=row.kind==="summary"?y+(h-(layout.name.length-1)*31)/2:y+18;
   layout.name.forEach((line,i)=>text(line,P+24,nameY+i*31,row.kind==="summary"?29:27,INK,700,"left",565));
   layout.sku.forEach((line,i)=>text(line,P+24,nameY+layout.name.length*31+i*24,20,MUTED,500,"left",565));
   const data=row.kind==="summary"?row.group:row.product;
   text(formatNum.format(data.qty),784,y+h/2,27,INK,700,"right",110);
   text(money(data.value),1022,y+h/2,27,INK,800,"right",220);
  }
  y+=h;
 });
 text("Sumber: Data Copas (SPW) • M238",P,H-25,19,MUTED,500,"left",800);
 text(`Hal. ${page.index+1}/${page.count}`,1048,H-25,19,BLUE,800,"right",210);
}
export async function makeHomeCategoryPictures(input:CategoryShareInput):Promise<File[]>{
 const measuringCanvas=document.createElement("canvas"),measuringContext=measuringCanvas.getContext("2d");
 if(!measuringContext)throw Error("Canvas tidak tersedia.");
 const pages=buildHomeCategoryPicturePages(input,row=>rowLayout(measuringContext,row).height),files:File[]=[];
 const safe=(name:string)=>name.replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,64)||"kategori";
 for(const page of pages){
  const canvas=document.createElement("canvas"),measure=canvas.getContext("2d");if(!measure)throw Error("Canvas tidak tersedia.");
  const size=homeCategoryPictureSize(measure,page);
  const scale=Math.min(1,4096/size.height,Math.sqrt(12_000_000/(size.width*size.height)));
  canvas.width=Math.max(1,Math.floor(size.width*scale));canvas.height=Math.max(1,Math.ceil(size.height*scale));
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas tidak tersedia.");
  ctx.scale(scale,scale);paintHomeCategoryPicture(ctx,input,page);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error("Gambar gagal dibuat.")),"image/png"));
  files.push(new File([blob],`M238-${safe(input.groupLabel||input.categoryLabel)}-${safe(input.periodLabel)}-${page.index+1}.png`,{type:"image/png"}));
  canvas.width=1;canvas.height=1;
 }
 return files;
}
