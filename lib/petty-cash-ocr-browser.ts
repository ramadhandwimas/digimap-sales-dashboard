"use client";
import {imageFromBlob} from "./petty-cash-pdf";
import {readReceiptText,type ReceiptReading} from "./petty-cash-ocr";
export function openReceiptReader(onProgress:(n:number)=>void,signal:AbortSignal){
 const base=`${location.origin}/ocr-assets/v7`;
 const pending=import("tesseract.js").then(({createWorker,OEM})=>createWorker(["ind","eng"],OEM.LSTM_ONLY,{
  workerPath:`${base}/worker.min.js`,corePath:`${base}/core`,langPath:`${base}/lang`,workerBlobURL:false,
  logger:m=>{if(!signal.aborted&&m.status==="recognizing text")onProgress(Math.round(m.progress*100))},
  errorHandler:()=>undefined,
 }));
 const close=()=>{void pending.then(worker=>worker.terminate()).catch(()=>undefined)};
 const abortPromise=new Promise<never>((_,reject)=>{
  if(signal.aborted)reject(Error("Pembacaan dibatalkan."));
  else signal.addEventListener("abort",()=>reject(Error("Pembacaan dibatalkan.")),{once:true});
 });
 void abortPromise.catch(()=>{});
 async function within<T>(p:Promise<T>,ms:number){
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([p,abortPromise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("Pembacaan terlalu lama. Isi manual atau coba foto yang lebih jelas.")),ms)})])}
  finally{clearTimeout(timer)}
 }
 return {
  async read(image:Blob):Promise<ReceiptReading>{
   const worker=await within(pending,25000);
   const {data}=await within(worker.recognize(image),15000);
   const original=readReceiptText(data.text,data.confidence);
   if(original.summary||original.multiple||(original.amount&&original.date&&original.description))return original;
   const source=await within(imageFromBlob(image),5000),canvas=document.createElement("canvas");
   try{
    const scale=Math.min(3,1900/Math.max(source.naturalWidth,source.naturalHeight));
    canvas.width=Math.max(1,Math.round(source.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(source.naturalHeight*scale));
    const ctx=canvas.getContext("2d");if(!ctx)return original;
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const im=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=im.data,bins=new Uint32Array(256);
    for(let i=0;i<pixels.length;i+=4){const g=Math.round(pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114);pixels[i]=pixels[i+1]=pixels[i+2]=g;bins[g]++;}
    let lo=0,hi=255,l=0,h=0;const clip=pixels.length/4*.02;while(lo<255&&l+bins[lo]<clip)l+=bins[lo++];while(hi>lo&&h+bins[hi]<clip)h+=bins[hi--];
    if(hi-lo>12){for(let i=0;i<pixels.length;i+=4){const g=(pixels[i]-lo)*255/(hi-lo);pixels[i]=pixels[i+1]=pixels[i+2]=g;}}
    ctx.putImageData(im,0,0);
    const alt=await within(worker.recognize(canvas),15000);
    let other=readReceiptText(alt.data.text,alt.data.confidence);
    if(!other.amount&&!other.summary&&!other.multiple&&/\bGRAMEDIA\b/i.test(data.text+" "+alt.data.text)){
     // Long Gramedia slips often lose their totals in a full-image pass. Read the
     // transaction section separately; use it only when the signed amounts agree.
     const crop=document.createElement("canvas");
     try{
      crop.width=1320;crop.height=Math.round(crop.width*(canvas.height*.24)/(canvas.width*.55));
      const cropped=crop.getContext("2d");
      if(cropped){
       cropped.drawImage(canvas,canvas.width*.20,canvas.height*.38,canvas.width*.55,canvas.height*.24,0,0,crop.width,crop.height);
       const extra=await within(worker.recognize(crop),10000);
       const section=readReceiptText(extra.data.text+"\nGRAMEDIA",Math.min(extra.data.confidence,49));
       if(section.amount&&!section.multiple&&!section.summary)other={...other,amount:section.amount};
      }
     }catch{}finally{crop.width=1;crop.height=1;}
    }
    if(other.summary||other.multiple)return other;
    const disagreement=!!original.amount&&!!other.amount&&original.amount!==other.amount;
    const conflict=disagreement||/nominal berbeda/.test(original.note)||/nominal berbeda/.test(other.note);
    const amount=conflict?"":original.amount||other.amount,date=original.date&&other.date&&original.date!==other.date?"":original.date||other.date;
    return {...original,date,amount,pcv:original.pcv||other.pcv,description:original.description||other.description,category:original.category||other.category,
     note:conflict?"Pembacaan nominal berbeda. Cocokkan total dengan nota.":!amount?"Total belum terbaca. Cocokkan dengan nota.":!date?"Tanggal belum pasti. Cocokkan dengan nota.":"Cocokkan isian dengan nota sebelum memasukkan ke tabel."};
   }catch{return original}finally{canvas.width=1;canvas.height=1;source.src=""}
  },close,
 };
}
