"use client";

import dynamic from "next/dynamic";
const DailySalesTools=dynamic(()=>import("@/components/m238-data-actions").then(m=>m.DailySalesDataActions));
const Compile=dynamic(()=>import("@/components/m996-compile-report"));
const Pricelist=dynamic(()=>import("@/components/accessory-pricelist-upload"));
const Vas=dynamic(()=>import("@/components/vas-pricelist-upload"));

// Daily Sales reloads fresh data when reopened.
function onChanged(){}

export default function DesktopCashierTool({view}:{view:"cashier-spw"|"cashier-cutoff"|"cashier-exchange"|"cashier-compile"|"cashier-device"|"cashier-accessory"|"cashier-vas"}){
 if(view==="cashier-compile")return <Compile/>;
 if(view==="cashier-vas")return <Vas/>;
 if(view==="cashier-device"||view==="cashier-accessory")return <Pricelist kind={view==="cashier-device"?"device":"accessory"}/>;
 return <DailySalesTools tool={view==="cashier-spw"?"spw-upload":view==="cashier-cutoff"?"cutoff":"exchange"} onChanged={onChanged}/>;
}
