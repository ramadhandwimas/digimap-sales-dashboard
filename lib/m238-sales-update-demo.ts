import type {IntradayTrafficSnapshot} from "./m238-intraday-traffic";
import type {DailyFocusReport} from "./daily-focus-report";
// Synthetic values only, never store data.
export const demoIntradayTraffic:IntradayTrafficSnapshot={mode:"preview",spw:{source:"SPW",store:"M238",date:"2026-12-26",asOf:"14:00",verified:true,distinctInvoices:25},sf:{source:"SF",store:"M238",date:"2026-12-26",asOf:"14:00",verified:true,traffic:320,openingTime:"10:00",intervals:[{from:"10:00",to:"12:00",traffic:110},{from:"12:00",to:"14:00",traffic:210}]}};
export const demoDailyReport={intradayTraffic:demoIntradayTraffic,
 demo:true,date:"2026-12-26",staff:[
  {id:"DEMO-01",name:"Sales Demo 01",position:"Sales Advisor",status:"IN",amount:95000000,accessories:10800000,vas:5800000,qty:12,invoices:6,upt:2,atv:95000000/6},
  {id:"DEMO-02",name:"Sales Demo 02",position:"Sales Advisor",status:"IN",amount:54900000,accessories:4300000,vas:1800000,qty:9,invoices:5,upt:9/5,atv:54900000/5},
  {id:"DEMO-03",name:"Sales Demo 03",position:"Sales Advisor",status:"IN",amount:64700000,accessories:8000000,vas:2700000,qty:10,invoices:6,upt:10/6,atv:64700000/6},
  {id:"DEMO-04",name:"Sales Demo 04",position:"Sales Advisor",status:"IN",amount:38900000,accessories:4400000,vas:1900000,qty:7,invoices:4,upt:7/4,atv:38900000/4},
  {id:"DEMO-05",name:"Sales Demo 05",position:"Sales Advisor",status:"IN",amount:27300000,accessories:1400000,vas:1700000,qty:7,invoices:4,upt:1.75,atv:6825000},
  {id:"DEMO-06",name:"Sales Demo 06",position:"Sales Advisor",status:"IN",amount:0,accessories:0,vas:0,qty:0,invoices:0,upt:0,atv:0}
 ].map(r=>({...r,targets:{amount:60000000,accessories:6000000,vas:3000000},lob:{iphone:0,mac:0,ipad:0,watch:0,airpods:0},vasDetail:{qoala:{qty:0,value:0},telkomsel:{qty:0,value:0},xl:{qty:0,value:0},indosat:{qty:0,value:0}}})),
 total:{amount:280800000,accessories:28900000,vas:13900000,target:360000000,accTarget:36000000,vasTarget:18000000,qty:45,invoices:25,upt:45/25}
};

export const demoDailyFocus:DailyFocusReport={date:demoDailyReport.date,rowCount:30,accValue:28900000,vasValue:13900000,acc:[{label:"Dino",qty:9,value:5100000},{label:"Hastag",qty:10,value:6000000},{label:"IGA",qty:13,value:9900000},{label:"IBacks",qty:10,value:7900000}],vas:[{label:"Qoala",qty:4,value:10000000},{label:"Telkomsel",qty:3,value:1900000},{label:"XL",qty:2,value:1000000},{label:"Indosat",qty:2,value:1000000}]};
