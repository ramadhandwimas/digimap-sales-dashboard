// Google batchGet majorDimension=COLUMNS; transpose only the small metadata table.
export function snapshotMetaRows(columns:unknown[][]){
 const rows:unknown[][]=[];
 for(let i=0;i<(columns[0]?.length??0);i++)rows.push(columns.map(col=>col[i]));
 return rows;
}
export function committedRanges(ids:unknown[],id:string,expected:number,sheet:string,last:string){
 const ranges:string[]=[];let start=-1,count=0;
 for(let i=0;i<=ids.length;i++){
  if(i<ids.length&&ids[i]===id){count++;if(start<0)start=i}
  else if(start>=0){ranges.push(`'${sheet}'!A${start+2}:${last}${i+1}`);start=-1}
 }
 if(!ranges.length||ranges.length>32||count!==expected)throw new Error("Isi pricelist aktif belum lengkap. Coba lagi.");
 return ranges;
}
export function activeJsonStream(meta:unknown,body:ReadableStream<Uint8Array>){
 const enc=new TextEncoder(),reader=body.getReader();let first=true;
 return new ReadableStream<Uint8Array>({
  async pull(controller){
   if(first){first=false;controller.enqueue(enc.encode(`{"active":${JSON.stringify(meta)},"sheet":`));return}
   const next=await reader.read();
   if(next.done){controller.enqueue(enc.encode("}"));controller.close();reader.releaseLock()}
   else controller.enqueue(next.value);
  },
  cancel(reason){return reader.cancel(reason)}
 });
}
