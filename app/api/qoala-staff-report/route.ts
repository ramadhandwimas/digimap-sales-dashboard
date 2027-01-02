import {NextRequest,NextResponse} from "next/server";
import {getSheetRanges} from "@/lib/google-sheets";
import {readExchangeState} from "@/lib/exchange-detail-store";
import {adjustExchangeSales} from "@/lib/exchange-detail";
import {parseSalesRow} from "@/lib/m238-sales-sanitize";
import {buildQoalaStaffReport,qoalaReportRanges,VAS_REPORT_LABELS,type VasReportProvider} from "@/lib/qoala-staff-report";
const SOURCE="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
export async function GET(req:NextRequest){
 const from=req.nextUrl.searchParams.get("from")||"",to=req.nextUrl.searchParams.get("to")||"";
 const provider=req.nextUrl.searchParams.get("provider")||"qoala";
 if(!Object.hasOwn(VAS_REPORT_LABELS,provider))return NextResponse.json({error:"Provider report tidak valid."},{status:400});
 const ranges=qoalaReportRanges(from,to);
 if(!ranges)return NextResponse.json({error:"Periode report tidak valid."},{status:400});
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;if(!email||!key)return NextResponse.json({error:"Google Sheets belum dikonfigurasi."},{status:503});
 try{
  const [fetched,state]=await Promise.all([getSheetRanges(SOURCE,[...ranges,"Config!H1:L120"],email,key),readExchangeState({email,key},{report:true})]);
  const config=fetched[ranges.length]||[];
  const raw=fetched.slice(0,ranges.length).flatMap((rows,i)=>rows.map(parseSalesRow).filter(row=>ranges[i].includes("Archive 2025")?row.date<"2026-01-01":row.date>="2026-01-01"));
  const sales=adjustExchangeSales(raw,state);
  return NextResponse.json({...buildQoalaStaffReport(config,sales,from,to,provider as VasReportProvider),provider,providerLabel:VAS_REPORT_LABELS[provider as VasReportProvider],source:"Data Copas bersih · M238 · tanpa SPV",generatedAt:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Report VAS belum dapat dimuat."},{status:500})}
}
