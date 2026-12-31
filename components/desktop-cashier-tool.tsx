"use client";

import dynamic from "next/dynamic";
const DailySalesTools=dynamic(()=>import("@/components/m238-data-actions").then(m=>m.DailySalesDataActions));
const Compile=dynamic(()=>import("@/components/m996-compile-report"));
const Pricelist=dynamic(()=>import("@/components/accessory-pricelist-upload"));
const Vas=dynamic(()=>import("@/components/vas-pricelist-upload"));
const ExchangeInvoiceInput=dynamic(()=>import("@/components/exchange-invoice-input"));
const CopasRepair=dynamic(()=>import("@/components/data-copas-repair"));
const SohTools=dynamic(()=>import("@/components/m238-data-actions").then(m=>m.SohDataActions));
const StockRequest=dynamic(()=>import("@/components/stock-request-md"));

export type CashierView="cashier-spw"|"cashier-cutoff"|"cashier-exchange"|"cashier-compile"|"cashier-device"|"cashier-accessory"|"cashier-vas"|"cashier-invoices"|"cashier-copas-repair"|"cashier-spw-clear"|"cashier-soh-upload"|"cashier-soh-clear"|"cashier-stock-request";

// Daily Sales reloads fresh data when reopened.
function onChanged(){}

export default function DesktopCashierTool({view}:{view:CashierView}){
 if(view==="cashier-invoices")return <ExchangeInvoiceInput initialTab="check" onSaved={onChanged}/>;
 if(view==="cashier-copas-repair")return <CopasRepair/>;
 if(view==="cashier-stock-request")return <StockRequest/>;
 if(view==="cashier-soh-upload"||view==="cashier-soh-clear")return <SohTools tool={view==="cashier-soh-upload"?"soh-upload":"soh-clear"} onChanged={onChanged}/>;
 if(view==="cashier-compile")return <Compile/>;
 if(view==="cashier-vas")return <Vas/>;
 if(view==="cashier-device"||view==="cashier-accessory")return <Pricelist kind={view==="cashier-device"?"device":"accessory"}/>;
 return <DailySalesTools tool={view==="cashier-spw"?"spw-upload":view==="cashier-cutoff"?"cutoff":view==="cashier-spw-clear"?"spw-clear":"exchange"} onChanged={onChanged}/>;
}
