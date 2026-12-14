type Agg = { qty: number; amount: number };
type Side = { scheme: Record<string, Agg>; vas: Record<string, Agg>; lob: Record<string, Record<string, Agg>> };
export type PresentationMetrics={sales:number;qty:number;transactions:number;traffic:number|null;cvr:number|null;upt:number|null;atv:number|null};
export type WeeklyPresentationData = { yearA?:string;yearB?:string; issueSummary?:string[]; reference?:import("./presentation-reference-source").ReferenceContext; notes?:{issues:string;actionPlan:string;support:string}; presentationMonth?:string; labelA: string; labelB: string; periodA: { start: string; end: string }; periodB: { start: string; end: string }; a: Side; b: Side; feedbackSummary?:string; targets?:{configured?:boolean;lob:Record<string,number>}; analysis?:Record<string,{review:string;actionPlan:string;target:number;achievement:number;gap:number}>;report?:{cutoff:string;generatedAt:string;metricsA:PresentationMetrics;metricsB:PresentationMetrics;staff:Array<{id:string;name:string;previous:PresentationMetrics;current:PresentationMetrics;device:number;accessories:number;vas:number}>;daily:Array<PresentationMetrics&{date:string}>;dailyA?:Array<PresentationMetrics&{date:string}>;feedback:string[];monthly?:{cutoff:string;current:{period:string;device:number;accessories:number;vas:number};mtm:{period:string;device:number;accessories:number;vas:number};lfl:{period:string;device:number;accessories:number;vas:number}|null}} };

export const lobKeys = ["IPHONE", "MAC", "IPAD", "APPLE WATCH", "AIRPODS"];
export const lobNames: Record<string, string> = { IPHONE: "iPhone", MAC: "MacBook", IPAD: "iPad", "APPLE WATCH": "Apple Watch", AIRPODS: "AirPods" };

function total(values: Record<string, Agg> = {}) { return Object.values(values).reduce((s, v) => ({ qty: s.qty + v.qty, amount: s.amount + v.amount }), { qty: 0, amount: 0 }); }
export function percent(previous: number, current: number) { return previous ? ((current - previous) / previous) * 100 : current ? null : 0; }
function movement(previous: number, current: number) {
  const value = percent(previous, current);
  if (value === null) return { value, text: "Baru", direction: "up" as const };
  if (Math.abs(value) < 0.05) return { value, text: "Tetap", direction: "flat" as const };
  const direction = value > 0 ? "up" as const : "down" as const;
  return { value, text: `${direction === "up" ? "Naik" : "Turun"} ${Math.abs(value).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`, direction };
}
function scheme(side: Side, key: string) {
  const aliases: Record<string, string[]> = { DEVICE: ["DEVICE", "DEVICES"], ACC: ["ACC", "ACCESSORIES"], VAS: ["VAS"] };
  return (aliases[key] || [key]).reduce((s, name) => ({ qty: s.qty + (side.scheme[name]?.qty || 0), amount: s.amount + (side.scheme[name]?.amount || 0) }), { qty: 0, amount: 0 });
}

export function weeklyPresentationModel(data: WeeklyPresentationData) {
  const categories = ["DEVICE", "ACC", "VAS"].map((name) => { const previous = scheme(data.a, name), current = scheme(data.b, name); return { name, previous, current, qtyMovement: movement(previous.qty, current.qty), amountMovement: movement(previous.amount, current.amount) }; });
  const overall = categories.reduce((s, row) => ({ previous: { qty: s.previous.qty + row.previous.qty, amount: s.previous.amount + row.previous.amount }, current: { qty: s.current.qty + row.current.qty, amount: s.current.amount + row.current.amount } }), { previous: { qty: 0, amount: 0 }, current: { qty: 0, amount: 0 } });
  const lobs = lobKeys.map((key) => { const previous = total(data.a.lob[key]), current = total(data.b.lob[key]); return { name: lobNames[key], previous, current, qtyMovement: movement(previous.qty, current.qty), amountMovement: movement(previous.amount, current.amount) }; });
  return { categories, lobs, overall: { ...overall, qtyMovement: movement(overall.previous.qty, overall.current.qty), amountMovement: movement(overall.previous.amount, overall.current.amount) } };
}

export function presentationTypeRows(data:WeeklyPresentationData,key:string){return [...new Set([...Object.keys(data.a.lob[key]||{}),...Object.keys(data.b.lob[key]||{})])].map(name=>{const previous=data.a.lob[key]?.[name]||{qty:0,amount:0},current=data.b.lob[key]?.[name]||{qty:0,amount:0};return{name,previous,current,qtyDelta:current.qty-previous.qty,amountDelta:current.amount-previous.amount,qtyMovement:movement(previous.qty,current.qty),amountMovement:movement(previous.amount,current.amount)}}).sort((a,b)=>a.qtyDelta-b.qtyDelta||a.amountDelta-b.amountDelta||a.name.localeCompare(b.name));}
