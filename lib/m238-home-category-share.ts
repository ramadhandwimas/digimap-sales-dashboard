import type {OverviewCategoryGroup} from "./m238-category-products";

export type CategoryShareMode="summary"|"products";
export type CategoryShareInput={categoryLabel:string;groupLabel:string|null;periodLabel:string;unit:string;qty:number;total:number;groups:OverviewCategoryGroup[];mode:CategoryShareMode};
const number=new Intl.NumberFormat("id-ID",{maximumFractionDigits:3});
const rupiah=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const clean=(value:string)=>String(value??"").replace(/[\r\n\t]+/g," ").replace(/\s+/g," ").trim();
const amount=(value:number)=>rupiah.format(value).replace(/\s+/g,"");
const metric=(qty:number,value:number,unit:string)=>`${number.format(qty)} ${unit} | ${amount(value)}`;
const WA_ENCODED_LIMIT=1800;

export function buildHomeCategoryShare(input:CategoryShareInput){
 const title=clean(input.groupLabel||input.categoryLabel).toUpperCase();
 const heading=["*M238 | DIGIMAP PIM 2*",`*PENJUALAN ${title}*`,clean(input.periodLabel),"",`*Total: ${amount(input.total)} | ${number.format(input.qty)} ${input.unit}*`].join("\n");
 const section=input.mode==="summary"?"*Rincian kategori*":"*Rincian produk*";
 const lines=input.mode==="summary"?input.groups.map(group=>`• ${clean(group.label)} — ${metric(group.qty,group.value,input.unit)}`):input.groups.flatMap(group=>(group.products||[]).map(product=>`• ${input.groupLabel===null?clean(group.label)+": ":""}${clean(product.name)}${product.article?" ["+clean(product.article)+"]":""} — ${metric(product.qty,product.value,input.unit)}`));
 if(!lines.length)lines.push("Belum ada penjualan pada periode ini.");
 const fullText=[heading,"",section,...lines].join("\n");
 if(encodeURIComponent(fullText).length<=WA_ENCODED_LIMIT)return{fullText,messages:[fullText]};
 // Keep each WA click-to-chat URL safely sized. Every part repeats period & total
 // and no product line is dropped due to the UI's search or display pagination.
 const budget=WA_ENCODED_LIMIT-encodeURIComponent([heading,"","Bagian 999999/999999 · Total keseluruhan di atas",section,""].join("\n")).length-8;
 const chunks:string[][]=[];let current:string[]=[],used=0;
 for(const line of lines){
  let bit="",bitSize=0;
  const pieces:string[]=[];
  for(const character of line){const size=encodeURIComponent(character).length;if(bit&&bitSize+size>Math.max(64,budget)){pieces.push(bit);bit="";bitSize=0}bit+=character;bitSize+=size}
  if(bit)pieces.push(bit);
  for(const piece of pieces){const size=encodeURIComponent(piece).length+3;if(current.length&&used+size>budget){chunks.push(current);current=[];used=0}current.push(piece);used+=size}
 }
 if(current.length)chunks.push(current);
 const messages=chunks.map((chunk,index)=>[heading,"",`Bagian ${index+1}/${chunks.length} · Total keseluruhan di atas`,section,...chunk].join("\n"));
 return{fullText,messages};
}
