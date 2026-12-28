import {NextResponse} from "next/server";
import {getSheetColumns} from "@/lib/google-sheets";
import {buildWeekPeriods,weekPeriodsWithCurrent,type WeekPeriod} from "@/lib/m238-week-periods";

const source="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const ranges=["'Data Copas'!A2:A","'Data Copas'!O2:P"];
const headers={"Cache-Control":"private, no-store"};
let cache:{expires:number;weeks:WeekPeriod[]}|undefined;
export async function GET(){
 const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
 if(!email||!key)return NextResponse.json({error:"Sumber periode belum tersedia"},{status:503,headers});
 if(cache&&cache.expires>Date.now())return NextResponse.json({weeks:weekPeriodsWithCurrent(cache.weeks)},{headers});
 try{
  const [[dates=[]]=[],[labels=[],stores=[]]=[]]=await getSheetColumns(source,ranges,email,key);
  const weeks=buildWeekPeriods(dates,labels,stores);
  if(weeks.length)cache={expires:Date.now()+60_000,weeks};
  return NextResponse.json({weeks:weekPeriodsWithCurrent(weeks)},{headers});
 }catch{
  return NextResponse.json({error:"Daftar Week gagal dimuat. Coba lagi."},{status:503,headers});
 }
}
