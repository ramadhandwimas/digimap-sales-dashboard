// Private, server-to-server storage gateway. No general SQL endpoint, listing,
// deletion endpoint, or user information in logs. Requires a new isolated DB.
interface Stmt {
 bind(...values:(string|number|ArrayBuffer|null)[]):Stmt;
 all<T>():Promise<{results:T[]}>;
}
interface Database {
 prepare(sql:string):Stmt;
 batch(statements:Stmt[]):Promise<{meta:{changes:number}}[]>;
}
export type Env={M238_SHARED_DB:Database;M238_GATEWAY_TOKEN:string;M238_SHARED_WRITES?:string};
const CHUNK=128*1024, MAX=4*1024*1024;
const HEADERS={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const fail=(status:number,code:string)=>Response.json({error:code},{status,headers:HEADERS});
const bytes=(v:unknown):Uint8Array=>{
 if(v instanceof ArrayBuffer)return new Uint8Array(v);
 if(ArrayBuffer.isView(v))return new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
 if(Array.isArray(v)&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=255))return Uint8Array.from(v);
 throw new Error("invalid_blob");
};
async function digest(payload:ArrayBuffer){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",payload))).map(v=>v.toString(16).padStart(2,"0")).join("")}
async function authorized(req:Request,env:Env){
 if(typeof env.M238_GATEWAY_TOKEN!=="string"||env.M238_GATEWAY_TOKEN.length<32)return false;
 const supplied=req.headers.get("authorization")||"";
 if(!supplied.startsWith("Bearer ")||supplied.length>1024)return false;
 const encoder=new TextEncoder(),[left,right]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(supplied.slice(7))),crypto.subtle.digest("SHA-256",encoder.encode(env.M238_GATEWAY_TOKEN))]);
 const a=new Uint8Array(left),b=new Uint8Array(right);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
