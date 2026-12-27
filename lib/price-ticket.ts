import type {PromoProduct} from "@/lib/promo-board-parser";
import {parsePromoSku} from "@/lib/promo-board-catalog";

export type TicketMatch={
  model:string;
  capacity?:string;
  connectivity?:string;
  ram?:string;
  size?:string;
  chip?:string;
  standardGlass?:boolean;
  standardTilt?:boolean;
  watchStarting?:boolean;
};

export type TicketPriceSlot={
  id:string;
  label:string;
  oldFullPrice:number;
  oldMonthlyPrice?:number;
  match:TicketMatch;
};

export type PriceTicketTemplate={
  id:string;
  title:string;
  subtitle:string;
  masterFile:string;
  pdfFile:string;
  previewFile:string;
  installmentMode?:"round"|"floor";
  wordPriceFields?:"monthly";
  startingPriceColors?:readonly string[];
  slots:TicketPriceSlot[];
};

const slot=(id:string,label:string,oldFullPrice:number,match:TicketMatch,oldMonthlyPrice?:number):TicketPriceSlot=>({id,label,oldFullPrice,match,...(oldMonthlyPrice?{oldMonthlyPrice}:{})});

// These two approved masters explicitly say “Mulai dari” in each price column.
const IPHONE_18_PRO_TICKET_COLORS=["Black","Silver","Burgundy","Glacier"] as const;

