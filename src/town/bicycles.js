import {Group,Matrix4} from 'three';
import {bikeHits,walkerHits} from '../collision.js';
import {fitPackedContact,placeContact,transformContact} from '../fitted-contact.js';
import {ROAD_STRIP} from '../road-surface.js';
import {pavedIsland} from './layout.js';

const half=Math.PI/2;
const parking=[[7.9,31,-half],[37.6,5,half],[51,-19,-half],[54,74,-half],[37,97,half],[35.9,55.9,half]];

export function makeTownBicycles(group,packed){
  // The GLB runs along X. Align its wheels with local Z for fitting and tipping.
  const cells=fitPackedContact(packed,.10,new Matrix4().makeRotationY(half));
  const tread=[];
  for(const mesh of packed.children){
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++)tread.push([p.getZ(i),p.getY(i)]);
  }
  function lowestPoint(roll){
    const c=Math.cos(roll),n=Math.sin(roll);
    let bottom=Infinity;
    for(const [x,y] of tread)bottom=Math.min(bottom,x*n+y*c);
    return bottom;
  }
  // After tipping past the pedal or stand, the frame settles where its centre
  // of mass is lowest while the outermost parts still touch the pavement.
  function restingRoll(side){
    let rest=side*half,minHeight=Infinity;
    for(let degrees=65;degrees<=110;degrees++){
      const roll=side*degrees*Math.PI/180,height=.46*Math.cos(roll)-lowestPoint(roll);
      if(height<minHeight){minHeight=height;rest=roll;}
    }
    return rest;
  }
  const rests=[restingRoll(-1),restingRoll(1)];
  const bikes=parking.map(([x,z,angle])=>{
    const root=new Group(),view=packed.clone();
    view.rotation.y=half;root.add(view);group.add(root);
    root.rotation.order='YXZ';root.rotation.y=angle-half;
    root.position.set(x,pavedIsland(x,z)?.15:ROAD_STRIP.lift,z);
    return {root,ground:root.position.y,side:0,elapsed:0};
  });
  const fallen=new Map();
  const shapes=[];
  let sector,seed;
  const duration=.48;

  function pose(bike,index,roll){
    const {root,ground}=bike;
    root.position.y=ground-(roll?lowestPoint(roll):0);
    root.rotation.z=roll;
    const tilted=roll?transformContact(cells,new Matrix4().makeRotationZ(roll)):cells;
    shapes[index]=placeContact(tilted,root.position.x,-root.position.z,root.position.y,1,root.rotation.y);
  }
  return {
    prepare(nextSector,nextSeed){
      if(seed===nextSeed && sector===nextSector)return;
      if(seed!==nextSeed)fallen.clear();
      seed=nextSeed;sector=nextSector;
      bikes.forEach((bike,i)=>{
        bike.side=fallen.get(sector)?.get(i)??0;bike.elapsed=duration;
        pose(bike,i,bike.side?rests[Number(bike.side>0)]:0);
      });
    },
    strike(x,s,endX,endS,yaw,profile,y){
      const dx=endX-x,ds=endS-s,travel=Math.hypot(dx,ds);
      if(!travel)return false;
      const steps=Math.ceil(travel/.10);
      let struck=false;
      for(const [i,bike] of bikes.entries()){
        if(bike.side)continue;
        const shape=shapes[i],radius=shape.reach+(profile?.reach??1.7);
        if(shape.x<Math.min(x,endX)-radius || shape.x>Math.max(x,endX)+radius ||
           shape.distance<Math.min(s,endS)-radius || shape.distance>Math.max(s,endS)+radius)continue;
        for(let j=0;j<=steps;j++){
          if(!bikeHits(x+dx*j/steps,s+ds*j/steps,yaw,[shape],profile,y))continue;
          const angle=bike.root.rotation.y,c=Math.cos(angle),n=Math.sin(angle);
          const across=dx*c+ds*n;
          const side=Math.abs(across)>travel*.1 ? -Math.sign(across) : Math.sign((x-shape.x)*c+(s-shape.distance)*n) || 1;
          bike.side=side;bike.elapsed=0;struck=true;
          if(!fallen.has(sector))fallen.set(sector,new Map());
          fallen.get(sector).set(i,side);
          break;
        }
      }
      return struck;
    },
    step(dt){
      bikes.forEach((bike,i)=>{
        if(!bike.side || bike.elapsed>=duration)return;
        bike.elapsed=Math.min(duration,bike.elapsed+dt);
        const t=bike.elapsed/duration;
        pose(bike,i,rests[Number(bike.side>0)]*t*(.35+.65*t));
      });
    },
    blocksWalk(x,s,y){return walkerHits(x,s,shapes,.24,y);},
    cull(viewer){for(const {root} of bikes)root.visible=viewer.distanceToSquared(root.position)<66**2;},
  };
}
