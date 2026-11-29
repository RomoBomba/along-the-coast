// Local X points inland, local +Z points back along the route. The district
// fits inside the first three 84 m chunks of each 36-chunk sector.
export const townFirstChunk = i => ((i%36)+36)%36 < 3;
export const avenues=[0,44], streets=[-121,-81,-32,17,65,111];
export const roadHalf=5.3, backEdge=76;
export const nearZ=streets[0]-roadHalf, farZ=streets.at(-1)+roadHalf;
export const wheelSite={x:21,z:-101,angle:-1.38,scale:.69};
// Ground footprints in the unscaled Ferris wheel model. Its rim extends well beyond the four feet.
export function addWheelFootprints(block){
  const {x,z,angle,scale}=wheelSite,c=Math.cos(angle),s=Math.sin(angle);
  function rect(u,v,width,depth){
    block(x+scale*(u*c+v*s),z+scale*(v*c-u*s),width*scale,depth*scale,angle);
  }
  for(const u of [-9.5,9.5])for(const v of [-4.4,4.4])rect(u,v,2.4,2);
  rect(-9,8,3,2.6);       // Ticket booth and plinth
  rect(0,.3,9,7);         // Raised loading deck
  rect(0,4.7,3.06,1.8);   // Short flight of steps, including handrails
}
// Local X centres of the two outer doors from the unscaled Tevy facade.
export const depot={x:66.5,z:41,scale:.81,truckX:55.05};
export const fireBays=[-11.14,.06].map(offset=>depot.z+depot.scale*offset);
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
