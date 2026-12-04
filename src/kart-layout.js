// Plan coordinates are metres from the highway centre and the inset origin of the circuit.
export const KART_INSET=8, TRACK_HALF=4.6;
export const bayCenters=[48.5,57.8],bayStation=9.6,bayScale=.77,bayBase=.1;
export function bayFloor(x,q){
  if(!bayCenters.some(center=>Math.abs(center-x)<5.70*bayScale))return -Infinity;
  const local=(q-bayStation)/bayScale;
  if(local< -7.25 || local>7.60)return -Infinity;
  return bayBase+(local<5.2 ? .02 : .01)*bayScale;
}
const point=(x,s)=>({x,s});
function line(path,x,s){path.push(point(x,s));}
function curve(path,bx,bs,cx,cs,dx,ds,count){
  const a=path.at(-1);
  for(let i=1;i<=count;i++){
    const t=i/count,u=1-t;
    line(path,u**3*a.x+3*u*u*t*bx+3*u*t*t*cx+t**3*dx,u**3*a.s+3*u*u*t*bs+3*u*t*t*cs+t**3*ds);
  }
}
function arc(path,x,s,r,a,b,count){
  for(let i=1;i<=count;i++){const t=a+(b-a)*i/count;line(path,x+r*Math.cos(t),s+r*Math.sin(t));}
}
export const circuit=[point(43,26),point(82,26)];
arc(circuit,82,38,12,-Math.PI/2,Math.PI/2,48);
curve(circuit,69,50,63,58,43,58,32);
arc(circuit,43,42,16,Math.PI/2,Math.PI*1.5,56);
export const entry=[point(3.55,14.2),point(6,14.2)];
curve(entry,15,14.2,19,26,34,26,28);line(entry,44,26);
export const exitLane=[point(29,48)];
curve(exitLane,22,44,16,55,7,55,25);line(exitLane,3.55,55);
export const pit={left:34,right:67,near:3.2,far:23};
export function roadArea(x,s){
  if(x<0 || x>103 || s<0 || s>65)return '';
  if(x<pit.right && x>pit.left && s>pit.near && s<pit.far)return 'Асфальт';
  for(const [path,radius] of lanes){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      if(x<Math.min(a.x,b.x)-radius || x>Math.max(a.x,b.x)+radius ||
        s<Math.min(a.s,b.s)-radius || s>Math.max(a.s,b.s)+radius)continue;
      const dx=b.x-a.x,ds=b.s-a.s;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(s-a.s)*ds)/(dx*dx+ds*ds)));
      if((x-a.x-t*dx)**2+(s-a.s-t*ds)**2<=radius**2)return 'Асфальт';
    }
  }
  if(x>=82 && Math.hypot(x-82,s-38)<20.7 && Math.hypot(x-82,s-38)>12)return 'Гравий';
  return '';
}
const lanes=[[circuit,TRACK_HALF],[entry,3.3],[exitLane,3.1]];
