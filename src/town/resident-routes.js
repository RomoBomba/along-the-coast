// Routes use local ground coordinates. A walking resident follows two parallel
// lanes joined by half circles, with the original clip's stride length.
const radius=.34,arc=Math.PI*radius;
const stride=[1.4565,1.214,1.4565,1.214];
export const stroll=(face,x,z,end,phase=0)=>({face,x,z,end,phase});
const wait=(face,x,z,yaw)=>({face,x,z,yaw});
export const townResidents=[
  stroll(0,6.0,-21,4,3), stroll(1,37.45,-10,-2,4.2),
  wait(2,37.2,.65,.56),wait(3,37.84,1.70,-2.58),
  stroll(3,6.08,26,47,5),wait(1,7.23,52.4,-.9),
  stroll(0,50.0,57.5,72,8),wait(2,36.95,85.6,1.36),
  stroll(1,6.0,75,97,5),stroll(3,50.0,80,96,11),
  stroll(2,37.45,-72,-44,8),wait(0,20.2,-59.2,-1.7),
  stroll(1,50.0,-101,-85,8),stroll(3,6.1,-110,-98,3),
  stroll(2,50.15,-41,-28,3),wait(0,51.25,-11,-1.15),
];

export function residentPose(route,time,out={}) {
  const {face,x,z,end,phase}=route;
  if(end===undefined){out.x=x;out.z=z;out.yaw=route.yaw;return out;}
  const span=end-z, d=(time*stride[face]/1.2+phase)%(2*(span+arc));
  if(d<span){out.x=x;out.z=z+d;out.yaw=0;}
  else if(d<span+arc){
    const a=(d-span)/radius;out.x=x+radius*(1-Math.cos(a));out.z=end+radius*Math.sin(a);out.yaw=a;
  }else if(d<2*span+arc){out.x=x+2*radius;out.z=end-(d-span-arc);out.yaw=Math.PI;}
  else{
    const a=(d-2*span-arc)/radius;out.x=x+radius*(1+Math.cos(a));out.z=z-radius*Math.sin(a);out.yaw=Math.PI+a;
  }
  return out;
}