export const PRICE_TICKETS:PriceTicketTemplate[]=[
  {id:"iphone-18-pro-max",title:"iPhone 18 Pro Max",subtitle:"256 GB sampai 2 TB",masterFile:"iphone-18-pro-max.docx",pdfFile:"iphone-18-pro-max.pdf",previewFile:"iphone-18-pro-max.png",startingPriceColors:IPHONE_18_PRO_TICKET_COLORS,slots:[
    slot("256","256 GB",29_499_000,{model:"iPhone 18 Pro Max",capacity:"256GB"}),slot("512","512 GB",34_499_000,{model:"iPhone 18 Pro Max",capacity:"512GB"}),slot("1tb","1 TB",43_999_000,{model:"iPhone 18 Pro Max",capacity:"1TB"}),slot("2tb","2 TB",57_999_000,{model:"iPhone 18 Pro Max",capacity:"2TB"}),
  ]},
  {id:"iphone-18-pro",title:"iPhone 18 Pro",subtitle:"256 GB sampai 2 TB",masterFile:"iphone-18-pro.docx",pdfFile:"iphone-18-pro.pdf",previewFile:"iphone-18-pro.png",startingPriceColors:IPHONE_18_PRO_TICKET_COLORS,installmentMode:"floor",slots:[
    slot("256","256 GB",27_499_000,{model:"iPhone 18 Pro",capacity:"256GB"},1_145_791),slot("512","512 GB",32_499_000,{model:"iPhone 18 Pro",capacity:"512GB"},1_354_125),slot("1tb","1 TB",41_999_000,{model:"iPhone 18 Pro",capacity:"1TB"},1_749_958),slot("2tb","2 TB",55_999_000,{model:"iPhone 18 Pro",capacity:"2TB"},2_333_291),
  ]},
  {id:"iphone-duo",title:"iPhone Duo",subtitle:"256 GB sampai 2 TB",masterFile:"iphone-duo.docx",pdfFile:"iphone-duo.pdf",previewFile:"iphone-duo.png",slots:[
    slot("256","256 GB",46_499_000,{model:"iPhone Duo",capacity:"256GB"}),slot("512","512 GB",51_499_000,{model:"iPhone Duo",capacity:"512GB"}),slot("1tb","1 TB",60_499_000,{model:"iPhone Duo",capacity:"1TB"}),slot("2tb","2 TB",74_999_000,{model:"iPhone Duo",capacity:"2TB"}),
  ]},
  {id:"iphone-17-pro-max",title:"iPhone 17 Pro Max",subtitle:"256 GB sampai 2 TB",masterFile:"iphone-17-pro-max.docx",pdfFile:"iphone-17-pro-max.pdf",previewFile:"iphone-17-pro-max.png",slots:[
    slot("256","256 GB",24_799_000,{model:"iPhone 17 Pro Max",capacity:"256GB"}),slot("512","512 GB",29_299_000,{model:"iPhone 17 Pro Max",capacity:"512GB"}),slot("1tb","1 TB",34_049_000,{model:"iPhone 17 Pro Max",capacity:"1TB"}),slot("2tb","2 TB",43_049_000,{model:"iPhone 17 Pro Max",capacity:"2TB"}),
  ]},
  {id:"iphone-17",title:"iPhone 17",subtitle:"256 GB dan 512 GB",masterFile:"iphone-17.docx",pdfFile:"iphone-17.pdf",previewFile:"iphone-17.png",installmentMode:"floor",slots:[
    slot("256","256 GB",20_499_000,{model:"iPhone 17",capacity:"256GB"},854_125),slot("512","512 GB",24_499_000,{model:"iPhone 17",capacity:"512GB"},1_020_792),
  ]},
  {id:"iphone-17e",title:"iPhone 17e",subtitle:"256 GB dan 512 GB",masterFile:"iphone-17e.docx",pdfFile:"iphone-17e.pdf",previewFile:"iphone-17e.png",slots:[
    slot("256","256 GB",15_999_000,{model:"iPhone 17e",capacity:"256GB"},666_250),slot("512","512 GB",20_499_000,{model:"iPhone 17e",capacity:"512GB"}),
  ]},
  {id:"iphone-15",title:"iPhone 15",subtitle:"128 GB dan 256 GB",masterFile:"iphone-15.docx",pdfFile:"iphone-15.pdf",previewFile:"iphone-15.png",slots:[
    slot("128","128 GB",14_999_000,{model:"iPhone 15",capacity:"128GB"}),slot("256","256 GB",15_499_000,{model:"iPhone 15",capacity:"256GB"}),
  ]},
  {id:"iphone-16",title:"iPhone 16",subtitle:"128 GB sampai 512 GB",masterFile:"iphone-16.docx",pdfFile:"iphone-16.pdf",previewFile:"iphone-16.png",installmentMode:"floor",slots:[
    slot("128","128 GB",17_999_000,{model:"iPhone 16",capacity:"128GB"},749_958),slot("256","256 GB",18_499_000,{model:"iPhone 16",capacity:"256GB"},770_792),slot("512","512 GB",19_999_000,{model:"iPhone 16",capacity:"512GB"},833_291),
  ]},
  {id:"iphone-air",title:"iPhone Air",subtitle:"256 GB sampai 1 TB",masterFile:"iphone-air.docx",pdfFile:"iphone-air.pdf",previewFile:"iphone-air.png",installmentMode:"floor",slots:[
    slot("256","256 GB",18_249_000,{model:"iPhone Air",capacity:"256GB"},760_375),slot("512","512 GB",22_999_000,{model:"iPhone Air",capacity:"512GB"},958_292),slot("1tb","1 TB",27_249_000,{model:"iPhone Air",capacity:"1TB"},1_135_375),
  ]},
  {id:"macbook-neo",title:"MacBook Neo",subtitle:"256 GB dan 512 GB",masterFile:"macbook-neo.docx",pdfFile:"macbook-neo.pdf",previewFile:"macbook-neo.png",slots:[
    slot("256","256 GB",12_999_000,{model:"MacBook Neo",capacity:"256GB"}),slot("512","512 GB",15_249_000,{model:"MacBook Neo",capacity:"512GB"}),
  ]},
  {id:"macbook-air-15-m5",title:"MacBook Air 15 inci M5",subtitle:"3 konfigurasi",masterFile:"macbook-air-15-m5.docx",pdfFile:"macbook-air-15-m5.pdf",previewFile:"macbook-air-15-m5.png",slots:[
    slot("16-512","16 GB / 512 GB",27_499_000,{model:"MacBook Air 15 M5",ram:"16GB",capacity:"512GB"}),slot("16-1tb","16 GB / 1 TB",33_999_000,{model:"MacBook Air 15 M5",ram:"16GB",capacity:"1TB"}),slot("24-1tb","24 GB / 1 TB",37_999_000,{model:"MacBook Air 15 M5",ram:"24GB",capacity:"1TB"}),
  ]},
  {id:"macbook-air-13-m5",title:"MacBook Air 13 inci M5",subtitle:"3 konfigurasi",masterFile:"macbook-air-13-m5.docx",pdfFile:"macbook-air-13-m5.pdf",previewFile:"macbook-air-13-m5.png",installmentMode:"floor",slots:[
    slot("16-512","16 GB / 512 GB",23_499_000,{model:"MacBook Air 13 M5",ram:"16GB",capacity:"512GB"},979_125),slot("16-1tb","16 GB / 1 TB",29_749_000,{model:"MacBook Air 13 M5",ram:"16GB",capacity:"1TB"},1_239_541),slot("24-1tb","24 GB / 1 TB",33_749_000,{model:"MacBook Air 13 M5",ram:"24GB",capacity:"1TB"},1_406_208),
  ]},
  {id:"macbook-pro-14-m5",title:"MacBook Pro 14 inci M5",subtitle:"3 konfigurasi",masterFile:"macbook-pro-14-m5.docx",pdfFile:"macbook-pro-14-m5.pdf",previewFile:"macbook-pro-14-m5.png",installmentMode:"floor",slots:[
    slot("16-512","16 GB / 512 GB",26_999_000,{model:"MacBook Pro 14 M5",ram:"16GB",capacity:"512GB"},1_124_958),slot("16-1tb","16 GB / 1 TB",38_999_000,{model:"MacBook Pro 14 M5",ram:"16GB",capacity:"1TB"},1_624_958),slot("24-1tb","24 GB / 1 TB",43_499_000,{model:"MacBook Pro 14 M5",ram:"24GB",capacity:"1TB"},1_812_458),
  ]},
  {id:"macbook-pro-16-m5",title:"MacBook Pro 16 inci M5",subtitle:"M5 Pro dan M5 Max",masterFile:"macbook-pro-16-m5.docx",pdfFile:"macbook-pro-16-m5.pdf",previewFile:"macbook-pro-16-m5.png",slots:[
    slot("pro-24","M5 Pro / 24 GB / 1 TB",58_499_000,{model:"MacBook Pro 16 M5 Pro",ram:"24GB",capacity:"1TB"}),slot("pro-48","M5 Pro / 48 GB / 1 TB",70_999_000,{model:"MacBook Pro 16 M5 Pro",ram:"48GB",capacity:"1TB"}),slot("max-36","M5 Max / 36 GB / 2 TB",86_999_000,{model:"MacBook Pro 16 M5 Max",ram:"36GB",capacity:"2TB"}),slot("max-48","M5 Max / 48 GB / 2 TB",98_999_000,{model:"MacBook Pro 16 M5 Max",ram:"48GB",capacity:"2TB"}),
  ]},
  {id:"mac-mini-studio-display",title:"Mac mini M6 dan Studio Display",subtitle:"Mac mini, aksesori opsional, dan Studio Display",masterFile:"mac-mini-studio-display.docx",pdfFile:"mac-mini-studio-display.pdf",previewFile:"mac-mini-studio-display.png",installmentMode:"floor",slots:[
    slot("m6-16-256","Mac mini M6 / 16 GB / 256 GB",17_499_000,{model:"Mac mini M6",ram:"16GB",capacity:"256GB"},729_125),slot("m6-16-512","Mac mini M6 / 16 GB / 512 GB",21_499_000,{model:"Mac mini M6",ram:"16GB",capacity:"512GB"},895_791),slot("m6-24-512","Mac mini M6 / 24 GB / 512 GB",24_999_000,{model:"Mac mini M6",ram:"24GB",capacity:"512GB"},1_041_625),slot("m5pro-24-512","Mac mini M5 Pro / 24 GB / 512 GB",32_999_000,{model:"Mac mini M5 Pro",ram:"24GB",capacity:"512GB"},1_374_958),slot("studio-display","Apple Studio Display",29_499_000,{model:"Studio Display",standardTilt:true},1_229_125),
  ]},
  {id:"ipad-13",title:"iPad Air M4 & iPad Pro M5 13 inci",subtitle:"Wi-Fi dan Cellular · layar standar",masterFile:"ipad-13.docx",pdfFile:"ipad-13.pdf",previewFile:"ipad-13.png",slots:[
    ...[["128","128GB",18_999_000,22_199_000],["256","256GB",21_199_000,24_199_000],["512","512GB",24_999_000,28_199_000],["1tb","1TB",31_499_000,34_699_000]].flatMap(([id,capacity,wifi,cell])=>[
      slot(`air-${id}-wifi`,`iPad Air M4 13 ${String(capacity)} Wi-Fi`,Number(wifi),{model:"iPad Air 13 M4",capacity:String(capacity),connectivity:"Wi‑Fi"}),
      slot(`air-${id}-cell`,`iPad Air M4 13 ${String(capacity)} Cellular`,Number(cell),{model:"iPad Air 13 M4",capacity:String(capacity),connectivity:"Wi‑Fi + Cellular"}),
    ]),
    ...[["256","256GB",31_999_000,35_999_000],["512","512GB",35_999_000,39_499_000],["1tb","1TB",43_999_000,47_999_000],["2tb","2TB",53_999_000,58_499_000]].flatMap(([id,capacity,wifi,cell])=>[
      slot(`pro-${id}-wifi`,`iPad Pro M5 13 ${String(capacity)} Wi-Fi`,Number(wifi),{model:"iPad Pro 13 M5",capacity:String(capacity),standardGlass:true,connectivity:"Wi‑Fi"}),
      ...(Number(cell)>0?[slot(`pro-${id}-cell`,`iPad Pro M5 13 ${String(capacity)} Cellular`,Number(cell),{model:"iPad Pro 13 M5",capacity:String(capacity),standardGlass:true,connectivity:"Wi‑Fi + Cellular"})]:[]),
    ]),
  ]},
  {id:"ipad-11",title:"iPad Air M4 11 inci & iPad Gen 11",subtitle:"Wi-Fi dan Cellular",masterFile:"ipad-11.docx",pdfFile:"ipad-11.pdf",previewFile:"ipad-11.png",slots:[
    ...[["128","128GB",8_699_000,11_699_000],["256","256GB",10_699_000,14_199_000],["512","512GB",15_199_000,18_199_000]].flatMap(([id,capacity,wifi,cell])=>[
      slot(`ipad-${id}-wifi`,`iPad Gen 11 ${String(capacity)} Wi-Fi`,Number(wifi),{model:"iPad 11 A16",capacity:String(capacity),connectivity:"Wi‑Fi"}),
      slot(`ipad-${id}-cell`,`iPad Gen 11 ${String(capacity)} Cellular`,Number(cell),{model:"iPad 11 A16",capacity:String(capacity),connectivity:"Wi‑Fi + Cellular"}),
    ]),
    ...[["128","128GB",15_249_000,18_249_000],["256","256GB",17_249_000,20_249_000],["512","512GB",21_249_000,24_749_000],["1tb","1TB",27_749_000,30_749_000]].flatMap(([id,capacity,wifi,cell])=>[
      slot(`air-${id}-wifi`,`iPad Air M4 11 ${String(capacity)} Wi-Fi`,Number(wifi),{model:"iPad Air 11 M4",capacity:String(capacity),connectivity:"Wi‑Fi"}),
      slot(`air-${id}-cell`,`iPad Air M4 11 ${String(capacity)} Cellular`,Number(cell),{model:"iPad Air 11 M4",capacity:String(capacity),connectivity:"Wi‑Fi + Cellular"}),
    ]),
  ]},
  {id:"apple-watch-se3-series12",title:"Apple Watch Series 12 & SE 3",subtitle:"Master tanpa Ultra 4",masterFile:"apple-watch-se3-series12.docx",pdfFile:"apple-watch-se3-series12.pdf",previewFile:"apple-watch-se3-series12.png",wordPriceFields:"monthly",slots:[
    slot("series-42","Series 12 42 mm",7_199_000,{model:"Apple Watch Series 12",size:"42mm",watchStarting:true}),slot("series-46","Series 12 46 mm",8_199_000,{model:"Apple Watch Series 12",size:"46mm",watchStarting:true}),slot("se-40","SE 3 40 mm",4_699_000,{model:"Apple Watch SE 3",size:"40mm",watchStarting:true}),slot("se-44","SE 3 44 mm",5_299_000,{model:"Apple Watch SE 3",size:"44mm",watchStarting:true}),
  ]},
  {id:"apple-watch",title:"Apple Watch Ultra 4, Series 12 & SE 3",subtitle:"Semua ukuran pada master asli",masterFile:"apple-watch.docx",pdfFile:"apple-watch.pdf",previewFile:"apple-watch.png",wordPriceFields:"monthly",slots:[
    slot("ultra-49","Ultra 4 49 mm",16_499_000,{model:"Apple Watch Ultra 4",size:"49mm",watchStarting:true}),slot("series-42","Series 12 42 mm",7_199_000,{model:"Apple Watch Series 12",size:"42mm",watchStarting:true}),slot("series-46","Series 12 46 mm",8_199_000,{model:"Apple Watch Series 12",size:"46mm",watchStarting:true}),slot("se-40","SE 3 40 mm",4_699_000,{model:"Apple Watch SE 3",size:"40mm",watchStarting:true}),slot("se-44","SE 3 44 mm",5_299_000,{model:"Apple Watch SE 3",size:"44mm",watchStarting:true}),
  ]},
];

