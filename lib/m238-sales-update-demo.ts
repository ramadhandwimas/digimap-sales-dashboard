import type {IntradayTrafficSnapshot} from "./m238-intraday-traffic";
import type {DailyFocusReport} from "./daily-focus-report";
// Approved clean concept, synthetic values only, never actual store data.
const date="2026-12-27";
export const demoIntradayTraffic:IntradayTrafficSnapshot={mode:"preview",spw:{source:"SPW",store:"M238",date,asOf:"14:00",verified:true,distinctInvoices:25},sf:{source:"SF",store:"M238",date,asOf:"14:00",verified:true,traffic:320,openingTime:"10:00",intervals:[{from:"10:00",to:"12:00",traffic:110},{from:"12:00",to:"14:00",traffic:210}],sourceAsOf:date+"T14:30:00+07:00",capturedAt:date+"T07:35:00Z"}};
export const demoDailyReport={intradayTraffic:demoIntradayTraffic,
 demo:true,date,staff:[
  {id:"DEMO-01",name:"Staff 01",position:"Sales Advisor",status:"D103",amount:83200000,accessories:8900000,vas:4200000,qty:13,invoices:7,target:120000000},
  {id:"DEMO-02",name:"Staff 02",position:"Sales Advisor",status:"D047",amount:70500000,accessories:7400000,vas:3400000,qty:12,invoices:6,target:120000000},
  {id:"DEMO-03",name:"Staff 03",position:"Sales Advisor",status:"D103",amount:64100000,accessories:5800000,vas:3100000,qty:10,invoices:6,target:120000000},
  {id:"DEMO-04",name:"Staff 04",position:"Sales Advisor",status:"D047",amount:41300000,accessories:4600000,vas:2100000,qty:7,invoices:4,target:120000000},
  {id:"DEMO-05",name:"Staff 05",position:"Sales Advisor",status:"D103",amount:21700000,accessories:2200000,vas:1100000,qty:3,invoices:2,target:140000000}
 ].map(r=>({...r,upt:r.qty/r.invoices,atv:r.amount/r.invoices,targets:{amount:r.target,accessories:r.target*.1,vas:r.target*.05},lob:{iphone:0,mac:0,ipad:0,watch:0,airpods:0},vasDetail:{qoala:{qty:0,value:0},telkomsel:{qty:0,value:0},xl:{qty:0,value:0},indosat:{qty:0,value:0}}})),
 total:{amount:280800000,accessories:28900000,vas:13900000,target:620000000,accTarget:62000000,vasTarget:31000000,qty:45,invoices:25,upt:45/25}
};
export const demoDailyFocus:DailyFocusReport={date,rowCount:30,accValue:28900000,vasValue:13900000,acc:[{label:"Dino",qty:5,value:6000000},{label:"Hastag",qty:3,value:2400000},{label:"IGA",qty:4,value:4100000},{label:"IBacks",qty:2,value:1600000}],vas:[{label:"Qoala",qty:6,value:10000000},{label:"Telkomsel",qty:2,value:2300000},{label:"XL",qty:1,value:1100000},{label:"Indosat",qty:1,value:500000}]};
