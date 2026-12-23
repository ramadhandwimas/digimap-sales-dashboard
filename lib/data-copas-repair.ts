export type CopasRepairScope="all"|"device"|"accessory-vas";

export type CopasRepairColumn = "G" | "J" | "K" | "L" | "M" | "N";

export type CopasRepairChange = {
  column: CopasRepairColumn;
  field: string;
  from: string;
  to: string;
};

export type CopasRepairCandidate = {
  row: number;
  article: string;
  description: string;
  date: string;
  changes: CopasRepairChange[];
  suggested?: boolean;
  suggestionReason?: string;
  referenceArticle?: string;
};

export type CopasMasterSuggestion = {
  article:string;
  description:string;
  brand:string;
  category:string;
  type:string;
  scheme:string;
  core:string;
  reason:string;
  strength:"strong"|"possible";
};

export type CopasRepairIssue = {
  row: number;
  article: string;
  description: string;
  reason: "missing-master" | "conflicting-master" | "incomplete-master";
  detail: string;
  masterSuggestions?:CopasMasterSuggestion[];
};

export type CopasRepairPlan = {
  checkedRows: number;
  rowsWithNA: number;
  totalRowsWithNA: number;
  totalNACells: number;
  outOfScopeNARows: number;
  naRepairRows: number;
  vendorRows: number;
  typeRows: number;
  rowsWithBlankType: number;
  changedCells: number;
  naRows: number;
  correctedRows: number;
  recommendationRows: number;
  masterSuggestionRows:number;
  staleRows: number;
  unresolvedNARows: number;
  candidates: CopasRepairCandidate[];
  issues: CopasRepairIssue[];
  unresolvedSamples: Array<{row:number;article:string;description:string}>;
  outOfScopeSamples: Array<{row:number;article:string;description:string;group:string}>;
};

export type CopasRepairWrite = {range:string;values:unknown[][]};

const value = (input: unknown) => String(input ?? "")
  .replace(/\u00A0/g, " ")
  .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
  .replace(/[\t\r\n\f\v]+/g, " ")
  .replace(/ +/g, " ")
  .trim();

const key = (input: unknown) => value(input).toUpperCase();
const isNA = (input: unknown) => {
  const normalized=key(input).replace(/[^A-Z]/g,"");
  return normalized==="NA"||normalized==="NOTAVAILABLE";
};
const same = (left: unknown, right: unknown) => key(left) === key(right);
// XL Apple is the XL/XXL VAS family; Vendor still comes from Master PT Name.
const isXlSupplier = (input:unknown) => ["XL","XXL","XLAPPLE","XXLAPPLE"].includes(key(input).replace(/[^A-Z0-9]/g,""));
const supplierKey = (input:unknown) => isXlSupplier(input)?"XXL":key(input);

type DesiredField = {column:CopasRepairColumn;field:string;value:string};
type HistoryReference={article:string;category:string;brand:string;core:string;scheme:string;vendor:string};
const columnIndex=(column:CopasRepairColumn)=>({G:6,J:9,K:10,L:11,M:12,N:13})[column];

function articleFamily(input:unknown){
  const article=key(input).replace(/\s+/g,"");
  const prefix=article.split(/[-_/]/)[0].replace(/[^A-Z0-9]/g,"");
  return prefix.length>=4?prefix:"";
}

function classificationSignature(row:unknown[]){
  return [row[0],row[3],row[4],row[5],row[6]].map(key).join("|");
}

