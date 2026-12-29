export type OverviewCategoryKind="device"|"accessories"|"vas";
export type OverviewProduct={id:string;name:string;article:string;brand:string;vendor:string;qty:number;value:number};
export type OverviewCategoryGroup={label:string;qty:number;value:number;products?:OverviewProduct[]};
export type OverviewCategoryDetail={qty:number;invoices:number;items:OverviewCategoryGroup[]};

const clean=(value:unknown)=>String(value??"").trim();

// The caller supplies the already filtered, voucher-free period rows and the
// established category classification. Negative quantities/amounts preserve returns.
export function buildOverviewCategoryGroups(rows:unknown[][],labelFor:(row:unknown[])=>string,numberValue:(value:unknown)=>number,seeded:readonly string[]=[]):OverviewCategoryGroup[]{
 const groups=new Map<string,{label:string;qty:number;value:number;products:Map<string,OverviewProduct>}>();
 function groupFor(label:string){
  let group=groups.get(label);
  if(!group){group={label,qty:0,value:0,products:new Map()};groups.set(label,group)}
  return group;
 }
 for(const label of seeded)groupFor(label);
 for(const row of rows){
  const group=groupFor(labelFor(row));
  const article=clean(row[4]),name=clean(row[5])||clean(row[6])||article||"Produk tidak diketahui",brand=clean(row[10]),vendor=clean(row[13]);
  const id=article?"sku:"+article.toUpperCase():"name:"+JSON.stringify([name,brand,vendor]);
  const qty=numberValue(row[7]),value=numberValue(row[8]);
  let product=group.products.get(id);
  if(!product){product={id,name,article,brand,vendor,qty:0,value:0};group.products.set(id,product)}
  group.qty+=qty;group.value+=value;product.qty+=qty;product.value+=value;
 }
 return [...groups.values()].map(({products,...group})=>({...group,products:[...products.values()].sort((a,b)=>b.value-a.value||b.qty-a.qty||a.name.localeCompare(b.name))})).sort((a,b)=>b.value-a.value);
}
