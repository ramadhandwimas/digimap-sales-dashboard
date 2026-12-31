// Pure geometry shared by the mobile dock and its regression tests.
// DOMRect coordinates and VisualViewport.offsetTop use the layout viewport.
export function dockViewportBottom({layoutHeight,visualHeight,visualTop=0,scale=1,installedPhone=false,editing=false,lastFullHeight=0}:{
 layoutHeight:number;visualHeight?:number;visualTop?:number;scale?:number;installedPhone?:boolean;editing?:boolean;lastFullHeight?:number;
}){
 const visual=typeof visualHeight==="number"&&Number.isFinite(visualHeight)&&visualHeight>0?visualTop+visualHeight:layoutHeight;
 // In an installed iPhone PWA, WebKit can retain the keyboard-sized visual
 // viewport briefly after focus is lost. A known full-height viewport at the
 // same width is the recovery reference, not the physical screen dimensions.
 if(installedPhone&&!editing&&Math.abs(scale-1)<0.02){
  // Ignore a transient pan/negative offset while the installed web app is
  // rubber-banding. Positive offsets remain meaningful during keyboard editing.
  const fullVisual=typeof visualHeight==="number"&&Number.isFinite(visualHeight)?visualHeight:layoutHeight;
  const visible=Math.max(layoutHeight,fullVisual);
  return lastFullHeight-visible>120?lastFullHeight:visible;
 }
 return visual;
}

export function dockCorrection({viewportBottom,rectBottom,currentOffset=0,bottomGap,scale=1}:{
 viewportBottom:number;rectBottom:number;currentOffset?:number;bottomGap:number;scale?:number;
}){
 if(!Number.isFinite(viewportBottom)||viewportBottom<=0||!Number.isFinite(rectBottom)||Math.abs(scale-1)>=0.02)return 0;
 const gap=Number.isFinite(bottomGap)&&bottomGap>=0&&bottomGap<=100?bottomGap:10;
 // Subtract the previous translation: repeated scroll events must never
 // accumulate correction or alternate between the old and corrected positions.
 const baseBottom=rectBottom-currentOffset;
 const delta=Math.round(viewportBottom-gap-baseBottom);
 return Math.abs(delta)<=2?0:delta;
}
