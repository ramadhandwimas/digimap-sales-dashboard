// Monthly Overview can use archived 2025 and all later live periods.
export function validOverviewPeriod(period:string){
 return /^20(?:2[5-9]|[3-9]\d)-(0[1-9]|1[0-2])$/.test(period);
}
export function overviewPeriodYears(today:string){
 const y=Number(today.slice(0,4)),last=Number.isInteger(y)&&y>=2025&&y<=2099?Math.min(2099,Math.max(2027,y+1)):2027;
 return Array.from({length:last-2025+1},(_,i)=>last-i);
}
export function overviewNeedsArchive(lite:boolean,period:string,rangeFrom?:string){
 return !lite||(rangeFrom??period)<"2026-01";
}
export function overviewLiveDate(date:string){
 return /^20\d{2}-\d{2}-\d{2}$/.test(date)&&date>="2026-01-01";
}
// The labeled Compare 2025 vs 2026 must retain all of 2026 after rollover.
export function overviewCompareThroughMonth(today:string,compareYear=2026){
 const year=Number(today.slice(0,4)),month=Number(today.slice(5,7));
 return year>compareYear?12:year<compareYear?0:Math.max(0,Math.min(12,month));
}
