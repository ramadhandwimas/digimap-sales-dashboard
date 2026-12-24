import type {QueueOrder} from "./transaction-queue";
export interface QueueBlobStore{
 getWithMetadata(key:string,options:{type:"json";consistency:"strong"}):Promise<{data:unknown;etag:string}|null>;
 setJSON(key:string,value:unknown,options:{onlyIfNew:true}|{onlyIfMatch:string}):Promise<{modified:boolean}>;
}
type DayQueue={version:1;next:number;orders:QueueOrder[]};
const empty=():DayQueue=>({version:1,next:1,orders:[]});
export class TransactionQueueStore{
 constructor(private store:QueueBlobStore){}
 async read(day:string){const old=await this.store.getWithMetadata("day/"+day,{type:"json",consistency:"strong"});const queue=old?.data as DayQueue|null; if(queue&&queue.version!==1)throw Error("Antrean tidak valid.");return {queue:queue??empty(),etag:old?.etag};}
 async update<T>(day:string,change:(queue:DayQueue)=>T):Promise<T>{
  for(let n=0;n<6;n++){const old=await this.read(day),queue=structuredClone(old.queue),result=change(queue);
   if((await this.store.setJSON("day/"+day,queue,old.etag?{onlyIfMatch:old.etag}:{onlyIfNew:true})).modified)return result;
  }
  throw Error("Antrean sedang berubah. Muat ulang sebelum mencoba lagi.");
 }
}