// Suggestions are advisory only. A different SAP can be a different colour,
// capacity or model. Never use fuzzy matches as a write plan or a cutoff rule.
const compactArticle=(input:unknown)=>key(input).replace(/[^A-Z0-9]/g,"").slice(0,64);
function descriptionTokens(input:unknown){
  return [...new Set(key(input).replace(/[^A-Z0-9]+/g," ").split(" ").filter(t=>t.length>=2&&!["AND","FOR","WITH","THE","DAN","UNTUK","OF","IN","BY","NEW"].includes(t)))].slice(0,32);
}
function commonPrefix(a:string,b:string){let n=0;while(n<Math.min(a.length,b.length)&&a[n]===b[n])n++;return n}
function editDistance(a:string,b:string){
  if(Math.abs(a.length-b.length)>2)return 3;
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const next=[i];let min=i;for(let j=1;j<=b.length;j++){const n=Math.min(row[j]+1,next[j-1]+1,row[j-1]+Number(a[i-1]!==b[j-1]));next.push(n);min=Math.min(min,n)}if(min>2)return 3;row=next}
  return row[b.length];
}
type IndexedMaster={row:unknown[];compact:string;tokens:Set<string>};
function masterSuggestionFinder(masterRows:unknown[][]){
  const entries:IndexedMaster[]=[], index=new Map<string,number[]>(), seen=new Set<string>();
  const add=(k:string,i:number)=>{const refs=index.get(k)??[];refs.push(i);index.set(k,refs)};
  for(const row of masterRows.slice(1)){
    const compact=compactArticle(row[1]),brand=value(row[0]),scheme=key(row[5]);
    if(!compact||isNA(row[1])||!brand||isNA(brand)||!["DEVICES","ACCESSORIES","VAS"].includes(scheme)||!value(row[3])||isNA(row[3])||!value(row[6])||isNA(row[6]))continue;
    if(scheme==="DEVICES"&&(!value(row[4])||isNA(row[4])))continue;
    const unique=key(row[1])+"|"+classificationSignature(row);if(seen.has(unique))continue;seen.add(unique);
    const tokens=new Set(descriptionTokens(row[2])),i=entries.length;
    entries.push({row,compact,tokens});
    add("code:"+compact,i);
    if(compact.length>=6){add("p:"+compact.slice(0,4),i);add("p:"+compact.slice(0,6),i);add("s:"+compact.slice(-5),i)}
    for(const t of tokens)add("t:"+t,i);
  }
  const memo=new Map<string,CopasMasterSuggestion[]>();
  return (article:unknown,description:unknown,knownBrand:unknown,knownGroup:unknown):CopasMasterSuggestion[]=>{
    const compact=compactArticle(article),tokens=descriptionTokens(description),brand=key(knownBrand),group=key(knownGroup);
    if(!compact)return [];
    const signature=[compact,key(description),brand,group].join("|");const previous=memo.get(signature);if(previous)return previous;
    const pool=new Set<number>();
    const include=(k:string,max=160)=>{for(const i of (index.get(k)??[]).slice(0,max))pool.add(i)};
    include("code:"+compact);
    if(compact.length>=6){include("p:"+compact.slice(0,6));include("s:"+compact.slice(-5));include("p:"+compact.slice(0,4))}
    // Rare product words first. Common words like "Apple" cannot swamp the candidates.
    const rare=tokens.map(t=>["t:"+t,index.get("t:"+t)?.length??0] as const).filter(([,n])=>n>0).sort((a,b)=>a[1]-b[1]).slice(0,6);
    for(const [k,n] of rare)if(n<=240)include(k,100);
    const ranked:Array<{score:number;item:CopasMasterSuggestion}>=[];
    const known=(v:string)=>Boolean(v&&!isNA(v));
    for(const i of pool){
      const {row,compact:c,tokens:ref}=entries[i];
      if(known(group)&&["DEVICES","ACCESSORIES","VAS"].includes(group)&&key(row[5])!==group)continue;
      if(known(brand)&&supplierKey(brand)!==supplierKey(row[0]))continue;
      const shared=tokens.filter(t=>ref.has(t)).length,overlap=shared/Math.max(tokens.length,ref.size,1);
      const prefix=commonPrefix(compact,c),nearCode=compact.length>=7&&c.length>=7&&(prefix>=3||compact.slice(-5)===c.slice(-5))&&editDistance(compact,c)<=2;
      let score=0,reason="",strength:CopasMasterSuggestion["strength"]="possible";
      if(compact===c){score=100;reason="Kode sama setelah spasi/tanda pemisah dinormalisasi.";strength="strong"}
      else if(nearCode){score=78+Math.round(overlap*12);reason=shared>=2?"Kode SAP dekat dan sebagian deskripsi cocok.":"Kode SAP dekat; periksa varian dan deskripsi.";strength=shared>=2&&overlap>=0.6?"strong":"possible"}
      else if(shared>=3&&overlap>=0.55){score=65+Math.round(overlap*20);reason="Deskripsi produk memiliki beberapa kata/model yang sama.";strength=overlap>=0.8?"strong":"possible"}
      else if(prefix>=6&&prefix/Math.max(compact.length,c.length)>=0.6&&shared>=1){score=55+Math.round(overlap*12);reason="Awalan kode SAP dan deskripsi memiliki kesamaan."}
      if(!score)continue;
      ranked.push({score,item:{article:value(row[1]),description:value(row[2]),brand:value(row[0]),category:value(row[3]),type:value(row[4]),scheme:value(row[5]),core:value(row[6]),reason,strength}})
    }
    const result=ranked.sort((a,b)=>b.score-a.score||a.item.article.localeCompare(b.item.article)||a.item.description.localeCompare(b.item.description)).slice(0,3).map(r=>r.item);
    memo.set(signature,result);return result;
  };
}

