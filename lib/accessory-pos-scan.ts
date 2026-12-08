// Map the visible aiming guide to the source pixels for an object-fit:cover video.
export function posScanCrop(videoWidth:number,videoHeight:number,boxWidth:number,boxHeight:number){
 if(Math.min(videoWidth,videoHeight,boxWidth,boxHeight)<=0)return null;
 const scale=Math.max(boxWidth/videoWidth,boxHeight/videoHeight);
 const width=Math.floor(boxWidth*.86/scale),height=Math.floor(boxHeight*.58/scale);
 if(width<24||height<16)return null;
 return {x:Math.floor((videoWidth-width)/2),y:Math.floor((videoHeight-height)/2),width,height};
}

// Prevent multiple reads while the same package is still held in frame. A
// different code can pass immediately; the same code is rearmed after removal.
export function createPosFrameGate(rearmMs=850){
 let last="",lastSeen=0;
 return {accept(code:string,at:number){
  if(!code)return false;
  const fresh=code!==last||at-lastSeen>rearmMs;
  last=code;lastSeen=at;
  return fresh;
 },reset(){last="";lastSeen=0;}};
}

// Keyboard-wedge scanners emit a fast burst followed by Enter or Tab.
export function createPosKeyboardBuffer(maxGap=75){
 let buffer="",lastAt=0;
 return {push(key:string,at:number){
  if(key==="Enter"||key==="Tab"){
   const value=buffer.length>=6&&at-lastAt<=maxGap*2?buffer:"";
   buffer="";lastAt=0;return value;
  }
  if(!/^[A-Z0-9._/-]$/i.test(key)){buffer="";lastAt=0;return ""}
  if(at-lastAt>maxGap)buffer="";
  buffer=(buffer+key).slice(-80);lastAt=at;return "";
 },reset(){buffer="";lastAt=0;}};
}
