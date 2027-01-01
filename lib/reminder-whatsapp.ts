// Text-only WhatsApp reminders based on the exact existing reminder results.
type MissingLobRow={name:string;label:string;on:number[];cover:number[];unknown:number[]};
type MissingLobSummary={from:string;date:string;rows:MissingLobRow[]};
const clean=(v:string)=>v.trim().replace(/[\r\n]+/g," ");
const displayDate=(date:string)=>new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(date+"T00:00:00+07:00"));
export const reminderWhatsAppUrl=(message:string)=>message?("https://wa.me/?text="+encodeURIComponent(message)):"";

export function cxReminderMessage(date:string,missing:readonly {name:string}[],verified:boolean){
 if(!verified||!missing.length)return "";
 const names=missing.map(row=>clean(row.name)).filter(Boolean);
 if(!names.length)return "";
 return [
  "*REMINDER CX & NEW MEMBER – M238 PIM 2*",
  displayDate(date),
  "",
  `*Belum isi: ${names.length} staff*`,
  ...names.map(name=>`• ${name}`),
  "",
  "Team, tolong segera isi CX & New Member ya. Yang sudah isi bisa abaikan reminder ini."
 ].join("\n");
}

export function lobReminderMessage(summary:MissingLobSummary|null,verified:boolean){
 if(!verified||!summary)return "";
 const champions=summary.rows.filter(row=>row.on.length);
 const coverage=summary.rows.filter(row=>row.cover.length);
 const unknown=summary.rows.filter(row=>row.unknown.length);
 // No individual reminder when the schedule could not establish responsibility.
 if(!champions.length&&!coverage.length)return "";
 const period=summary.from===summary.date?displayDate(summary.date):`${displayDate(summary.from)} – ${displayDate(summary.date)}`;
 const lines=["*REMINDER LOB CHAMPION – M238 PIM 2*",period];
 if(champions.length)lines.push("","*Champion belum report:*",...champions.map(row=>`• ${clean(row.name)} – ${clean(row.label)} (tgl ${row.on.join(", ")})`));
 if(coverage.length)lines.push("","*Report Store belum masuk (Champion OFF/tugas lain):*",...coverage.map(row=>`• ${clean(row.label)} (tgl ${row.cover.join(", ")})`));
 if(unknown.length)lines.push("","*Jadwal belum terverifikasi (bukan reminder pribadi):*",...unknown.map(row=>`• ${clean(row.label)} (tgl ${row.unknown.join(", ")})`));
 lines.push("","Team, tolong lengkapi report yang belum masuk ya. Yang sudah report bisa abaikan.");
 return lines.join("\n");
}