function scope(req:Request):{namespace:"price-ticket"|"queue";key:string;kind:"json"|"binary"}|null{
 const url=new URL(req.url);
 const m=url.pathname.match(/^\/v1\/blob\/(price-ticket|queue)\/([^/]+)$/);
 if(!m||url.search)return null;
 let key:string;try{key=decodeURIComponent(m[2])}catch{return null}
 if(m[1]==="price-ticket"&&(key==="catalog-v1"||/^sha256\/[a-f0-9]{64}$/.test(key)))return{namespace:"price-ticket",key,kind:key==="catalog-v1"?"json":"binary"};
 if(m[1]==="queue"&&/^day\/20\d{2}-\d{2}-\d{2}$/.test(key))return{namespace:"queue",key,kind:"json"};
 return null;
}
type ObjectRow={etag:string;kind:"json"|"binary";size:number;chunks:number;sha256:string;seq:number|null;payload:unknown};
async function read(db:Database,namespace:string,key:string){
 // Single SQL statement gives an atomic view of both metadata and chunks.
 const result=(await db.prepare("SELECT o.etag,o.kind,o.size,o.chunks,o.sha256,c.seq,c.payload FROM m238_shared_objects o LEFT JOIN m238_shared_chunks c ON c.namespace=o.namespace AND c.object_key=o.object_key WHERE o.namespace=?1 AND o.object_key=?2 ORDER BY c.seq").bind(namespace,key).all<ObjectRow>()).results;
 if(!result.length)return null;
 const head=result[0];if(head.size>MAX||head.size<0||head.chunks!==Math.ceil(head.size/CHUNK))throw Error("invalid_manifest");
 const body=new Uint8Array(head.size),data=head.chunks?result:[];
 if(data.length!==head.chunks)throw Error("invalid_chunks");
 let offset=0;for(let i=0;i<data.length;i++){const row=data[i];if(row.seq!==i||row.etag!==head.etag)throw Error("invalid_version");const part=bytes(row.payload);if(part.length!==Math.min(CHUNK,head.size-offset))throw Error("invalid_length");body.set(part,offset);offset+=part.length}
 if(offset!==head.size||await digest(body.buffer)!==head.sha256)throw Error("checksum_mismatch");
 return{head,body};
}
async function write(db:Database,namespace:string,key:string,kind:"json"|"binary",body:ArrayBuffer,condition:{onlyIfNew:true}|{onlyIfMatch:string},hash:string){
 const etag='"'+crypto.randomUUID()+'"',size=body.byteLength,chunks=Math.ceil(size/CHUNK),now=new Date().toISOString();
 // CAS metadata and replacement of the previous chunks are one D1 batch
 // transaction. A losing writer's statements change nothing. No orphaned
 // versions accumulate, and readers never observe a partially replaced blob.
 const gate="EXISTS(SELECT 1 FROM m238_shared_objects WHERE namespace=?1 AND object_key=?2 AND etag=?3)";
 const first="onlyIfNew" in condition?
  db.prepare("INSERT INTO m238_shared_objects(namespace,object_key,etag,kind,size,chunks,sha256,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8) ON CONFLICT(namespace,object_key) DO NOTHING").bind(namespace,key,etag,kind,size,chunks,hash,now):
  db.prepare("UPDATE m238_shared_objects SET etag=?3,kind=?4,size=?5,chunks=?6,sha256=?7,updated_at=?8 WHERE namespace=?1 AND object_key=?2 AND etag=?9").bind(namespace,key,etag,kind,size,chunks,hash,now,condition.onlyIfMatch);
 const statements=[first,db.prepare("DELETE FROM m238_shared_chunks WHERE namespace=?1 AND object_key=?2 AND "+gate).bind(namespace,key,etag)];
 for(let i=0;i<chunks;i++)statements.push(db.prepare("INSERT INTO m238_shared_chunks(namespace,object_key,seq,payload) SELECT ?1,?2,?4,?5 WHERE "+gate).bind(namespace,key,etag,i,body.slice(i*CHUNK,(i+1)*CHUNK)));
 const result=await db.batch(statements);return result[0]?.meta?.changes===1;
}
async function readBounded(req:Request){
 if(Number(req.headers.get("content-length")||"0")>MAX)throw Error("too_large");
 if(!req.body)return new ArrayBuffer(0);
 const reader=req.body.getReader();let total=0;const chunks:Uint8Array[]=[];
 while(true){const{done,value}=await reader.read();if(done)break;total+=value.length;if(total>MAX){await reader.cancel();throw Error("too_large")}chunks.push(value)}
 const body=new Uint8Array(total);let offset=0;for(const part of chunks){body.set(part,offset);offset+=part.length}return body.buffer;
}
export default {async fetch(req:Request,env:Env):Promise<Response>{
 if(!await authorized(req,env))return fail(401,"unauthorized");
 const target=scope(req);if(!target)return fail(404,"not_found");
 try{
  if(req.method==="GET"){
   const r=await read(env.M238_SHARED_DB,target.namespace,target.key);if(!r)return fail(404,"not_found");
   if(r.head.kind!==target.kind)return fail(503,"invalid_storage");
   return new Response(r.body,{headers:{...HEADERS,"content-type":r.head.kind==="json"?"application/json":"application/octet-stream",etag:r.head.etag,"x-m238-sha256":r.head.sha256}});
  }
  if(req.method!=="PUT")return fail(405,"method_not_allowed");
  if(env.M238_SHARED_WRITES!=="1")return fail(403,"writes_disabled");
  const match=req.headers.get("if-match"),none=req.headers.get("if-none-match");
  if(none!=="*"&&!(match&&/^"[a-f0-9-]{36}"$/.test(match))||none==="*"&&match)return fail(428,"conditional_write_required");
  if(target.kind==="binary"&&none!=="*")return fail(428,"immutable_file");
  let body:ArrayBuffer;try{body=await readBounded(req)}catch{return fail(413,"too_large")}
  if(target.kind==="json"){try{const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(body));if(!data||typeof data!=="object"||Array.isArray(data))return fail(400,"invalid_json");if(target.namespace==="queue"&&(data.version!==1||!Number.isSafeInteger(data.next)||!Array.isArray(data.orders)))return fail(400,"invalid_queue");if(target.namespace==="price-ticket"&&(data.schema!==1||!data.entries||!data.ready))return fail(400,"invalid_catalog")}catch{return fail(400,"invalid_json")}}
  const hash=await digest(body);
  if(target.kind==="binary"&&target.key!=="sha256/"+hash)return fail(400,"checksum_mismatch");
  const modified=await write(env.M238_SHARED_DB,target.namespace,target.key,target.kind,body,none==="*"?{onlyIfNew:true}:{onlyIfMatch:match!},hash);
  return Response.json({modified},{status:modified?200:412,headers:HEADERS});
 }catch(e){console.warn("M238_SHARED_STORAGE_UNAVAILABLE",{namespace:target.namespace,method:req.method});return fail(503,"storage_unavailable")}
}};
