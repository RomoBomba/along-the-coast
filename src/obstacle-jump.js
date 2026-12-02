import { walkingTop } from './collision.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const bodyClearance=.28; // .24 m collision radius plus a little room for the landing.

function axisInterval(position,direction,halfSize){
  if(Math.abs(direction)<1e-8)return [-Infinity,Infinity];
  const a=(-halfSize-position)/direction,b=(halfSize-position)/direction;
  return [Math.min(a,b),Math.max(a,b)];
}

// On narrow seats the centre may put a shoulder inside an adjacent backrest
// or tabletop. Try other points on the same top before discarding the seat.
function landingPoint(box,x,s,walkTop,freeAt){
  const {halfWidth:w,halfDepth:d,cos,sin}=box;
  const innerW=Math.max(0,w-.23),innerD=Math.max(0,d-.23);
  const u=clamp(x,-innerW,innerW),v=clamp(s,-innerD,innerD);
  const clear=(a,b)=>freeAt(box.x+a*cos-b*sin,box.distance+a*sin+b*cos,walkTop+.001);
  if(clear(u,v))return [u,v];
  const edgeW=Math.max(0,w-.035),edgeD=Math.max(0,d-.035);
  let closest=null,best=Infinity;
  for(const a of [u,-edgeW,edgeW])for(const b of [v,-edgeD,edgeD]){
    const gap=Math.hypot(a-x,b-s);
    if(gap<best && clear(a,b)){best=gap;closest=[a,b];}
  }
  return closest;
}

// Work in the box's own axes so the ends, corners and long sides all use the same test.
export function obstacleJump(walk,forward,running,boxes,freeAt,gravity){
  let best=null,bestScore=Infinity;
  const reach=running ? 3.4 : 2.3;
  for(const box of boxes){
    const top=walkingTop(box),rise=top-walk.jump.y;
    if(!(rise>.08 && rise<=.80))continue;
    const dx=walk.x-box.x,ds=walk.s-box.distance;
    const x=dx*box.cos+ds*box.sin,s=ds*box.cos-dx*box.sin;
    const w=box.halfWidth,d=box.halfDepth;
    const gap=Math.hypot(Math.max(0,Math.abs(x)-w),Math.max(0,Math.abs(s)-d));
    if(gap>reach)continue;
    const aim=landingPoint(box,x,s,top,freeAt);
    if(!aim)continue;
    const ax=aim[0]-x,as=aim[1]-s;
    const distance=Math.hypot(ax,as);
    if(distance<.01)continue;
    const lx=ax/distance,ls=as/distance;
    const dirX=lx*box.cos-ls*box.sin,dirS=lx*box.sin+ls*box.cos;
    const facing=-dirX*Math.sin(walk.yaw)+dirS*Math.cos(walk.yaw);
    if(forward!==0 && facing*Math.sign(forward)<.05)continue;
    const score=gap+.25*(1-facing*(forward<0?-1:1));
    if(score>=bestScore)continue;

    const [inX,outX]=axisInterval(x,lx,w+bodyClearance);
    const [inS,outS]=axisInterval(s,ls,d+bodyClearance);
    const entry=Math.max(0,inX,inS),exit=Math.min(outX,outS);
    const vault=running && exit-entry<=2.75;
    const travel=vault ? exit+.10 : distance;
    // Test the corridor with the feet above this surface. A wall, the parked
    // bike or a taller backrest between the player and the seat still blocks it.
    const steps=Math.ceil(travel/.12);
    let clear=true;
    for(let i=1;i<=steps && clear;i++){
      const t=travel*i/steps;
      clear=freeAt(walk.x+dirX*t,walk.s+dirS*t,top+.001);
    }
    if(!clear)continue;

    // Leave enough time above the top to cross its width even from touching distance.
    const maxSpeed=vault ? 6.2 : 5;
    const aboveTime=(travel-entry)/maxSpeed+.06;
    const arrival=Math.max(Math.sqrt(2*rise/gravity),travel/maxSpeed+.04);
    const vy=Math.max(4.1,Math.sqrt(2*gravity*rise+(gravity*aboveTime/2)**2),
      rise/arrival+gravity*arrival/2);
    const verticalAtTop=Math.sqrt(vy*vy-2*gravity*rise);
    const downTime=(vy+verticalAtTop)/gravity;
    const speed=Math.max(vault ? 4.8 : 0,travel/(downTime-.025),
      (travel-entry)/(2*verticalAtTop/gravity-.035));
    best={top,vy,vx:dirX*speed,vs:dirS*speed,x:walk.x+dirX*travel,s:walk.s+dirS*travel,
      vault,face:forward===0?Math.atan2(-dirX,dirS):null};
    bestScore=score;
  }
  return best;
}
