import type {PresentationWeek} from "./presentation-selection";
import type {WeeklyPresentationData} from "./weekly-presentation";

export type PresentationCompare = WeeklyPresentationData & {availableWeekEntries:PresentationWeek[]};

export function matchesPresentationWeeks(report:PresentationCompare|null, previous:PresentationWeek, current:PresentationWeek) {
 return !!report&&report.labelA===previous.label&&report.yearA===previous.year&&report.labelB===current.label&&report.yearB===current.year;
}

class CompareResponseError extends Error {
 constructor(message:string,readonly retryable=false){super(message)}
}
const COPY={
 session:"Sesi dashboard habis. Masuk lagi lewat halaman login M238, lalu buka Presentasi.",
 invalid:"Server belum mengirim data pembanding yang lengkap. Coba lagi sebentar.",
 connection:"Koneksi ke server presentasi terputus. Coba lagi saat koneksi stabil.",
 limit:"Server presentasi sedang sibuk. Coba lagi sebentar.",
};
const isObject=(value:unknown):value is Record<string,unknown>=>typeof value==="object"&&value!==null&&!Array.isArray(value);
const isWeek=(value:unknown)=>isObject(value)&&typeof value.label==="string"&&/^Week \d+ Q\d+$/i.test(value.label)&&typeof value.year==="string"&&/^\d{4}$/.test(value.year)&&typeof value.firstDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value.firstDate);
const isSide=(value:unknown)=>isObject(value)&&isObject(value.scheme)&&isObject(value.lob)&&isObject(value.vas);
const isPeriod=(value:unknown)=>isObject(value)&&typeof value.start==="string"&&typeof value.end==="string";
function readReport(value:unknown):PresentationCompare{
 if(!isObject(value)||!Array.isArray(value.availableWeekEntries)||!value.availableWeekEntries.every(isWeek)||
 typeof value.labelA!=="string"||typeof value.labelB!=="string"||typeof value.yearA!=="string"||typeof value.yearB!=="string"||
 !isPeriod(value.periodA)||!isPeriod(value.periodB)||!isSide(value.a)||!isSide(value.b))throw new CompareResponseError(COPY.invalid,true);
 return value as PresentationCompare;
}

export async function fetchPresentationCompare(url:string,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<PresentationCompare>{
 for(let attempt=0;attempt<2;attempt++){
  try{
   const response=await fetcher(url,{cache:"no-store",signal,headers:{Accept:"application/json"}});
   const landedOnLogin=response.redirected&&/\/login\/?(?:[?#]|$)/.test(response.url);
   if(landedOnLogin||response.status===401)throw new CompareResponseError(COPY.session);
   if(response.status===403)throw new CompareResponseError("Akun ini tidak punya akses ke data presentasi.");
   if(response.status===429)throw new CompareResponseError(COPY.limit);
   if([502,503,504].includes(response.status)&&!response.headers.get("content-type")?.includes("json"))throw new CompareResponseError(COPY.limit,true);
   if(!response.headers.get("content-type")?.includes("json"))throw new CompareResponseError(COPY.invalid,response.ok||[502,503,504].includes(response.status));
   let payload:unknown;
   try{payload=await response.json()}catch(error){if(signal.aborted||(error instanceof Error&&error.name==="AbortError"))throw error;throw new CompareResponseError(COPY.invalid,response.ok||[502,503,504].includes(response.status))}
   if(!response.ok)throw new CompareResponseError("Server belum bisa memuat data presentasi. Coba lagi sebentar.",[502,504].includes(response.status));
   return readReport(payload);
  }catch(error){
   if(signal.aborted||(error instanceof Error&&error.name==="AbortError"))throw error;
   if(error instanceof CompareResponseError){if(!error.retryable||attempt)throw error}
   else if(attempt)throw new CompareResponseError(COPY.connection);
  }
 }
 throw new CompareResponseError(COPY.connection);
}
