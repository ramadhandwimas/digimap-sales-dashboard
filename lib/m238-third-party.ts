const fixedNames: Record<string,string> = {
  HASTAG:"Hastag", DINO:"Dino", IGA:"IGA", IBACKS:"IBacks", HANDAL:"Handal", OMEGA:"Omega", TORRAS:"Torras",
};
export function cleanThirdPartyLabel(value:unknown) {
  const label=String(value??"").normalize("NFKC").replace(/\s+/g," ").trim();
  return /^(?:[-–—]+|#?N\/?A|N\.A\.|NULL|UNDEFINED|#REF!|#VALUE!|0)$/i.test(label) ? "" : label;
}
export function thirdPartyVendorName(value:unknown) {
  const key=cleanThirdPartyLabel(value).toUpperCase().slice(0,120);
  return (Object.hasOwn(fixedNames,key)?fixedNames[key]:key);
}
export function thirdPartyTargets(values:Record<string,{target?:unknown}>|null|undefined){
  return Object.fromEntries(Object.entries(values??{}).flatMap(([key,info])=>{
    const vendor=thirdPartyVendorName(key);
    return vendor?[[vendor,Math.max(0,Number(info?.target)||0)]]:[];
  }));
}
export function isCopasActivity(event:Event){
  return /cut off|data copas|hapus invoice/i.test(String((event as CustomEvent<{label?:string}>).detail?.label??""));
}
