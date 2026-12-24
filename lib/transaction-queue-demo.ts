import type {QueueProduct} from "./transaction-queue";
import {QOALA_24_TIERS} from "./qoala-24";
export const demoCatalog:QueueProduct[]=[
 {id:"D:TEST-IP18PM-BG",sku:"TEST-IP18PM-BG",name:"iPhone 18 Pro Max · Burgundy",brand:"APPLE",category:"Device",price:29499000,barcodes:["100000000001"]},
 {id:"D:TEST-IP18P-GL",sku:"TEST-IP18P-GL",name:"iPhone 18 Pro · Glacier",brand:"APPLE",category:"Device",price:27749000,barcodes:["100000000002"]},
 {id:"A:T0RRIPH1863PBK1",sku:"T0RRIPH1863PBK1",name:"TORRAS Q3air iPhone 18 Pro Black",brand:"TORRAS",category:"Accessories",price:1279000,barcodes:["8992765524148"]},
 {id:"A:ZAG702322291",sku:"ZAG702322291",name:"ZAGG Crystal Palace iPhone 18/17 Pro",brand:"ZAGG",category:"Accessories",price:699000},
 {id:"A:UAQ114573114097",sku:"UAQ114573114097",name:"UAG Plasma XTE360 Black/Orange",brand:"UAG",category:"Accessories",price:999000},
 {id:"A:JBL50036407533",sku:"JBL50036407533",name:"JBL Charge 6 Black",brand:"JBL",category:"Accessories",price:3419100,barcodes:["050036407533"]},
 {id:"A:MOKMWC-265-EU-TI",sku:"MOKMWC-265-EU-TI",name:"Micropack Wall Charger 65W GaN",brand:"MICROPACK",category:"Accessories",price:899000,barcodes:["6970517490745"]},
 {id:"V:TEST-PROTECTION",sku:"TEST-PROTECTION",name:"Proteksi device (contoh)",brand:"QOALA",category:"Protection",price:1999000,barcodes:["100000000003"]},
 {id:"V:TEST-PROVIDER",sku:"TEST-PROVIDER",name:"Paket provider (contoh)",brand:"TELKOMSEL",category:"Provider",price:150000,barcodes:["100000000004"]},
 {id:"A:TEST-PM-CASE",sku:"TEST-PM-CASE",name:"Case iPhone 18 Pro Max (contoh)",brand:"CONTOH",category:"Accessories",price:799000,catalogCategory:"Case"},
 {id:"A:TEST-PM-GLASS",sku:"TEST-PM-GLASS",name:"Tempered Glass iPhone 18 Pro Max (contoh)",brand:"CONTOH",category:"Accessories",price:699000,catalogCategory:"Tempered Glass"},
 ...QOALA_24_TIERS.map(t=>{const suffix={Bronze:3,Silver:5,Gold:10,Emerald:20,Diamond:25,Platinum:35,Titanium:50,VVIP:65}[t.name];const sku="KLA"+t.name.toUpperCase()+"(24-"+suffix+")";return {id:"V:"+sku,sku,name:"Qoala "+t.name+" · 24 bulan reguler",brand:"QOALA",category:"Protection" as const,price:t.premium}}),
];
