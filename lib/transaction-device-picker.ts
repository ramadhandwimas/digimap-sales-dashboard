import {stockLimit,type QueueDeviceMeta,type QueueProduct} from "./transaction-queue";
export const variantFields=["chip","size","ram","capacity","connectivity","configuration","variant","color"] as const;
export type VariantField=typeof variantFields[number];
export const variantLabels:Record<VariantField,string>={chip:"Chip",size:"Ukuran",ram:"RAM",capacity:"Kapasitas",connectivity:"Konektivitas",configuration:"Konfigurasi",variant:"Varian",color:"Warna"};
const bucketOrder=["iPhone","Mac","iPad","Watch","AirPods","Pencil","Keyboard","Lainnya"];
export function lobLabel(lob:string){return ({Mac:"MacBook",Watch:"Apple Watch",Pencil:"Apple Pencil",Keyboard:"Keyboard",Lainnya:"Lainnya"} as Record<string,string>)[lob]||lob}
const known=(value?:string)=>value&&!/^unknown(?:\s|$)/i.test(value)?value.trim():"";
export function pickerMeta(p:QueueProduct):QueueDeviceMeta{
 const base=p.deviceMeta??{lob:p.lob||"Lainnya",model:p.name};
 const meta={...base,lob:known(base.lob)||"Lainnya",model:known(base.model)||p.name};
 const part=p.sku.toUpperCase().match(/^(?:APP)?(MKFT4|MKFU4|MKFX4|MKFW4)(?:[A-Z0-9]{1,3}\/A)?$/)?.[1];
 if(meta.lob==="AirPods"&&part)meta.variant=part==="MKFT4"||part==="MKFX4"?"WC":"Biasa";
 return meta;
}
const memoryRanks=(value:string)=>Array.from(value.matchAll(/(\d+(?:\.\d+)?)\s*(GB|TB)\b/gi),m=>Number(m[1])*(m[2].toUpperCase()==="TB"?1024:1));
const sorted=(values:string[])=>[...new Set(values.filter(Boolean))].sort((a,b)=>{
 const x=memoryRanks(a),y=memoryRanks(b);
 if(x.length&&y.length){for(let i=0;i<Math.min(x.length,y.length);i++){if(x[i]!==y[i])return x[i]-y[i]}}
 return a.localeCompare(b,"id",{numeric:true});
});
function optionStock(products:QueueProduct[]){
 const known=products.filter(p=>p.availableStock!=null);
 return {available:known.reduce((n,p)=>n+(p.availableStock??0),0),unknown:known.length!==products.length,pending:products.some(p=>(p.soh??0)>0&&(p.stockPendingCheck??0)>0),canChoose:products.some(p=>stockLimit(p)>0)};
}
type PickerSelection={lob?:string;model?:string;fields?:Partial<Record<VariantField,string>>;skuId?:string};
export function pickerView(products:QueueProduct[],selection:PickerSelection={},projectMeta:(p:QueueProduct)=>QueueDeviceMeta=pickerMeta){
 const rows=products.filter(p=>p.category==="Device"||p.category==="Accessories"&&Boolean(p.deviceMeta)).map(p=>({p,meta:projectMeta(p)}));
 const lobs=[...new Set(rows.map(r=>r.meta.lob))].sort((a,b)=>{const i=bucketOrder.indexOf(a),j=bucketOrder.indexOf(b);return (i<0?99:i)-(j<0?99:j)||a.localeCompare(b)});
 const lob=selection.lob&&lobs.includes(selection.lob)?selection.lob:lobs[0]??"";
 const lobRows=rows.filter(r=>r.meta.lob===lob);
 const models=[...new Set(lobRows.map(r=>r.meta.model))];
 const model=selection.model&&models.includes(selection.model)?selection.model:models[0]??"";
 let matching=lobRows.filter(r=>r.meta.model===model);
 const fields: {key:VariantField;options:string[];value:string;stock:Record<string,ReturnType<typeof optionStock>>}[]=[];
 for(const field of variantFields){
  // Unknown fields stay selectable as "Periksa detail" and never collapse into a known variant.
  const present=matching.some(r=>known(r.meta[field]));if(!present)continue;
  const get=(r:typeof rows[number])=>known(r.meta[field])||"Periksa detail";
  const options=sorted(matching.map(get)),requested=selection.fields?.[field];
  const stock=Object.fromEntries(options.map(option=>[option,optionStock(matching.filter(r=>get(r)===option).map(r=>r.p))]));
  const value=requested&&options.includes(requested)?requested:options.find(option=>stock[option].canChoose)??options[0];
  fields.push({key:field,options,value,stock});matching=matching.filter(r=>get(r)===value)
 }
 const candidates=matching.map(r=>r.p);
 const selected=candidates.length===1?candidates[0]:candidates.find(p=>p.id===selection.skuId);
 return {lobs,lob,models,model,fields,candidates,selected}
}