export function planDataCopasRepair(masterRows: unknown[][], copasRows: unknown[][], scope:CopasRepairScope="all",includeMasterSuggestions=false): CopasRepairPlan {
  const articleRows = new Map<string, unknown[][]>();
  const supplierRows = new Map<string, Set<string>>();
  const historicalFamilies = new Map<string,HistoryReference[]>();

  for (const row of masterRows.slice(1)) {
    const article = key(row[1]);
    if (article) {
      const rows=articleRows.get(article)??[];
      rows.push(row);
      articleRows.set(article,rows);
    }
    const supplierBrand = key(row[11]);
    const supplierName = value(row[9]);
    if (supplierBrand && supplierName && !isNA(supplierBrand) && !isNA(supplierName)) {
      const suppliers=supplierRows.get(supplierBrand)??new Set<string>();
      suppliers.add(supplierName);
      supplierRows.set(supplierBrand,suppliers);
      if(isXlSupplier(supplierBrand)){
        const aliases=supplierRows.get(supplierKey(supplierBrand))??new Set<string>();
        aliases.add(supplierName);supplierRows.set(supplierKey(supplierBrand),aliases);
      }
    }
    // Some references use XXL in Brand Code with a different display name.
    if (isXlSupplier(row[10]) && supplierName && !isNA(supplierName)) {
      const suppliers=supplierRows.get("XXL")??new Set<string>();
      suppliers.add(supplierName);
      supplierRows.set("XXL",suppliers);
    }
  }

  for(const row of copasRows){
    const family=articleFamily(row?.[4]),article=value(row?.[4]),category=value(row?.[9]),brand=value(row?.[10]),core=value(row?.[11]),scheme=key(row?.[12]),vendor=value(row?.[13]);
    if(!family||!article||![category,brand,core,scheme].every(field=>field&&!isNA(field)))continue;
    if(scheme!=="ACCESSORIES"&&scheme!=="VAS")continue;
    if(scheme==="ACCESSORIES"&&key(brand)==="APPLE")continue;
    const refs=historicalFamilies.get(family)??[];refs.push({article,category,brand,core,scheme,vendor:isNA(vendor)?"":vendor});historicalFamilies.set(family,refs);
  }

  const historySuggestion=(article:unknown):HistoryReference|null=>{
    const family=articleFamily(article),refs=family?(historicalFamilies.get(family)??[]):[];
    if(!refs.length)return null;
    const signatures=new Set(refs.map(ref=>[ref.category,ref.brand,ref.core,ref.scheme].map(key).join("|")));
    if(signatures.size!==1)return null;
    const vendors=[...new Set(refs.map(ref=>value(ref.vendor)).filter(vendor=>vendor&&!isNA(vendor)))];
    if(vendors.length>1)return null;
    const reference=refs[0],masterVendors=[...(supplierRows.get(supplierKey(reference.brand))??[])];
    if(masterVendors.length>1)return null;
    return{...reference,vendor:masterVendors[0]??vendors[0]??""};
  };

  const candidates: CopasRepairCandidate[] = [];
  const issues: CopasRepairIssue[] = [];
  const findMasterSuggestions=includeMasterSuggestions?masterSuggestionFinder(masterRows):null;
  let masterSuggestionRows=0;
  function addIssue(issue:CopasRepairIssue,current:unknown[]){
    // Conflicting or absent exact Master rows remain unresolved. A reference
    // may guide the human, but it is never inserted into candidates.
    const suggestions=findMasterSuggestions?.(issue.article,issue.description,current[10],current[12])??[];
    if(suggestions.length){issue.masterSuggestions=suggestions;masterSuggestionRows++}
    issues.push(issue);
  }
  let checkedRows = 0;
  let rowsWithNA = 0;
  let totalRowsWithNA = 0;
  let totalNACells = 0;
  let outOfScopeNARows = 0;
  let naRepairRows = 0;
  let vendorRows = 0;
  let typeRows = 0;
  let rowsWithBlankType = 0;
  let changedCells = 0;
  let recommendationRows = 0;
  let staleRows = 0;
  const outOfScopeSamples:Array<{row:number;article:string;description:string;group:string}>=[];

  for (let index = 0; index < copasRows.length; index += 1) {
    const current = Array.from({length:17}, (_, column) => copasRows[index]?.[column] ?? "");
    const article = key(current[4]);
    if (!article) continue;
    const allNAColumns=[6,9,10,11,12,13].filter(column=>isNA(current[column]));
    if(allNAColumns.length){totalRowsWithNA+=1;totalNACells+=allNAColumns.length}
    const matches = articleRows.get(article)??[];
    const suggestion=!matches.length?historySuggestion(current[4]):null;
    const knownGroups=matches.map(row=>key(row[5])).filter(group=>["DEVICES","ACCESSORIES","VAS"].includes(group));
    if(suggestion)knownGroups.push(suggestion.scheme);
    const groups=knownGroups.length?knownGroups:[key(current[12])];
    if(scope==="device"&&!groups.includes("DEVICES")){if(allNAColumns.length){outOfScopeNARows+=1;if(outOfScopeSamples.length<100)outOfScopeSamples.push({row:index+2,article:value(current[4]),description:value(current[5]),group:groups.filter(Boolean).join(" / ")||"BELUM TERKLASIFIKASI"})}continue}
    if(scope==="accessory-vas"&&!groups.some(group=>group==="ACCESSORIES"||group==="VAS")){if(allNAColumns.length){outOfScopeNARows+=1;if(outOfScopeSamples.length<100)outOfScopeSamples.push({row:index+2,article:value(current[4]),description:value(current[5]),group:groups.filter(Boolean).join(" / ")||"BELUM TERKLASIFIKASI"})}continue}
    checkedRows += 1;
    const naColumns = [6,9,10,11,12,13].filter(column => isNA(current[column]));
    // A missing Vendor is optional until Master provides a usable reference.
    let hasNA = naColumns.some(column=>column!==13);
    const missingDeviceType=key(current[12])==="DEVICES"&&(!value(current[6])||isNA(current[6]));
    if (hasNA) rowsWithNA += 1;

    const issueBase={row:index+2,article:value(current[4]),description:value(current[5])};
    if (!matches.length) {
      if(!suggestion){if (hasNA||missingDeviceType) addIssue({...issueBase,reason:"missing-master",detail:"SAP Article belum ada di Master dan belum ada pola artikel lama yang konsisten."},current);continue}
      const desired = new Map<number, DesiredField>([
        [6,{column:"G",field:"Type",value:""}],
        [9,{column:"J",field:"Product Category",value:suggestion.category}],
        [10,{column:"K",field:"Brand Name",value:suggestion.brand}],
        [11,{column:"L",field:"Core Product",value:suggestion.core}],
        [12,{column:"M",field:"Product Scheme",value:suggestion.scheme}],
        [13,{column:"N",field:"Vendor",value:suggestion.vendor}],
      ]);
      const repairColumns=naColumns.filter(column=>column!==13||Boolean(suggestion.vendor));
      if(suggestion.vendor&&!value(current[13])&&!repairColumns.includes(13))repairColumns.push(13);
      const missing=repairColumns.map(column=>desired.get(column)).filter((field):field is DesiredField=>Boolean(field&&field.column!=="G"&&(!field.value||isNA(field.value))));
      if(missing.length){addIssue({...issueBase,reason:"incomplete-master",detail:`Pola artikel lama belum memiliki ${missing.map(field=>field.field).join(", ")}.`},current);continue}
      const changes=repairColumns.map(column=>desired.get(column)).filter((field):field is DesiredField=>Boolean(field&&!same(current[columnIndex(field.column)],field.value))).map(field=>({column:field.column,field:field.field,from:value(current[columnIndex(field.column)]),to:field.value}));
      if(changes.length){changedCells+=changes.length;if(hasNA)naRepairRows+=1;if(changes.some(change=>change.column==="N"&&change.to))vendorRows+=1;recommendationRows+=1;candidates.push({...issueBase,date:value(current[0]),changes,suggested:true,suggestionReason:`Rekomendasi dari keluarga artikel ${articleFamily(current[4])} yang sudah pernah diklasifikasikan.`,referenceArticle:suggestion.article})}
      continue;
    }
    if (new Set(matches.map(classificationSignature)).size > 1) {
      if (hasNA||missingDeviceType) addIssue({...issueBase,reason:"conflicting-master",detail:"SAP Article mempunyai lebih dari satu klasifikasi berbeda di Master."},current);
      continue;
    }

    const master = matches[0];
    const brand = value(master[0]);
    const scheme=key(master[5]);
    const firstParty=key(brand)==="APPLE"||/APPLE\s*CARE|AC\s*PLUS|HELP\s*DESK/i.test(brand);
    const usesType=scheme==="DEVICES"||(firstParty&&(Boolean(value(master[4]))||key(master[3])==="AIRPODS"));
    const usesVendor=scheme==="VAS"||(scheme==="ACCESSORIES"&&!firstParty);
    const blankType=usesType&&!value(current[6]);
    if(blankType)rowsWithBlankType+=1;
    const vendorKey=scheme==="VAS"&&(isXlSupplier(brand)||/^X{1,2}LAPPLE/.test(article))?"XXL":key(brand);
    const suppliers=usesVendor?[...(supplierRows.get(vendorKey)??[])]:[];
    if (suppliers.length > 1) {
      addIssue({...issueBase,reason:"conflicting-master",detail:`Brand ${brand} mempunyai lebih dari satu supplier di Master.`},current);
      continue;
    }
    if(naColumns.includes(13)&&(!usesVendor||suppliers.length===1)&&!hasNA){hasNA=true;rowsWithNA+=1}
    const desired = new Map<number, DesiredField>([
      [6, {column:"G", field:"Type", value:usesType?value(master[4]):""}],
      [9, {column:"J", field:"Product Category", value:value(master[3])}],
      [10,{column:"K", field:"Brand Name", value:brand}],
      [11,{column:"L", field:"Core Product", value:value(master[6])}],
      [12,{column:"M", field:"Product Scheme", value:value(master[5])}],
      [13,{column:"N", field:"Vendor", value:usesVendor?(suppliers[0]??""):""}],
    ]);

    // Blank Type is a missing device model, not a valid empty classification.
    // Inapplicable placeholders (3PP Type / first-party Vendor) may be cleared,
    // without making either of them a prerequisite for the other fields.
    const repairColumns=naColumns.filter(column=>column!==13||!usesVendor||suppliers.length===1);
    // Data Copas is a transaction snapshot, but its product classification
    // must follow the current Master. Filled yet stale classifications are
    // therefore proposed too; sales, Qty, Amount, invoice and date stay intact.
    for(const column of [9,10,11,12]){
      const target=desired.get(column);
      if(column===10&&isXlSupplier(current[column])&&(isXlSupplier(target?.value)||(scheme==="VAS"&&/^X{1,2}LAPPLE/.test(article))))continue;
      if(target?.value&&!isNA(target.value)&&!same(current[column],target.value)&&!repairColumns.includes(column))repairColumns.push(column);
    }
    const typeTarget=desired.get(6);
    if(usesType&&typeTarget?.value&&!isNA(typeTarget.value)&&!same(current[6],typeTarget.value)&&!repairColumns.includes(6))repairColumns.push(6);
    if(blankType&&!repairColumns.includes(6))repairColumns.push(6);
    if(usesVendor&&suppliers.length===1&&!value(current[13])&&!repairColumns.includes(13))repairColumns.push(13);
    const missing = repairColumns
      .map(column=>desired.get(column))
      .filter((field):field is DesiredField=>Boolean(field&&(!field.value||isNA(field.value))&&!(field.column==="G"&&!usesType)&&!(field.column==="N"&&!usesVendor)));
    if (missing.length) {
      addIssue({...issueBase,reason:"incomplete-master",detail:`Master belum memiliki ${missing.map(field=>field.field).join(", ")}.`},current);
      continue;
    }

    const changes: CopasRepairChange[] = [];
    for (const column of repairColumns) {
      const target=desired.get(column);
      if (!target||same(current[column],target.value)) continue;
      changes.push({column:target.column,field:target.field,from:value(current[column]),to:target.value});
    }
    const vendor=desired.get(13);
    if (vendor?.value&&!same(current[13],vendor.value)&&!changes.some(change=>change.column==="N")) {
      changes.push({column:"N",field:"Vendor",from:value(current[13]),to:vendor.value});
    }
    if (!changes.length) continue;
    changedCells += changes.length;
    if (hasNA) naRepairRows += 1;
    if (changes.some(change=>change.column==="N"&&change.to)) vendorRows += 1;
    if (changes.some(change=>change.column==="G"&&change.to)) typeRows += 1;
    if(changes.some(change=>change.from&&!isNA(change.from)))staleRows+=1;
    candidates.push({...issueBase,date:value(current[0]),changes});
  }

  const unresolvedSamples=issues.slice(0,8).map(({row,article,description})=>({row,article,description}));
  return {
    checkedRows,
    rowsWithNA,
    totalRowsWithNA,
    totalNACells,
    outOfScopeNARows,
    naRepairRows,
    vendorRows,
    typeRows,
    rowsWithBlankType,
    changedCells,
    naRows:candidates.length,
    correctedRows:0,
    recommendationRows,
    masterSuggestionRows,
    staleRows,
    unresolvedNARows:issues.length,
    candidates,
    issues,
    unresolvedSamples,
    outOfScopeSamples,
  };
}

export function buildDataCopasRepairWrites(candidates:CopasRepairCandidate[],sheetName="Data Copas",maxRows=500):CopasRepairWrite[]{
  const escaped=sheetName.replace(/'/g,"''");
  const cells=candidates.flatMap(candidate=>candidate.changes.map(change=>({row:candidate.row,column:change.column,value:change.to})));
  const writes:CopasRepairWrite[]=[];
  for(const column of ["G","J","K","L","M","N"] as CopasRepairColumn[]){
    const selected=cells.filter(cell=>cell.column===column).sort((left,right)=>left.row-right.row);
    let start=0,end=0,values:unknown[][]=[];
    const flush=()=>{
      if(!values.length)return;
      writes.push({range:`'${escaped}'!${column}${start}:${column}${end}`,values});
      start=0;end=0;values=[];
    };
    for(const cell of selected){
      const contiguous=values.length>0&&cell.row===end+1&&values.length<maxRows;
      if(!contiguous)flush();
      if(!values.length)start=cell.row;
      end=cell.row;
      values.push([cell.value]);
    }
    flush();
  }
  return writes;
}
