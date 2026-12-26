import type {QueueProduct} from "./transaction-queue";
import {QOALA_24_TIERS} from "./qoala-24";
const examples:QueueProduct[]=[
 {id:"D:TEST-IP18PM-BG",sku:"TEST-IP18PM-BG",name:"iPhone 18 Pro Max · Burgundy",brand:"APPLE",category:"Device",price:29499000,barcodes:["100000000001"],deviceMeta:{lob:"iPhone",model:"iPhone 18 Pro Max",capacity:"256GB",color:"Burgundy"}},
 {id:"D:TEST-IP18P-GL",sku:"TEST-IP18P-GL",name:"iPhone 18 Pro · Glacier",brand:"APPLE",category:"Device",price:27749000,barcodes:["100000000002"],deviceMeta:{lob:"iPhone",model:"iPhone 18 Pro",capacity:"256GB",color:"Glacier"}},
 {id:"A:T0RRIPH1863PBK1",sku:"T0RRIPH1863PBK1",name:"TORRAS Q3air iPhone 18 Pro Black",brand:"TORRAS",category:"Accessories",price:1279000,barcodes:["8992765524148"]},
 {id:"A:ZAG702322291",sku:"ZAG702322291",name:"ZAGG Crystal Palace iPhone 18/17 Pro",brand:"ZAGG",category:"Accessories",price:699000},
 {id:"A:UAQ114573114097",sku:"UAQ114573114097",name:"UAG Plasma XTE360 Black/Orange",brand:"UAG",category:"Accessories",price:999000},
 {id:"A:JBL50036407533",sku:"JBL50036407533",name:"JBL Charge 6 Black",brand:"JBL",category:"Accessories",price:3419100,barcodes:["050036407533"]},
 {id:"A:MOKMWC-265-EU-TI",sku:"MOKMWC-265-EU-TI",name:"Micropack Wall Charger 65W GaN",brand:"MICROPACK",category:"Accessories",price:899000,barcodes:["6970517490745"]},
 {id:"V:TEST-PROTECTION",sku:"TEST-PROTECTION",name:"Proteksi device (contoh)",brand:"QOALA",category:"Protection",price:1999000,barcodes:["100000000003"]},
 {id:"V:TEST-PROVIDER",sku:"TEST-PROVIDER",name:"Paket provider (contoh)",brand:"TELKOMSEL",category:"Provider",price:150000,barcodes:["100000000004"]},
 {id:"A:TEST-PM-CASE",sku:"TEST-PM-CASE",name:"Case iPhone 18 Pro Max (contoh)",brand:"CONTOH",category:"Accessories",price:799000,catalogCategory:"Case"},
 {id:"A:TEST-PM-GLASS",sku:"TEST-PM-GLASS",name:"Tempered Glass iPhone 18 Pro Max (contoh)",brand:"CONTOH",category:"Accessories",price:699000,catalogCategory:"Tempered Glass"},
 ...[
  ["IP18PM-BK","iPhone 18 Pro Max","256GB","Black",26999000],
  ["IP18PM-SL","iPhone 18 Pro Max","256GB","Silver",26999000],
  ["IP18PM-GL","iPhone 18 Pro Max","256GB","Glacier",29499000],
  ["IP18PM-512BG","iPhone 18 Pro Max","512GB","Burgundy",34499000],
  ["IP18PM-512BK","iPhone 18 Pro Max","512GB","Black",31499000],
  ["IP18P-BK","iPhone 18 Pro","256GB","Black",26999000],
  ["IP18P-SL","iPhone 18 Pro","256GB","Silver",26999000],
  ["IP18P-BG","iPhone 18 Pro","256GB","Burgundy",27749000],
  ["IP18P-512GL","iPhone 18 Pro","512GB","Glacier",32499000],
 ].map(([sku,model,capacity,color,price])=>({id:"D:TEST-"+sku,sku:"TEST-"+sku,name:model+" · "+capacity+" · "+color,brand:"APPLE",category:"Device" as const,price:Number(price),deviceMeta:{lob:"iPhone",model:String(model),capacity:String(capacity),color:String(color)}})),
 {id:"D:TEST-MAC",sku:"TEST-MAC",name:"MacBook Air M5 13 16GB/256GB Midnight (contoh)",brand:"APPLE",category:"Device",price:18999000,deviceMeta:{lob:"Mac",model:"MacBook Air",chip:"M5",size:"13 inch",ram:"16GB",capacity:"256GB",color:"Midnight"}},
 {id:"D:TEST-MAC-512",sku:"TEST-MAC-512",name:"MacBook Air M5 13 16GB/512GB Midnight (contoh)",brand:"APPLE",category:"Device",price:21999000,deviceMeta:{lob:"Mac",model:"MacBook Air",chip:"M5",size:"13 inch",ram:"16GB",capacity:"512GB",color:"Midnight"}},
 {id:"D:TEST-MAC-SL",sku:"TEST-MAC-SL",name:"MacBook Air M5 13 16GB/256GB Silver (contoh)",brand:"APPLE",category:"Device",price:18999000,deviceMeta:{lob:"Mac",model:"MacBook Air",chip:"M5",size:"13 inch",ram:"16GB",capacity:"256GB",color:"Silver"}},
 {id:"D:TEST-MAC-15",sku:"TEST-MAC-15",name:"MacBook Air M5 15 16GB/512GB Midnight (contoh)",brand:"APPLE",category:"Device",price:24999000,deviceMeta:{lob:"Mac",model:"MacBook Air",chip:"M5",size:"15 inch",ram:"16GB",capacity:"512GB",color:"Midnight"}},
 {id:"D:TEST-IPAD",sku:"TEST-IPAD",name:"iPad 11 128GB Wi-Fi Blue (contoh)",brand:"APPLE",category:"Device",price:6999000,deviceMeta:{lob:"iPad",model:"iPad 11",capacity:"128GB",connectivity:"Wi-Fi",color:"Blue"}},
 {id:"D:TEST-IPAD-256",sku:"TEST-IPAD-256",name:"iPad 11 256GB Wi-Fi Blue (contoh)",brand:"APPLE",category:"Device",price:8999000,deviceMeta:{lob:"iPad",model:"iPad 11",capacity:"256GB",connectivity:"Wi-Fi",color:"Blue"}},
 {id:"D:TEST-IPAD-CELL",sku:"TEST-IPAD-CELL",name:"iPad 11 128GB Cellular Silver (contoh)",brand:"APPLE",category:"Device",price:9999000,deviceMeta:{lob:"iPad",model:"iPad 11",capacity:"128GB",connectivity:"Cellular",color:"Silver"}},
 {id:"D:TEST-IPAD-AIR",sku:"TEST-IPAD-AIR",name:"iPad Air M4 11 256GB Wi-Fi Purple (contoh)",brand:"APPLE",category:"Device",price:13999000,deviceMeta:{lob:"iPad",model:"iPad Air",chip:"M4",size:"11 inch",capacity:"256GB",connectivity:"Wi-Fi",color:"Purple"}},
 {id:"D:TEST-WATCH",sku:"TEST-WATCH",name:"Apple Watch Series 11 42mm Silver (contoh)",brand:"APPLE",category:"Device",price:6999000,deviceMeta:{lob:"Watch",model:"Apple Watch Series 11",size:"42mm",color:"Silver",connectivity:"GPS"}},
 {id:"D:TEST-WATCH-46",sku:"TEST-WATCH-46",name:"Apple Watch Series 11 46mm Silver (contoh)",brand:"APPLE",category:"Device",price:7699000,deviceMeta:{lob:"Watch",model:"Apple Watch Series 11",size:"46mm",color:"Silver",connectivity:"GPS"}},
 {id:"D:TEST-WATCH-BK",sku:"TEST-WATCH-BK",name:"Apple Watch Series 11 42mm Black (contoh)",brand:"APPLE",category:"Device",price:6999000,deviceMeta:{lob:"Watch",model:"Apple Watch Series 11",size:"42mm",color:"Black",connectivity:"GPS"}},
 {id:"D:TEST-WATCH-SE",sku:"TEST-WATCH-SE",name:"Apple Watch SE 3 40mm Midnight (contoh)",brand:"APPLE",category:"Device",price:4699000,deviceMeta:{lob:"Watch",model:"Apple Watch SE 3",size:"40mm",color:"Midnight",connectivity:"GPS"}},
 {id:"D:TEST-MKFT4",sku:"TEST-MKFT4",name:"AirPods 5 WC (contoh)",brand:"APPLE",category:"Device",price:3059000,deviceMeta:{lob:"AirPods",model:"AirPods 5",variant:"WC"}},
 {id:"D:TEST-MKFU4",sku:"TEST-MKFU4",name:"AirPods 5 Biasa (contoh)",brand:"APPLE",category:"Device",price:2499000,deviceMeta:{lob:"AirPods",model:"AirPods 5",variant:"Biasa"}},
 {id:"D:TEST-APP3",sku:"TEST-APP3",name:"AirPods Pro 3 (contoh)",brand:"APPLE",category:"Device",price:3899000,deviceMeta:{lob:"AirPods",model:"AirPods Pro 3",variant:"Standar"}},
 ...QOALA_24_TIERS.map(t=>{const suffix={Bronze:3,Silver:5,Gold:10,Emerald:20,Diamond:25,Platinum:35,Titanium:50,VVIP:65}[t.name];const sku="KLA"+t.name.toUpperCase()+"(24-"+suffix+")";return {id:"V:"+sku,sku,name:"Qoala "+t.name+" · 24 bulan reguler",brand:"QOALA",category:"Protection" as const,price:t.premium}}),
];

// Synthetic quantities only; never copy live customer or SOH data into preview.
export const demoCatalog:QueueProduct[]=examples.map(p=>{
 if(p.category!=="Device")return p;
 const soh=(p.sku==="TEST-IP18PM-BK"||p.sku==="TEST-MAC-SL"||p.sku==="TEST-WATCH-BK")?0:p.sku==="TEST-IP18PM-SL"?null:p.sku==="TEST-IP18PM-GL"?1:5;
 return {...p,soh,availableStock:soh};
});
