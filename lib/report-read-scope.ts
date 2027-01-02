import {jakartaDate} from "./m238-week-periods";
import {validDate} from "./m238-roster-history";

// One period request includes the roster of the initial date. Historical
// dates are selected from actual rows; no report data is manufactured.
export function reportReadScope(params:URLSearchParams,today=jakartaDate()){
 const date=params.get("date")||"",period=params.get("period")||"",from=params.get("from")||"",to=params.get("to")||"";
 if((date&&!validDate(date))||(period&&!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(period))||((from||to)&&(!validDate(from)||!validDate(to)||from>to)))throw Error("Periode report tidak valid.");
 const initialDutyDate=date||(params.get("includeDuty")==="1"?(from?(today>=from&&today<=to?today:to):period===today.slice(0,7)||!period?today:""):"");
 return {
  date,period,from,to,initialDutyDate,
  matches:(d:string)=>(!date||d===date)&&(!period||d.startsWith(period))&&(!from||d>=from&&d<=to),
  dutyDate:(rows:readonly {date:string}[])=>initialDutyDate||(params.get("includeDuty")==="1"?
   (from?(today>=from&&today<=to?today:to):
    period?(period===today.slice(0,7)?today:rows.map(r=>r.date).sort().at(-1)||period+"-01"):today):"")
 };
}
