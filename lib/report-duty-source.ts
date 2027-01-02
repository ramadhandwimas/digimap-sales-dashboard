import {getSheetRanges,getSheetRangesFresh} from "@/lib/google-sheets";
import {ROSTER_CONFIG_RANGE,ROSTER_HISTORY_RANGE,rosterHistory,validDate} from "@/lib/m238-roster-history";
import {buildDutyRoster,type DutyRoster} from "@/lib/report-duty-roster";
const SOURCE_ID="160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const MASTER_ID="1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
export async function loadDutyRoster(date:string,email:string,key:string,fresh=true):Promise<DutyRoster>{
 if(!validDate(date))return {date,available:false,staff:[],warning:"Tanggal Schedule tidak valid."};
 try{
  const read=(id:string,ranges:string[])=>fresh?getSheetRangesFresh(id,ranges,email,key):getSheetRanges(id,ranges,email,key,false,true);
  const [[weekly],[config,journal]]=await Promise.all([
   read(MASTER_ID,["'Schedule weekly'!A1:J3000"]),
   read(SOURCE_ID,[ROSTER_CONFIG_RANGE,ROSTER_HISTORY_RANGE])
  ]);
  return buildDutyRoster(date,weekly||[],config||[],rosterHistory(journal||[]));
 }catch{return {date,available:false,staff:[],warning:"Schedule gagal dibaca. Muat ulang untuk memeriksa staff yang masuk."}}
}