export type TicketSlotResult=TicketPriceSlot&{status:"CURRENT"|"CHANGED"|"MISSING"|"CONFLICT";currentFullPrice:number|null;articles:string[]};
export type TicketSyncResult=PriceTicketTemplate&{status:"CURRENT"|"CHANGED"|"BLOCKED";slots:TicketSlotResult[];changedCount:number;warningCount:number};

const same=(actual:string,expected:string)=>actual.toLowerCase()===expected.toLowerCase();
function matches(meta:ReturnType<typeof parsePromoSku>,match:TicketMatch){
  if(!same(meta.model,match.model))return false;
  if(match.capacity&&!same(meta.capacity,match.capacity))return false;
  if(match.connectivity&&!same(meta.connectivity,match.connectivity))return false;
  if(match.ram&&!same(meta.ram,match.ram))return false;
  if(match.size&&!same(meta.size,match.size))return false;
  if(match.chip&&!same(meta.chip,match.chip))return false;
  return true;
}


// The original Watch masters say "Mulai dari"; only the actual model, case
// size, network and known case/band combinations can participate in the minimum.
function watchStartingMatch(product:PromoProduct,match:TicketMatch){
 const raw=String(product.sapDescription??"").trim().toUpperCase().replace(/\s+/g," "),size=match.size?.replace("mm","");
 const code=match.model==="Apple Watch SE 3"?"SE 3":match.model==="Apple Watch Series 12"?"12":match.model==="Apple Watch Ultra 4"?"ULTRA4":"";
 if(!code||!size||!raw.startsWith(`APPLE WATCH ${code} ${size} `))return false;
 const rest=raw.slice(`APPLE WATCH ${code} ${size} `.length),parts=rest.split(/[ -]+/);
 if(code==="ULTRA4"){
  // Ultra 4 is Cellular by model, even when the source omits network wording.
  return parts[1]==="TI"&&parts.slice(2).some(x=>["TML","OB","AL","TL"].includes(x))&&(!parts.includes("GPS")||parts.includes("CELLULAR"))&&/(?:-IND| 20\d{2})$/.test(raw);
 }
 return parts[1]==="AL"&&/ GPS(?:-IND| 20\d{2}|)$/.test(raw)&&!parts.some(x=>["CELLULAR","CELL","LTE"].includes(x))&&parts.slice(2,-1).some(x=>(code==="SE 3"?["SB"]:["SB","ML","MI","MIL"]).includes(x));
}
const standardTiltMatch=(product:PromoProduct)=>/^STUDIO DISPLAY STANDARD\/TILT\/1M(?:-IND)?(?: 20\d{2})?$/.test(String(product.sapDescription??"").trim().toUpperCase());

