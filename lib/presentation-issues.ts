export function m238IssueSummary(feedback:string[]){
 const issueThemes=[[/stok|stock|kosong|habis/i,"Stok"],[/acc|aksesoris|accessor|vas|qoala|provider/i,"Accessories & VAS"],[/member|\bcx\b/i,"CX & New Member"],[/manpower|staff|schedule|jadwal/i,"Manpower"]] as const;
 return issueThemes.map(([pattern,label])=>({label,count:feedback.filter(item=>pattern.test(item)).length})).filter(item=>item.count).map(item=>`${item.label}: ${item.count} catatan feedback pada periode ini.`);
}
