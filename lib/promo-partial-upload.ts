type Product={sapArticle:string};
type Issue={sapArticle:string;severity:string;code:string};

export type PartialUpload={baseId:string;valid:number;kept:number;skipped:number;untouched:number};
export const skuKey=(sku:string)=>sku.trim().toUpperCase().replace(/\s+/g,"");

export function planPartialUpload<T extends Product>(
  incoming:T[],issues:Issue[],active:{id:string;products:T[]}|null,invalid:(product:T)=>boolean=()=>false,
){
  // On a partial update absence does not imply deletion, and a single bad
  // source row rules out every incoming variant of that SKU.
  const rejected=new Set(issues.filter(i=>i.severity==="BLOCKING"||i.code==="MISSING_REQUIRED"||i.code==="MISSING_PRICE").map(i=>skuKey(i.sapArticle)));
  for(const item of incoming)if(invalid(item))rejected.add(skuKey(item.sapArticle));
  if(!active?.id||!active.products.length||!rejected.size||rejected.has(""))return null;
  const existing=new Map(active.products.map(p=>[skuKey(p.sapArticle),p]));
  if(existing.size!==active.products.length||existing.has(""))return null;
  const valid=new Map<string,T>();
  for(const item of incoming){
    const sku=skuKey(item.sapArticle);
    if(!sku||rejected.has(sku))continue;
    if(valid.has(sku))return null;
    valid.set(sku,item);
  }
  if(!valid.size)return null;
  const kept=[...rejected].filter(sku=>existing.has(sku)).length;
  const untouched=[...existing.keys()].filter(sku=>!valid.has(sku)&&!rejected.has(sku)).length;
  const products=[...existing.values()].map(p=>valid.get(skuKey(p.sapArticle))??p);
  for(const [sku,p] of valid)if(!existing.has(sku))products.push(p);
  return {products,summary:{baseId:active.id,valid:valid.size,kept,skipped:rejected.size-kept,untouched} satisfies PartialUpload};
}

export const partialMessage=(p:PartialUpload)=>`${p.valid} SKU valid diproses; ${p.kept} SKU bermasalah tetap memakai data lama; ${p.skipped} SKU baru belum ditambahkan.`;

// Only canonical live hosts may commit selling prices. Branch deployments remain read-only.
export function isPromoProduction(hostname:string){
  if(process.env.CONTEXT&&process.env.CONTEXT!=="production")return false;
  if(hostname==="m238.netlify.app")return true;
  if(process.env.VERCEL_ENV==="production"&&hostname==="m238-dashboard.vercel.app")return true;
  return ["m238-digimap-pim2-dashboard.ramadhandwimas13.workers.dev","m238.ramadhandwimas13.workers.dev"].includes(hostname);
}
export const hasPartialUploadWarning=(warnings:string[]|undefined)=>Boolean(warnings?.some(w=>/^\d+ SKU valid diproses;/.test(w)));
