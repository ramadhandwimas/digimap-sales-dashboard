import {cashAmount,CASH_CATEGORIES,emptyCashRow,type CashCategory,type CashRow} from "./petty-cash";

export type ReceiptReading={date:string;pcv:string;description:string;amount:string;category:CashCategory|"";note:string;summary?:boolean;multiple?:boolean};
const MONTHS:Record<string,number>={jan:1,januari:1,january:1,feb:2,februari:2,february:2,mar:3,maret:3,march:3,apr:4,april:4,mei:5,may:5,jun:6,juni:6,june:6,jul:7,juli:7,july:7,agu:8,ags:8,agustus:8,aug:8,august:8,sep:9,september:9,okt:10,oct:10,oktober:10,october:10,nov:11,november:11,des:12,dec:12,desember:12,december:12};
const compact=(s:string)=>s.replace(/\s+/g," ").trim();
const iso=(y:number,m:number,d:number)=>{
 if(y>=20&&y<100)y+=2000;
 if(y<2000||y>2099)return "";
 const s=[y,String(m).padStart(2,"0"),String(d).padStart(2,"0")].join("-");
 return Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:"";
};
function datesFrom(line:string){
 const dates:string[]=[];
 for(const m of line.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) dates.push(iso(+m[1],+m[2],+m[3]));
 for(const m of line.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/g)) dates.push(iso(+m[3],+m[2],+m[1]));
 for(const m of line.matchAll(/\b(\d{1,2})[ -]+([a-zA-Z]{3,9})[ ,-]+(20\d{2}|\d{2})\b/g)) dates.push(iso(+m[3],MONTHS[m[2].toLowerCase()]||0,+m[1]));
 return dates.filter(Boolean);
}
const distinct=(values:string[])=>[...new Set(values.filter(Boolean))];
const only=(values:string[])=>distinct(values).length===1?distinct(values)[0]:"";
function normalizeAmount(value:string){
 let s=value.trim().replace(/^Rp\.?\s*/i,"").replace(/\s+/g,"");
 if(/^\d+(?:[.,]\d{3})+(?:[.,]00)?$/.test(s))s=s.replace(/[.,]00$/,"").replace(/[.,]/g,"");
 else if(/^\d+[.,]00$/.test(s))s=s.slice(0,-3);
 if(!/^\d{2,10}$/.test(s)||+s<=0)return "";
 return String(Number(s));
}
export function receiptIsSummary(text:string){return /\bPETTY\s+CASH\s+REPLENISHMENT\s+SUMMARY\b/i.test(compact(text))}
export function readReceiptText(text:string,confidence=100):ReceiptReading{
 const blank:ReceiptReading={date:"",pcv:"",description:"",amount:"",category:"",note:""};
 if(receiptIsSummary(text))return {...blank,summary:true,note:"Halaman ringkasan PCRS tidak dimasukkan lagi sebagai transaksi."};
 const lines=text.slice(0,16000).split(/\r?\n/).map(compact).filter(Boolean);
 const repeatedLabels=new Map<string,number>();
 for(const m of text.matchAll(/\b(?:no[.,]?\s*(order|struk|invoice)|(receipt|invoice)\s*(?:no[.,]?|#))\b/gi)){const key=(m[1]||m[2]).toLowerCase();repeatedLabels.set(key,(repeatedLabels.get(key)??0)+1);}
 if([...repeatedLabels.values()].some(n=>n>1))return {...blank,multiple:true,note:"Ada beberapa struk pada satu bukti. Unggah foto satu per struk, atau isi transaksi tersebut satu per satu di tabel."};
 const sheet=lines.join(" ");
 const gramedia=/\bGRAMEDIA\b/i.test(sheet),club=/\bINDOMAR[CG]O\b|CIRACAS\s+CLUB/i.test(sheet);
 const getDates=(line:string)=>{
  if(gramedia){const match=line.match(/^\s*(\d{1,2})\/(\d{1,2})\/(20\d{2})(?:\s|$)/);if(match)return [iso(+match[3],+match[1],+match[2])].filter(Boolean)}
  return datesFrom(line);
 };
 const validDates=lines.filter(l=>!/jatuh tempo|due date|estimasi|dikirim|delivery|pay by|kadaluarsa|expir|pengukuhan|npwp|pengesahan/i.test(l));
 const labeled=validDates.filter(l=>/\b(?:tanggal|date|tgl|waktu)\b/i.test(l)).flatMap(getDates);
 const timed=gramedia?validDates.filter(l=>/^\d{1,2}\/\d{1,2}\/20\d{2}\s+\d{1,2}:\d{2}/.test(l)).flatMap(getDates):[];
 const all=validDates.flatMap(getDates),date=only(timed)||(distinct(labeled).length?only(labeled):only(all));
 const totals:string[]=[],aux:string[]=[],subtotal:string[]=[],gramediaItem:string[]=[];
 const strong=/^(?:\s*\*+\s*)?(?:grand\s*total|total\s*(?:akhir|tagihan|pembayaran|bayar|belanja)|jumlah\s*(?:bayar|tagihan)|amount\s*due|total\s*due)\b[ .:=]*/i;
 const simple=/^(?:total|bayar)\b[ .:=]*/i;
 const tender=/^(?:BCA(?:[- ]CC)?|QRIS|EDC(?:\s+BCA)?|Transfer|Kartu)\b[ .:=]*/i;
 const amountOnly=/^(?:R(?:p|o)?\.?\s*)?([\d.,; ]+)\s*(?:IDR)?\s*$/i;
 const capture=(tail:string)=>{const match=tail.replace(/^[‘’'"|]+/,"").match(amountOnly);return match?normalizeAmount(match[1].replace(/;/g,".")):""};
 lines.forEach((line,i)=>{
  if(gramedia&&/^\d+\s*x\s/i.test(line)){const m=line.match(/Rp\s*([\d.,; ]+)\s*[^\w\s]?$/i);if(m)gramediaItem.push(normalizeAmount(m[1].replace(/;/g,".")))}
  const gramediaTender=gramedia?line.match(/^BA\s+(?=\d)/i):null;
  const match=line.match(strong)??line.match(simple)??line.match(tender)??gramediaTender??line.match(/^sub\s*total\b[ .:=]*/i);
  if(!match)return;
  const tail=line.slice(match[0].length).trim();
  const nearby=!tail?lines[i+1]||"":"";
  const found=capture(tail)||capture(nearby);
  if(found)(/^sub/i.test(line)?subtotal:(tender.test(line)||gramediaTender)?aux:totals).push(found);
 });
 const payable=distinct(totals),paid=distinct(aux);
 const verified=only(totals);
 const subtotalMatch=!!paid.length&&only(subtotal)===paid[0];
 const itemMatch=!!paid.length&&gramediaItem.length===1&&only(gramediaItem)===paid[0]&&!distinct(subtotal).some(n=>n!==paid[0]);
 const corroborated=gramedia&&paid.length===1&&(subtotalMatch||itemMatch)?paid[0]:"";
 const conflict=payable.length>1||(!!verified&&paid.length>0&&!paid.includes(verified));
 const amount=conflict?"":verified||corroborated;
 const pcv=only(lines.map(l=>l.match(/\bPCV\s*(?:NO\.?|#)?\s*[:.\-]?\s*(\d{1,6}(?:[-/.][A-Z0-9]{1,12})?)(?![A-Z0-9])/i)?.[1]??""));
 const labels=lines.map(l=>l.match(/^(?:deskripsi|description|keperluan|keterangan|item|barang|produk)\s*[:=]\s*(.{3,110})$/i)?.[1]??"");
 const cleanProduct=(l:string)=>l.replace(/\s+(?:Rp\.?\s*\d[\d.,]*|\d{1,2}\s*[x×]\s*\d[\d.,]*)\s*$/i,"").trim();
 const known=lines.map(l=>l.match(/\b(?:isi\s*ulang\s+(?:aqua\s*)?galon|print\s*(?:(?:&|dan)\s*laminating)?|laminating|tinta\s+(?:printer|stempel)|kertas\s+hvs|plastik\s+sampah|ti(?:s|ss)ue|tisu|kabel\s+roll|materai|ongkir|biaya\s+admin(?:istrasi)?\b)[^\d]{0,17}/i)?.[0]?.trim()??"");
 const description=only(labels.map(cleanProduct))||
  (gramedia&&/paper\s+bag/i.test(sheet)?"Paper bag Gramedia":gramedia&&/paper\s+one|kertas\s+a4/i.test(sheet)?"Kertas A4 Gramedia":only(known))||
  (club?"Nota CLUB (cek item)":"");
 const choices:CashCategory[]=[];
 if(/\b(parkir|tol|transportasi|bensin|taksi|ojek)\b/i.test(description))choices.push("transport");
 if(/\b(ongkir|kurir|pengiriman|freight)\b/i.test(description))choices.push("freight");
 if(/\b(print|fotokopi|laminating|tinta printer|atk|kertas hvs|stempel|stampel)\b/i.test(description))choices.push("stationery");
 if(/\b(biaya (?:admin(?:istrasi)?|transfer) bank|bank charge)\b/i.test(description))choices.push("bankCharge");
 if(/\b(galon|tissue|tisue|tisu|plastik sampah|paper bag|nota club)\b/i.test(description))choices.push("sundries");
 const low=confidence<50;
 const issues=[conflict?"Ada nominal berbeda; cek total di bukti.":"",!amount&&!conflict?"Total belum terbaca.":"",!date?"Tanggal transaksi belum pasti.":"",low?"Foto kurang jelas; cek ulang isian.":""].filter(Boolean);
 return {date:low&&!corroborated?"":date,pcv,description:description.slice(0,250),amount:low&&!corroborated&&!(verified&&paid.length===1&&verified===paid[0])?"":amount,category:choices.length===1?choices[0]:"",note:issues.join(" ")||"Cocokkan isian ini dengan bukti sebelum memasukkan ke tabel."};
}
const pcvKey=(s:string)=>s.trim().toUpperCase().replace(/^0+(?=\d)/,"");
export function addReceiptRow(rows:CashRow[],reading:ReceiptReading):CashRow[]{
 const pcv=reading.pcv.trim(),description=compact(reading.description),date=reading.date;
 if(reading.summary||reading.multiple)throw Error("Bukti ini tidak bisa dimasukkan sebagai satu transaksi.");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!datesFrom(date).includes(date)||!pcv||pcv.length>30||!description||description.length>250||!reading.category||!CASH_CATEGORIES.includes(reading.category)||!cashAmount(reading.amount))throw Error("Lengkapi tanggal, PCV, deskripsi, kategori, dan nominal sebelum memasukkan.");
 if(rows.some(r=>pcvKey(r.pcv)===pcvKey(pcv)))throw Error("Nomor PCV sudah ada. Koreksi baris yang ada atau pilih nomor lain; data lama tidak ditimpa.");
 const row={...emptyCashRow(),date,pcv,description,[reading.category]:String(cashAmount(reading.amount))};
 const free=rows.findIndex(r=>Object.values(r).every(v=>!v.trim()));
 if(free>=0)return rows.map((v,i)=>i===free?row:v);
 if(rows.length>=100)throw Error("Tabel sudah berisi 100 baris. Tidak ada transaksi yang ditambahkan.");
 return [...rows,row];
}
