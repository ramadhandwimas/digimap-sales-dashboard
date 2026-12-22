import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { PriceTicketBlobCatalog } from "../lib/price-ticket-blob-store.ts";

const [filename, mode]=process.argv.slice(2);
if(!filename||mode!=="--commit")throw new Error("Usage: node --experimental-transform-types scripts/import-price-ticket-netlify.mjs private-backup.json --commit");
const siteID=process.env.NETLIFY_SITE_ID,token=process.env.NETLIFY_AUTH_TOKEN;
if(!siteID||!token)throw new Error("Verified Netlify target and authorized token are required.");
const source=JSON.parse(await readFile(filename,"utf8"));
if(source.schema!==1||!Array.isArray(source.entries)||!Array.isArray(source.ready))throw new Error("Invalid export.");
function checked(data){
 if(data===null)return null;
 if(!data||typeof data.base64!=="string"||!Number.isSafeInteger(data.size)||data.size<0)throw new Error("Invalid blob export.");
 const bytes=Buffer.from(data.base64,"base64");
 if(bytes.length!==data.size||createHash("sha256").update(bytes).digest("hex")!==data.sha256)throw new Error("Export hash mismatch.");
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const entries=source.entries.map(row=>({...row,docx:checked(row.docx),pdf:checked(row.pdf)}));
const ready=source.ready.map(row=>({...row,pdf:checked(row.pdf)}));
if(ready.some(row=>!row.pdf))throw new Error("Ready PDF is missing.");
const catalog=new PriceTicketBlobCatalog(getStore({name:"m238-price-ticket-v1",siteID,token,region:"ap-southeast-1",consistency:"strong"}));
console.log(await catalog.importVerified({entries,ready}));
