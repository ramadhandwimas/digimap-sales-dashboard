// A hosted preview must never inherit credentials for the real store.
const keys=["GOOGLE_SERVICE_ACCOUNT_EMAIL","GOOGLE_PRIVATE_KEY","CLOUDFLARE_D1_TOKEN","DASHBOARD_AUTH_SECRET","M238_SHARED_STORAGE_TOKEN","M238_SHARED_STORAGE_RELEASE_READY"];
if(process.env.NETLIFY==="true"){
 const context=process.env.CONTEXT;
 if(context!=="production"){
  if(process.env.M238_NETLIFY_PREVIEW_READY!=="1"||keys.some(key=>Boolean(process.env[key])))throw new Error("Netlify preview must not inherit production secrets.");
 }else if(process.env.M238_NETLIFY_RELEASE_READY!=="1"){
  throw new Error("Netlify production is blocked until the full data migration is verified.");
 }
}
