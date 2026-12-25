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
const rank=(x:string)=>{const m=x.match(/^(\d+(?:\.\d+)?)\s*(GB|TB)$/i);return m?Number(m[1])*(m[2].toUpperCase()==="TB"?1024:1):null};
const sorted=(values:string[])=>[...new Set(values.filter(Boolean))].sort((a,b)=>{const x=rank(a),y=rank(b);return x!==null&&y!==null?x-y:a.localeCompare(b,"id",{numeric:true})});
function optionStock(products:QueueProduct[]){
 const known=products.filter(p=>p.availableStock!=null);
 return {available:known.reduce((n,p)=>n+(p.availableStock??0),0),unknown:known.length!==products.length,pending:products.some(p=>(p.soh??0)>0&&(p.stockPendingCheck??0)>0),canChoose:products.some(p=>stockLimit(p)>0)};
}
export function pickerView(products:QueueProduct[],selection:{lob?:string;model?:string;fields?:Partial<Record<VariantField,string>>;skuId?:string}={}){
 const rows=products.filter(p=>p.category==="Device"||p.category==="Accessories"&&Boolean(p.deviceMeta)).map(p=>({p,meta:pickerMeta(p)}));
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
