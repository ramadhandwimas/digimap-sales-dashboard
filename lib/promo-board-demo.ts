import type {PromoProduct,PromoParseResult} from "./promo-board-parser";
import type {AccessoryPriceProduct,AccessoryParseResult} from "./promo-board-accessory";
import type {SohRow} from "./promo-board-catalog";
import {demoCatalog} from "./transaction-queue-demo";

// Public, synthetic review data only. No live store prices, inventory or customer details.
const device=demoCatalog.filter(p=>p.category==="Device"&&p.price!=null);
const products:PromoProduct[]=device.map((p,i)=>{
 const m=p.deviceMeta,price=p.price!,normal=i===0?price+2_000_000:price;
 return {sapArticle:p.sku,sapDescription:[m?.model||p.name,m?.chip,m?.size,m?.ram,m?.capacity,m?.connectivity,m?.color,m?.variant].filter(Boolean).join(" "),category:m?.lob||"Device",section:m?.lob||"Device",normalPrice:normal,promotionPrice:price,savingAmount:normal-price,discountPercentage:Math.round((normal-price)/normal*1000)/10,remarks:"Contoh",promotionInstallmentBundling:null,promotionCashBundling:null,brZout:"",eolStatus:"",promoStartDate:null,promoEndDate:null,promoPeriodType:"FURTHER_NOTICE",promoStatus:"FURTHER_NOTICE",daysRemaining:null};
});
export const demoPromoSnapshot:PromoParseResult={fileName:"DATA CONTOH",sheetName:"Device demo",priceListDate:null,totalRows:products.length,totalSku:products.length,products,warnings:[],issues:[],blockingErrors:0};
export const demoPromoSoh:{rows:SohRow[];updated:string}={rows:device.filter(p=>p.soh!=null).map(p=>({article:p.sku,description:p.name,qty:p.soh!,soldQty:0,category:p.deviceMeta?.lob||"Device"})),updated:"Contoh"};
const accessories:AccessoryPriceProduct[]=demoCatalog.filter(p=>p.category==="Accessories"&&p.price!=null).map(p=>({supplier:"Supplier demo",brand:p.brand,sapArticle:"DEMO-"+p.sku,articleMapemall:"",sapDescription:p.name,category:p.catalogCategory||"Accessories",referenceSrp:p.price!,currentSrpCash:p.price!,repricingCash:0,activePrice:p.price!,brZout:"",remarks:"Contoh",barcodes:[]}));
export const demoAccessorySnapshot:AccessoryParseResult={fileName:"DATA CONTOH",sheetName:"ACC demo",priceListDate:null,totalRows:accessories.length,totalSku:accessories.length,totalBrand:new Set(accessories.map(p=>p.brand)).size,totalCategory:new Set(accessories.map(p=>p.category)).size,products:accessories,warnings:[],issues:[],blockingErrors:0};
