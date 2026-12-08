// Routes use local ground coordinates. A walking resident follows two parallel
// lanes joined by half circles, with the original clip's stride length.
const radius=.34,arc=Math.PI*radius;
export const strideLengths=[1.4565,1.214,1.4565,1.214];
export const stroll=(face,x,z,end,phase=0)=>({face,x,z,end,phase});
export const wait=(face,x,z,yaw,floorY,gesture='look')=>({face,x,z,yaw,floorY,gesture});
// Pause halfway through the far turn, facing the shelves. Both feet and the
// collision shape then travel together when the shopper takes a few more steps.
export function browse(face,x,z,end,floorY){
  return {...stroll(face,x,z,end,Math.abs(end-z)+arc/2),floorY,gesture:'inspect',pause:4.8};
}
export const townResidents=[
  stroll(0,6.0,-21,4,3), stroll(1,37.45,-10,-2,4.2),
  wait(2,37.2,.65,.56),wait(3,37.84,1.70,-2.58),
  stroll(3,6.08,26,47,5),wait(1,7.23,52.4,-.9),
  stroll(0,50.0,57.5,72,8),wait(2,36.95,85.6,1.36),
  stroll(1,6.0,75,97,5),stroll(3,50.0,80,96,11),
  stroll(2,37.45,-72,-44,8),wait(0,20.2,-59.2,-1.7),
  stroll(1,50.0,-101,-85,8),stroll(3,6.1,-110,-98,3),
  stroll(2,50.15,-41,-28,3),wait(0,51.25,-11,-1.15),
  wait(0,34.65,-110.1,-1.47),stroll(1,37.05,29,42,1.9),
];

export function residentPose(route,time,out={}) {
  const {face,x,z,end,phase}=route;
  out.walking=end!==undefined;
  if(end===undefined){out.x=x;out.z=z;out.yaw=route.yaw;return out;}
  const span=Math.abs(end-z),pace=route.pause ? .66 : strideLengths[face]/1.2;
  const hold=(route.pause??0)*pace;
  let d=(time*pace+phase)%(2*(span+arc)+hold);
  if(hold && d>=span+arc/2){
    const stop=span+arc/2;
    out.walking=d>=stop+hold;
    d=Math.max(stop,d-hold);
  }
  let across=0,along;
  if(d<span){along=d;out.yaw=0;}
  else if(d<span+arc){
    const a=(d-span)/radius;across=radius*(1-Math.cos(a));along=span+radius*Math.sin(a);out.yaw=a;
  }else if(d<2*span+arc){across=2*radius;along=span-(d-span-arc);out.yaw=Math.PI;}
  else{
    const a=(d-2*span-arc)/radius;across=radius*(1+Math.cos(a));along=-radius*Math.sin(a);out.yaw=Math.PI+a;
  }
  const direction=end<z?-1:1;
  out.x=x+direction*across;out.z=z+direction*along;
  if(direction<0)out.yaw+=Math.PI;
  return out;
}