// The ticket shows a standalone sell price, not the case/insurance bundle price.
export function ticketSellPrice(product:PromoProduct){
  const {normalPrice,promotionPrice,promoStatus}=product;
  return promotionPrice>0&&(!normalPrice||promotionPrice<normalPrice)&&
    (promoStatus==="ACTIVE"||promoStatus==="ENDING_SOON"||promoStatus==="FURTHER_NOTICE")
    ?promotionPrice:normalPrice;
}

export function resolvePriceTickets(products:PromoProduct[],templates=PRICE_TICKETS):TicketSyncResult[]{
  const byModel=new Map<string,{meta:ReturnType<typeof parsePromoSku>;product:PromoProduct}[]>();
  for(const product of products){
    const meta=parsePromoSku(product),key=meta.model.toLowerCase(),list=byModel.get(key);
    if(list)list.push({meta,product});else byModel.set(key,[{meta,product}]);
  }
  return templates.map(ticket=>{
    const slots=ticket.slots.map<TicketSlotResult>(source=>{
      const candidates=source.match.standardTilt?[...byModel.values()].flat():byModel.get(source.match.model.toLowerCase())||[];
      const found=candidates.filter(entry=>(source.match.standardTilt?standardTiltMatch(entry.product):matches(entry.meta,source.match))&&(!source.match.watchStarting||watchStartingMatch(entry.product,source.match))&&(!source.match.standardGlass||!/\bnano(?:[-\s]+(?:texture|glass))?\b/i.test(entry.product.sapDescription)));
      const articles=found.map(({product})=>product.sapArticle);
      const missing=()=>({...source,status:"MISSING" as const,currentFullPrice:null,articles:[]});
      const conflict=()=>({...source,status:"CONFLICT" as const,currentFullPrice:null,articles});
      const entries=found.map(({meta,product})=>({color:meta.color,price:ticketSellPrice(product),article:product.sapArticle}));
      if(!entries.length||entries.some(({price})=>!(price>0)||!Number.isFinite(price)))return missing();
      const prices=[...new Set(entries.map(({price})=>price))];
      if(ticket.startingPriceColors){
        // Never use the lowest price to hide ambiguous SKUs or an incomplete color group.
        if(entries.some(({color})=>!ticket.startingPriceColors!.includes(color)))return conflict();
        const seenArticles=new Map<string,string>();
        for(const {color,article} of entries){
          if(seenArticles.has(article)&&seenArticles.get(article)!==color)return conflict();
          seenArticles.set(article,color);
        }
        for(const color of ticket.startingPriceColors){
          const colorPrices=new Set(entries.filter(entry=>entry.color===color).map(({price})=>price));
          if(!colorPrices.size)return missing();
          if(colorPrices.size>1)return conflict();
        }
      }else if(source.match.watchStarting){
        const seen=new Map<string,number>();
        for(const {article,price} of entries){
          if(!/^[a-z0-9-]+(?:\/[a-z0-9-]+)?$/i.test(article)||seen.has(article)&&seen.get(article)!==price)return conflict();
          seen.set(article,price);
        }
      }else if(prices.length!==1)return conflict();
      const currentFullPrice=Math.min(...prices);
      return{...source,status:currentFullPrice===source.oldFullPrice?"CURRENT":"CHANGED",currentFullPrice,articles};
    });
    const warningCount=slots.filter(item=>item.status==="MISSING"||item.status==="CONFLICT").length;
    const changedCount=slots.filter(item=>item.status==="CHANGED").length;
    return{...ticket,slots,status:warningCount?"BLOCKED":changedCount?"CHANGED":"CURRENT",changedCount,warningCount};
  });
}

export const ticketById=(id:string)=>PRICE_TICKETS.find(ticket=>ticket.id===id)??null;
export const idr=(value:number)=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:0}).format(value);
export const monthly=(value:number)=>Math.round(value/24);
export const ticketMonthly=(ticket:PriceTicketTemplate,value:number)=>ticket.installmentMode==="floor"?Math.floor(value/24):monthly(value);