const normalize=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const includesToken=(text:string,part:string)=>(" "+normalize(text)+" ").includes(" "+normalize(part)+" ");
const uniqueSpecs=(values:(string|undefined)[])=>{
 const seen=new Set<string>();
 return values.map(known).filter(v=>v&&!seen.has(normalize(v))&&Boolean(seen.add(normalize(v))));
};
const sizeInModel=(model:string,size:string)=>includesToken(model,size)||Boolean(size.match(/^[0-9.]+/)&&includesToken(model,size.match(/^[0-9.]+/)![0]));
// One consistent sales-floor selection: model -> configuration -> color.
// Technical attributes stay on the exact original QueueProduct and are only
// grouped for display; prices, stock limits, recommendations and SAP stay intact.
export function uniformPickerMeta(product:QueueProduct):QueueDeviceMeta{
 const m=pickerMeta(product),lob=m.lob;
 const groupedModel=lob==="Mac"||lob==="iPad";
 const modelParts=[m.model];
 if(groupedModel&&known(m.size)&&!sizeInModel(m.model,m.size!))modelParts.push(m.size!);
 if(groupedModel&&known(m.chip)&&!includesToken(m.model,m.chip!))modelParts.push(m.chip!);
 if(known(m.generation)&&!includesToken(modelParts.join(" "),m.generation!))modelParts.push(m.generation!);
 // Mac generations and iPad sizes/chips belong in the model. Watch sizes,
 // RAM/SSD, cellular, glass and AirPods case types are configuration choices.
 const common=lob==="Watch"?[m.size,m.connectivity,m.variant,m.configuration,m.ram,m.capacity,m.chip]:
  lob==="Mac"?[m.ram,m.capacity,m.configuration,m.variant,m.connectivity]:
  lob==="iPad"?[m.capacity,m.connectivity,m.ram,m.variant,m.configuration]:
  lob==="iPhone"?[m.capacity,m.connectivity,m.variant,m.configuration,m.ram,m.size,m.chip]:
  [m.variant,m.configuration,m.capacity,m.connectivity,m.size,m.ram,m.chip];
 const parts=uniqueSpecs(common);
 // Some master fields repeat a complete RAM/storage pair. Retain any extra
 // descriptive text, but drop a compound field exactly matching prior specs.
 const clean=parts.filter((v,i)=>!parts.slice(0,i).some(old=>normalize(old)===normalize(v))&&!(i>1&&normalize(parts.slice(0,i).join(" "))===normalize(v)));
 return {lob,model:modelParts.join(" · "),configuration:clean.join(" · ")||undefined,color:known(m.color)||undefined};
}
export function uniformPickerView(products:QueueProduct[],selection:PickerSelection={}){
 return pickerView(products,selection,uniformPickerMeta);
}
export function uniformVariantLabel(lob:string){
 return ({iPhone:"Kapasitas",Mac:"Konfigurasi (RAM / SSD)",iPad:"Kapasitas / koneksi",Watch:"Ukuran / varian",AirPods:"Varian"} as Record<string,string>)[lob]||"Varian";
}
