import {boxObstacle} from '../collision.js';
import {modelRects} from './building-footprints.js';

// Local X points inland, local +Z points back along the route. The district
// fits inside the first three 84 m chunks of each 36-chunk sector.
export const townFirstChunk = i => ((i%36)+36)%36 < 3;
export const avenues=[0,44], streets=[-121,-81,-32,17,65,111];
export const roadHalf=5.3, backEdge=76;
export const nearZ=streets[0]-roadHalf, farZ=streets.at(-1)+roadHalf;
export const wheelSite={x:21,z:-101,angle:-1.38,scale:.69};
export const policeStation={x:66,z:-57,angle:-Math.PI/2,scale:.8};

// Ground footprints in the unscaled Ferris wheel model. Its rim extends well beyond the four feet.
export function addWheelFootprints(block){
  const rect=modelRects(wheelSite,block);
  for(const u of [-9.5,9.5])for(const v of [-4.4,4.4])rect(u,v,2.4,2);
  rect(-9,8,3,2.6);       // Ticket booth and plinth
  const deckTop=.16+wheelSite.scale;
  rect(0,.3,9,7,0,deckTop);
  const steps=[];
  const step=modelRects(wheelSite,(x,z,w,d,a,top)=>steps.push(boxObstacle(x,-z,w,d,a,top)));
  for(let i=0;i<6;i++)step(0,3.95+i*.30,2.74,.30,0,.16+(6-i)*wheelSite.scale/6);
  for(const u of [-1.46,1.46])step(u,4.7,.14,1.8,0,deckTop+1);
  rect(0,4.7,3.06,1.8,0,undefined,steps);
}
// The GLB includes the pavement in front of the station, right up to the patrol bays.
export function addPoliceStationFootprints(block){
  const rect=modelRects(policeStation,block);
  rect(0,-2.7,31.18,24.1); // building and enclosed rear yard, up to the street facade
  const entrance=[];
  const surface=modelRects(policeStation,(x,z,w,d,a,top)=>entrance.push(boxObstacle(x,-z,w,d,a,top)));
  surface(-4.51,10.39,5.95,2.32,0,.15+.30*policeStation.scale);
  surface(-4.51,11.58,5.95,.38,0,.15+.15*policeStation.scale);
  // Wall and entrance glazing behind the landing, plus the rails beside the accessible ramp.
  surface(-4.51,9.42,5.95,.33);
  for(const v of [11.25,12.37])surface(1.40,v,5.6,.09,0,1.15);
  for(let i=0;i<8;i++)surface(-1.25+i*.72,11.80,.72,1.04,0,.15+.24*(1-i/7));
  rect(-1.63,10.85,11.92,3.2,0,undefined,entrance);
  rect(-7.79,12.25,.2,.2); // outer canopy post
  rect(5.31,10.85,.5,.5); // garage intercom
  for(const u of [6.06,10.72,14.77])rect(u,9.85,.17,.20);
  for(const u of [-14.08,-12.49,-10.89,-9.29,5.11])rect(u,13.55,.16,.18);
}
// Local X centres of the two outer doors from the unscaled Tevy facade.
export const depot={x:66.5,z:41,scale:.81,truckX:55.05};
export const fireBays=[-11.14,.06].map(offset=>depot.z+depot.scale*offset);
export const motel={x:27,z:-56.7,angle:-Math.PI/2,scale:.89,base:.15};
// Ground-floor galleries and the entrance landing sit above the surrounding pavement.
export function motelWalkwayHeight(x,z){
  const u=(z-motel.z)/motel.scale,v=(motel.x-x)/motel.scale;
  const rooms=u>=-19.88 && u<=12.12 && v>=-2.13 && v<=-.33;
  const recess=u>=-3.58 && u<=-1.12 && v>=-3.63 && v<=-2.13;
  const reception=u>=10.33 && u<=12.12 && v>=-.33 && v<=7.87;
  const landing=u>=12.63 && u<=18.63 && v>=7.87 && v<=10.07;
  return rooms||recess||reception||landing ? motel.base+.28*motel.scale : -Infinity;
}
export const motelCarX=15.1;
export const motelSpaces=[-66.2,-62.6,-55.4,-51.8];
const forecourts=[null,{side:'west',from:-70,to:-48,edge:18.6},null,null,{side:'east',from:76,to:101,edge:22}];
// The landward sidewalk is one continuous terrace, with two recesses for vehicles.
const serviceDrives=[{side:'west',from:-69,to:-48,edge:56.3},{side:'west',from:28,to:52,edge:62}];
export const islands=forecourts.map((drive,i)=>({
  x1:roadHalf,x2:avenues[1]-roadHalf,z1:streets[i]+roadHalf,z2:streets[i+1]-roadHalf,
  drives:drive?[drive]:[],cutStart:i===1?5.65:0,cutEnd:i===4?6.1:0,
}));
islands.push(
  {x1:avenues[1]+roadHalf,x2:backEdge,z1:nearZ,z2:farZ,drives:serviceDrives},
  {x1:5.3,x2:7.15,z1:-64.6,z2:-53.7},
  {x1:36.2,x2:38.7,z1:83,z2:94},
);

// Render and ground queries share the square edges, straight bus splays and driveway openings.
export function pavementOutline({x1,x2,z1,z2,drives=[],cutStart=0,cutEnd=0}){
  const points=[[x1+cutStart,z1],[x2,z1]];
  for(const d of drives)if(d.side==='east')points.push([x2,d.from],[d.edge,d.from],[d.edge,d.to],[x2,d.to]);
  points.push([x2,z2],[x1+cutEnd,z2]);
  if(cutEnd)points.push([x1,z2-cutEnd]);
  for(const d of [...drives].reverse())if(d.side==='west')points.push([x1,d.to],[d.edge,d.to],[d.edge,d.from],[x1,d.from]);
  if(cutStart)points.push([x1,z1+cutStart]);
  return points;
}

export function pavedIsland(x,z){
  return islands.some(({x1,x2,z1,z2,drives,cutStart=0,cutEnd=0})=>
    x>=x1 && x<=x2 && z>=z1 && z<=z2 &&
    x-x1+z-z1>=cutStart && x-x1+z2-z>=cutEnd &&
    !drives?.some(d=>z>d.from && z<d.to && (d.side==='west'?x<d.edge:x>d.edge)));
}
export const streetMouth=z=>streets.some(c=>Math.abs(c-z)<=roadHalf) ||
  (z>=-70&&z<=-48 && !(z>=-64.6 && z<=-53.7));
