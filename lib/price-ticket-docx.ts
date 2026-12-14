import {readOriginalTicket} from "@/lib/price-ticket-platform";
import JSZip from "jszip";
import {monthly,ticketMonthly,type PriceTicketTemplate,type TicketSyncResult} from "@/lib/price-ticket";

export class PriceTicketDocxError extends Error{
  constructor(message:string,public status=409){super(message)}
}

const digits=(value:number)=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:0}).format(value);

function replaceAcrossTextRuns(segment:string,pattern:RegExp,replacements:Map<string,string>,seen:Set<string>){
  const textRun=/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
  const values=[...segment.matchAll(textRun)].map(match=>match[1]);
  if(!values.length)return segment;
  const joined=values.join("");
  const matches=[...joined.matchAll(pattern)];
  if(!matches.length)return segment;
  let offset=0;
  const starts=values.map(value=>{const start=offset;offset+=value.length;return start});
  // Work backwards so original offsets stay valid. Keep all runs and their formatting,
  // including when an installment gains or loses a thousands separator.
  for(const match of matches.reverse()){
    const before=match[0],after=replacements.get(before)!;
    const start=match.index!,end=start+before.length;
    const first=starts.findLastIndex(at=>at<=start);
    let consumed=0;
    for(let i=first;i<values.length&&starts[i]<end;i++){
      const localStart=Math.max(0,start-starts[i]);
      const originalEnd=starts[i+1]??joined.length;
      const localEnd=Math.min(end,originalEnd)-starts[i];
      const next=originalEnd>=end?after.length:Math.min(after.length,consumed+localEnd-localStart);
      values[i]=values[i].slice(0,localStart)+after.slice(consumed,next)+values[i].slice(localEnd);
      consumed=next;
    }
    seen.add(before);
  }
  let node=0;
  return segment.replace(textRun,(whole)=>whole.replace(/(<w:t(?:\s[^>]*)?>)[\s\S]*?(<\/w:t>)/,(_match,open,close)=>open+values[node++]+close));
}

export async function renderPriceTicketDocx(ticket:PriceTicketTemplate,resolved:TicketSyncResult){
  if(resolved.status==="BLOCKED")throw new PriceTicketDocxError("Word diblokir karena ada SKU yang belum ditemukan atau memiliki harga konflik. Periksa status sinkronisasi lebih dulu.");
  const source=await readOriginalTicket("master",ticket.masterFile);
  if(!resolved.changedCount)return source;
  const replacements=new Map<number,number>();
  for(const item of resolved.slots){
    if(item.status!=="CHANGED"||!item.currentFullPrice)continue;
    const pairs:[number,number][]=[[item.oldMonthlyPrice??monthly(item.oldFullPrice),ticketMonthly(ticket,item.currentFullPrice)]];
    if(ticket.wordPriceFields!=="monthly")pairs.unshift([item.oldFullPrice,item.currentFullPrice]);
    for(const [before,after] of pairs){
      const existing=replacements.get(before);
      if(existing!=null&&existing!==after)throw new PriceTicketDocxError("Perubahan harga menghasilkan nominal yang ambigu. Word tidak diterbitkan.");
      replacements.set(before,after);
    }
  }
  const archive=await JSZip.loadAsync(source);
  const document=archive.file("word/document.xml");
  if(!document)throw new PriceTicketDocxError("Struktur master Word tidak valid.",500);
  const xml=await document.async("string");
  const formatted=new Map([...replacements].map(([before,after])=>[digits(before),digits(after)]));
  if(!formatted.size)return source;
  const pattern=new RegExp(`(?<![0-9.])(?:${[...formatted.keys()].map(key=>key.replaceAll(".","\\.")).join("|")})(?![0-9.])`,"g");
  const seen=new Set<string>();
  // Word text boxes can contain paragraphs nested inside outer paragraphs.
  // Treat either paragraph boundary as a separator rather than joining their runs.
  const updated=xml.split(/(<\/?w:p(?=[\s/>])[^>]*>)/g)
    .map((segment,index)=>index%2?segment:replaceAcrossTextRuns(segment,pattern,formatted,seen)).join("");
  for(const before of formatted.keys()){
    if(!seen.has(before))throw new PriceTicketDocxError(`Nominal lama ${before} tidak ditemukan pada master Word. File tidak diterbitkan agar format tetap aman.`);
  }
  archive.file("word/document.xml",updated);
  return Buffer.from(await archive.generateAsync({type:"uint8array",compression:"DEFLATE",compressionOptions:{level:6}}));
}
