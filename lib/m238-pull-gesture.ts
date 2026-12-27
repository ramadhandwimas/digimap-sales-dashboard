// A release-based gesture, not a refresh on every move. Coordinates are CSS px.
export const PULL_THRESHOLD=100;
export type PullGesture={x:number;y:number;distance:number;dragging:boolean};
export const beginPull=(x:number,y:number):PullGesture=>({x,y,distance:0,dragging:false});
export function movePull(gesture:PullGesture,x:number,y:number):PullGesture|null{
 const dx=Math.abs(x-gesture.x),dy=y-gesture.y;
 if(dy< -8||(!gesture.dragging&&dx>10&&dx>Math.max(0,dy)*.85))return null;
 if(!gesture.dragging&&dy<9)return gesture;
 // Native-feeling resistance: follows the finger, then approaches a limit.
 const distance=Math.max(0,dy);
 return {...gesture,distance,dragging:true};
}
export const pullOffset=(distance:number)=>Math.min(90,Math.max(0,90*(1-Math.exp(-distance/83))));
export const shouldRefresh=(gesture:PullGesture|null)=>!!gesture?.dragging&&gesture.distance>=PULL_THRESHOLD;
