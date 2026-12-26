// Run from a secret-injected operator session only. Neither mode prints
// customer, staff, token, file bytes, or document contents. No delete/update
// of existing objects. The destination is assumed to be isolated and private.
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {getStore} from "@netlify/blobs";
import {SharedBlobStore} from "../lib/m238-shared-blob-store.ts";
import {VercelNativeBlobStore} from "../lib/m238-vercel-blob-store.ts";
const MAX=4*1024*1024;
const digest=(v)=>createHash("sha256").update(typeof v==="string"?v:new Uint8Array(v)).digest("hex");
const requireReady=(obj)=>{if(!obj||!obj.etag)throw Error("Source object or version unavailable; stop migration.");return obj};
function verifiedRef(ref){if(!ref||!Number.isSafeInteger(ref.size)||ref.size<0||ref.size>MAX||!/^sha256\/[a-f0-9]{64}$/.test(ref.key)||ref.key!=="sha256/"+ref.sha256)throw Error("Invalid source file reference.");return ref}
function snapshotJSON(obj){let data=JSON.stringify(obj);if(Buffer.byteLength(data)>MAX)throw Error("Source object exceeds portable gateway limit.");return{digest:digest(data),bytes:Buffer.byteLength(data),data:obj}}
function validateQueue(data){if(!data||data.version!==1||!Number.isSafeInteger(data.next)||data.next<1||!Array.isArray(data.orders)||data.orders.length>500)throw Error("Invalid queue source.");return data}
async function listDays(source){const out=[];for await(const page of source.list({prefix:"day/",paginate:true})){for(const blob of page.blobs){if(!/^day\/20\d{2}-\d{2}-\d{2}$/.test(blob.key)||!blob.etag)throw Error("Invalid queue key or source version.");out.push(blob.key)}}if(new Set(out).size!==out.length)throw Error("Duplicate source queue keys.");return out.sort()}
export async function migratePortable({tickets,queue,ticketTarget,queueTarget,apply=false,sourceFrozen=false}){
 if(apply&&(!sourceFrozen||!ticketTarget||!queueTarget))throw Error("Apply requires explicitly frozen source and isolated target.");
 const manifest=requireReady(await tickets.getWithMetadata("catalog-v1",{type:"json",consistency:"strong"}));
 const m=manifest.data;if(!m||m.schema!==1||!m.entries||!m.ready)throw Error("Invalid catalog source.");
 const summary=snapshotJSON(m),versions=[{store:tickets,key:"catalog-v1",etag:manifest.etag,type:"json"}],refs=new Map();
 function addRef(ref){const checked=verifiedRef(ref),old=refs.get(checked.key);if(old&&old.size!==checked.size)throw Error("Conflicting source file references.");refs.set(checked.key,checked)}
 for(const row of Object.values(m.entries)){for(const ref of [row.docx,row.pdf])if(ref)addRef(ref)}
 for(const row of Object.values(m.ready))addRef(row.pdf);
 let bytes=summary.bytes,documents=0,queueOrders=0,days=await listDays(queue);
 const writeVerified=async(destination,key,data,type,wantHash)=>{
  if(!apply)return;
  const prior=await destination.getWithMetadata(key,{type,consistency:"strong"});
  const hash=(x)=>digest(type==="json"?JSON.stringify(x):x);
  if(prior){if(hash(prior.data)!==wantHash)throw Error("Destination already contains different content; no overwrite.");return}
  const result=type==="json"?await destination.setJSON(key,data,{onlyIfNew:true}):await destination.set(key,data,{onlyIfNew:true});
  const after=await destination.getWithMetadata(key,{type,consistency:"strong"});
  if(!after||hash(after.data)!==wantHash)throw Error("Destination readback mismatch.");
  if(!result.modified&&hash(after.data)!==wantHash)throw Error("Unconfirmed destination write.");
 };
 // Immutable Price Ticket files first, before the catalog root. Shared file
 // keys retain original hashes and archives.
 for(const ref of refs.values()){const obj=requireReady(await tickets.getWithMetadata(ref.key,{type:"arrayBuffer",consistency:"strong"}));if(obj.data.byteLength!==ref.size||digest(obj.data)!==ref.sha256)throw Error("Source Price Ticket checksum mismatch.");documents++;bytes+=obj.data.byteLength;await writeVerified(ticketTarget,ref.key,obj.data,"arrayBuffer",ref.sha256)}
 // Every day remains separate. Preserve order IDs, revision, status and MAP
 // member masking exactly; no sales or checkout mutation is performed.
 for(const key of days){const obj=requireReady(await queue.getWithMetadata(key,{type:"json",consistency:"strong"})),state=validateQueue(obj.data),snap=snapshotJSON(state);versions.push({store:queue,key,etag:obj.etag,type:"json"});queueOrders+=state.orders.length;bytes+=snap.bytes;await writeVerified(queueTarget,key,state,"json",snap.digest)}
 // Confirm no queue roots appeared/disappeared and no source version changed.
 if(JSON.stringify(await listDays(queue))!==JSON.stringify(days))throw Error("Source queue changed during transfer.");
 for(const item of versions){const current=requireReady(await item.store.getWithMetadata(item.key,{type:item.type,consistency:"strong"}));if(current.etag!==item.etag)throw Error("Source changed during transfer; do not activate target.")}
 await writeVerified(ticketTarget,"catalog-v1",m,"json",summary.digest);
 if(JSON.stringify(await listDays(queue))!==JSON.stringify(days))throw Error("Source queue changed before final verification.");
 for(const item of versions){const current=requireReady(await item.store.getWithMetadata(item.key,{type:item.type,consistency:"strong"}));if(current.etag!==item.etag)throw Error("Source changed before final verification; do not activate.");}
 return{mode:apply?"verified-copy":"read-only-audit",catalogEntries:Object.keys(m.entries).length,readyPDF:Object.keys(m.ready).length,verifiedFiles:documents,queueDays:days.length,queueOrders,bytes,sourceUnchanged:true};
}
async function main(){
 const args=new Set(process.argv.slice(2)),apply=args.has("--apply"),sourceFrozen=args.has("--source-frozen");
 if((!apply&&!args.has("--audit"))||(apply&&!sourceFrozen))throw Error("Use --audit, or --apply --source-frozen after an approved maintenance window.");
 const siteID=process.env.NETLIFY_SITE_ID,token=process.env.NETLIFY_AUTH_TOKEN;
 if(!siteID||!token)throw Error("Netlify source credentials required.");
 const options={siteID,token,region:"ap-southeast-1",consistency:"strong"};
 const tickets=getStore({...options,name:"m238-price-ticket-v1"}),queue=getStore({...options,name:"m238-transaction-queue-v1"});
 let ticketTarget,queueTarget;if(apply&&args.has("--target-vercel")){
  const storeId=process.env.BLOB_STORE_ID;
  if(!storeId||!process.env.VERCEL_OIDC_TOKEN||process.env.M238_VERCEL_BLOB_RELEASE_READY==="1")throw Error("Native Vercel target requires isolated private store, local OIDC, and release flag off.");
  ticketTarget=new VercelNativeBlobStore("price-ticket",storeId);queueTarget=new VercelNativeBlobStore("queue",storeId);
 }else if(apply){
  const url=process.env.M238_SHARED_STORAGE_URL,key=process.env.M238_SHARED_STORAGE_TOKEN;
  if(!url||!key)throw Error("Private gateway target credentials required.");
  ticketTarget=new SharedBlobStore(url,key,"price-ticket");queueTarget=new SharedBlobStore(url,key,"queue");
 }
 console.log(await migratePortable({tickets,queue,ticketTarget,queueTarget,apply,sourceFrozen}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error("Migration stopped:",e instanceof Error?e.message:"unknown error");process.exitCode=1});
