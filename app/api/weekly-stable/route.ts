import {NextRequest,NextResponse} from "next/server";
import {GET as legacyWeeklyGet} from "@/app/api/weekly/route";

function orderedWeeks(values:unknown){return Array.isArray(values)?[...new Set(values.map(String).filter(v=>/^Week \d+ Q\d+$/i.test(v)))]:[]}
async function read(req:NextRequest){const response=await legacyWeeklyGet(req),body=await response.json();return{response,body}}
export async function GET(req:NextRequest){
 try{
  const {response,body}=await read(req);
  if(!response.ok)return NextResponse.json(body,{status:response.status,headers:{"cache-control":"no-store"}});
  // The report builder resolves the active fiscal date window; do not override it with latest populated Sheet labels.
  return NextResponse.json({...body,availableWeeks:orderedWeeks(body.availableWeeks)},{headers:{"cache-control":"no-store"}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Weekly Report gagal dibaca"},{status:500,headers:{"cache-control":"no-store"}})}
}
