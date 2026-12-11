"use client";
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
   return readReceiptText(data.text,data.confidence);
  },close,
 };
}
