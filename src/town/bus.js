import * as T from 'three';
import {roadCenter} from '../coastline.js';
import {bikeHits,walkerHits} from '../collision.js';
import {townVehicleObstacle} from './vehicle-footprints.js';
import {avenues,streets} from './layout.js';

const lane=1.92, right=avenues[1]-2.45;
const north=streets[1]+2.45, south=streets.at(-1)-2.45;
const radius=7.5;
// A right-hand circuit. Parameterize the straight legs and quarter circles
// by travelled metres so cornering is continuous at every simulation rate.
const horizontal=right-lane-2*radius,vertical=south-north-2*radius,arc=Math.PI*radius/2;
const turns=[
  [lane+radius,north+radius,Math.PI], [right-radius,north+radius,1.5*Math.PI],
  [right-radius,south-radius,0], [lane+radius,south-radius,Math.PI/2]
];
export const circuitLength=2*(horizontal+vertical)+4*arc;
// Slow before the front axle enters each bend and accelerate once the rear axle straightens.
const turnEnds=[vertical+arc,vertical+2*arc+horizontal,2*vertical+3*arc+horizontal,circuitLength];
function cornerPace(d){
  let pace=6.6;
  for(const end of turnEnds){
    const after=wrap(d-end);
    if(after<=3 || after>=circuitLength-arc-3)return 2.7;
    const toCurve=circuitLength-after-arc-3;
    pace=Math.min(pace,Math.sqrt(2.7**2+2*1.35*toCurve));
  }
  return pace;
}
const stops=[south-radius-55,vertical+2*arc+horizontal+88-(north+radius)];
const wrap=d=>((d%circuitLength)+circuitLength)%circuitLength;
function pointAt(d,o,out){
  d=wrap(d);
  let x,z;
  for(let leg=0;leg<4;leg++){
    const len=leg%2?horizontal:vertical;
    if(d<len){
      if(leg===0){x=lane;z=south-radius-d;}
      if(leg===1){x=lane+radius+d;z=north;}
      if(leg===2){x=right;z=north+radius+d;}
      if(leg===3){x=right-radius-d;z=south;}
      break;
    }
    d-=len;
    if(d<=arc || leg===3){
      const [cx,cz,start]=turns[leg],a=start+d/radius;
      x=cx+radius*Math.cos(a);z=cz+radius*Math.sin(a);break;
    }
    d-=arc;
  }
  const s=o.s-z,blend=1-T.MathUtils.smoothstep(x,lane,right-radius);
  // Take the outside of the lane before turning. The rear overhang of the
  // 12 m coach must sweep clear of oncoming traffic at both junctions.
  const junction=Math.min(Math.abs(z-north),Math.abs(z-south));
  const approach=(1-T.MathUtils.smoothstep(junction,radius,radius+10))*(1-T.MathUtils.smoothstep(x,lane,lane+radius+3));
  out.set(o.x+x+(roadCenter(s)-o.x)*blend+.79*approach,z);
}
const fore=new T.Vector2(),aft=new T.Vector2(),mid=new T.Vector2();
export function busPose(d,origin){
  pointAt(d,origin,mid);pointAt(d+3,origin,fore);pointAt(d-3,origin,aft);
  const yaw=Math.atan2(fore.x-aft.x,fore.y-aft.y);
  return {x:mid.x,s:origin.s-mid.y,yaw,body:townVehicleObstacle('city-bus',mid.x,origin.s-mid.y,yaw)};
}
export function makeBus(){
  const yieldAt=circuitLength-arc-5;
  let d,wait,next,speed,pose,mergeS;
  function reset(origin){mergeS=origin.s-south;d=stops[1];next=0;wait=3;speed=0;pose=busPose(d,origin);}
  function step(dt,origin,rider,walker,cars,signal){
    if(wait>0){wait-=dt;return;}
    let room=wrap(stops[next]-d);
    const toYield=yieldAt-d;
    if(toYield>=0 && toYield<26 && cars.some(car=>car.direction===1 &&
        car.s>mergeS-13-car.speed*1.5 && car.s<mergeS+15)){
      room=Math.min(room,toYield);
    }
    const vx=Math.sin(pose.yaw),vs=-Math.cos(pose.yaw);
    function ahead(x,s,width,length){
      const dx=x-pose.x,ds=s-pose.s;
      const along=dx*vx+ds*vs,across=Math.abs(dx*vs-ds*vx);
      if(along>0 && across<1.4+width)room=Math.min(room,Math.max(0,along-6.5-length));
    }
    ahead(roadCenter(rider.s)+rider.lateral,rider.s,.65,1.65);
    if(walker)ahead(walker.x,walker.s,.32,.36);
    for(const car of cars)ahead(car.body.x,car.s,1.05,2.6);
    if(vs>.85 && Math.abs(pose.x-roadCenter(pose.s)-lane)<1.6){
      room=Math.min(room,Math.max(0,signal({s:pose.s,direction:1,speed})-3.6));
    }
    const target=Math.min(cornerPace(d),Math.sqrt(room*4.8));
    speed+=T.MathUtils.clamp(target-speed,-4.5*dt,1.65*dt);
    const advance=Math.min(room,speed*dt);
    const candidate=busPose(d+advance,origin);
    // The coach mesh faces +Z, opposite to the traffic cars.
    candidate.speed=-speed;
    const hitBike=bikeHits(roadCenter(rider.s)+rider.lateral,rider.s,rider.yaw,[candidate.body],rider.profile);
    if(hitBike || (walker && walkerHits(walker.x,walker.s,[candidate.body]))){
      speed=0;pose.speed=0;
      if(hitBike && !walker && advance>0)return candidate;
      return;
    }
    d=wrap(d+advance);pose=candidate;
    if(wrap(stops[next]-d)<.045){wait=3;next=(next+1)%stops.length;speed=0;}
  }
  function clearance(car){
    if(car.direction===1 && (d>yieldAt || d<8) && car.s<mergeS-12)return mergeS-12-car.s;
    const gap=(pose.s-car.s)*car.direction;
    if(gap<=0)return Infinity;
    const halfX=1.4*Math.abs(pose.body.cos)+6.2*Math.abs(pose.body.sin);
    if(Math.abs(pose.x-car.body.x)>halfX+1.1)return Infinity;
    const halfS=6.2*Math.abs(pose.body.cos)+1.4*Math.abs(pose.body.sin);
    return Math.max(0,gap-halfS-3);
  }
  function nearSpawn(x,s){
    return Math.abs(pose.s-s)<10 && Math.abs(pose.x-x)<2.7+6.2*Math.abs(pose.body.sin);
  }
  return {reset,step,clearance,nearSpawn,get pose(){return pose;}};
}
