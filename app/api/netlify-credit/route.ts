import {NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,verifySessionToken} from "@/lib/auth-session";
import {getSheetRanges} from "@/lib/google-sheets";
import {isStoreSpv} from "@/lib/spv-access";
import {parseOfficialRow} from "@/lib/netlify-credit-monitor";

// Private, separate spreadsheet. The dashboard service account has reader
// access only; the scheduled observer is the sole writer of the snapshot.
const SOURCE="1hY3Nl-uqKxiO4usaKuUeDRNusny8BQUQiHHQ-5MLWcg";
const headers={"cache-control":"private, no-store"};
export async function GET(req:NextRequest){
 try{
  const session=verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if(!session)return NextResponse.json({error:"Sesi login berakhir."},{status:401,headers});
  const email=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,key=process.env.GOOGLE_PRIVATE_KEY;
  if(!email||!key)return NextResponse.json({error:"Koneksi snapshot belum tersedia."},{status:503,headers});
  if(!session.isSpv&&!await isStoreSpv(session.nik,email,key))return NextResponse.json({error:"Limit hosting hanya tersedia untuk SPV."},{status:403,headers});
  const [rows]=await getSheetRanges(SOURCE,["Credits!A2:O2"],email,key);
  const snapshot=parseOfficialRow(rows?.[0]);
  return NextResponse.json({snapshot},{headers});
 }catch{
  return NextResponse.json({error:"Snapshot Netlify belum dapat dibaca."},{status:503,headers});
 }
}
