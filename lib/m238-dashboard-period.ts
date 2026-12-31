import {appleFiscalWeek,normalizeWeekLabel,type WeekPeriod} from "./m238-week-periods";
export type DashboardPeriodMode="daily"|"week"|"month"|"range";
export type DashboardDateRange={from:string;to:string};
const DAY=86400000;
const iso=(n:number)=>new Date(n).toISOString().slice(0,10);
const valid=(d:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+"T00:00:00Z"))&&iso(Date.parse(d+"T00:00:00Z"))===d;
export function validDateRange(from:string,to:string){return valid(from)&&valid(to)&&from>="2025-01-01"&&from<=to&&Date.parse(to)-Date.parse(from)<=366*DAY}
export function periodMonths(from:string,to:string){if(!validDateRange(from,to))return [];let y=Number(from.slice(0,4)),m=Number(from.slice(5,7));const out:string[]=[];while(y*12+m<=Number(to.slice(0,4))*12+Number(to.slice(5,7))){out.push(y+"-"+String(m).padStart(2,"0"));if(++m===13){m=1;y++}}return out}
const fmt=(d:string,monthOnly=false)=>new Intl.DateTimeFormat("id-ID",{...(monthOnly?{}:{day:"numeric"}),month:monthOnly?"long":"short",year:"numeric",timeZone:"UTC"}).format(new Date(d+"T00:00:00Z"));
export function periodLabel(mode:DashboardPeriodMode,period:string,range:DashboardDateRange,week:string){return mode==="month"?fmt(period+"-01",true):mode==="week"?week+" · FY"+fiscalYearFor(range.from):mode==="daily"?fmt(range.from):fmt(range.from)+" – "+fmt(range.to)}
export function fiscalYearFor(date:string){const y=Number(date.slice(0,4));const sep=Date.UTC(y,8,30),end=sep-((new Date(sep).getUTCDay()+1)%7)*DAY;return Date.parse(date)>end?y+1:y}
export function fiscalYearsWeeks(year:number,recorded:readonly WeekPeriod[]=[]):WeekPeriod[]{if(!Number.isInteger(year)||year<2025||year>2099)return [];const sep=Date.UTC(year-1,8,30),start=sep-((new Date(sep).getUTCDay()+1)%7)*DAY+DAY;const out:WeekPeriod[]=[];for(let d=start;fiscalYearFor(iso(d))===year;d+=7*DAY){const w=appleFiscalWeek(iso(d)),matching=recorded.find(x=>x.from===w.from&&x.to===w.to&&normalizeWeekLabel(x.label)===normalizeWeekLabel(w.label));out.push(matching||w)}return out}
