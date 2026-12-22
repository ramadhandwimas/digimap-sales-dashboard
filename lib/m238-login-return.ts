// Only return to a page on this dashboard after the same-origin session check.
export function loginReturnPath(next:string|null){
 if(!next||!next.startsWith("/")||next.startsWith("//")||/[\\\u0000-\u0020\u007f]/.test(next))return "/";
 try{
  const url=new URL(next,"https://dashboard.invalid");
  if(url.origin!=="https://dashboard.invalid"||url.pathname==="/login"||url.pathname.startsWith("/login/")||url.pathname==="/api"||url.pathname.startsWith("/api/"))return "/";
  return url.pathname+url.search+url.hash;
 }catch{return "/"}
}
