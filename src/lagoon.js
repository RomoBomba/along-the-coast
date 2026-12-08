import { CHUNK, ROAD, WATER_LEVEL, lagoonStation, bridgeLift, roadCenter, randomFor, groundHeight } from './coastline.js';
import { boxObstacle } from './collision.js';

export function addLagoon(index, add, reservations, obstacles) {
  const start=index*CHUNK;
  const mid=roadCenter(start+CHUNK/2);
  reservations.push({left:mid-58,right:mid+77,front:start-7,back:start+CHUNK+7});

  // The deck follows the same longitudinal profile as the road and wheel probes.
  for (let offset=0; offset<CHUNK; offset+=7) {
    const a=start+offset, b=a+7, s=(a+b)/2;
    if (Math.abs(lagoonStation(s))>63) continue;
    const x=(roadCenter(a)+roadCenter(b))/2, z=start-s;
    const y=(bridgeLift(a)+bridgeLift(b))/2;
    const dx=roadCenter(b)-roadCenter(a), dy=bridgeLift(b)-bridgeLift(a);
    const yaw=-Math.atan2(dx,7), pitch=Math.atan2(dy,Math.hypot(dx,7));
    const length=Math.hypot(dx,7,dy);
    add('concrete',x,y-.30,z,ROAD*2+.38,.52,length+.018,'#b6aba0',yaw,pitch);
    // Short height bands follow the pitch of the slab. The highway mesh supplies its riding surface.
    for(let j=0;j<4;j++){
      const from=a+j*1.75,to=from+1.75,at=(from+to)/2;
      const deck=(bridgeLift(a)+(bridgeLift(b)-bridgeLift(a))*(at-a)/7);
      obstacles.push({...boxObstacle(roadCenter(at),at,ROAD*2+.38,1.76,yaw),
        kind:'bridge-span',overhead:true,bottom:deck-.56,top:deck-.04,
        // One pitched slab for the falling bodies, including the asphalt surface.
        crashParts:j===0?[{...boxObstacle(x,s,ROAD*2+.38,length+.018,yaw),
          pitch,bottom:y-.56,top:y+.013}]:[]});
    }
    for (const side of [-1,1]) {
      const rx=x+side*(ROAD-.05);
      const rail=boxObstacle(rx,s,.16,length,yaw),crashParts=[];
      for (const [height,thickness,tint] of [[.16,.24,'#beb1a1'],[.58,.095,'#50716a'],[.93,.11,'#e1cdaa']]) {
        add('concrete',rx,y+height,z,.15,thickness,length+.045,tint,yaw,pitch);
        crashParts.push({...boxObstacle(rx,s,.15,length+.045,yaw),pitch,
          bottom:y+height-thickness/2,top:y+height+thickness/2});
      }
      obstacles.push({...rail,bottom:Math.min(bridgeLift(a),bridgeLift(b))+.04,top:Math.max(bridgeLift(a),bridgeLift(b))+.99,
        crashParts});
      for (const shift of [-1.75,1.75]) {
        const at=s+shift, px=roadCenter(at)+side*(ROAD-.05);
        add('concrete',px,bridgeLift(at)+.47,start-at,.17,.92,.16,'#58776e');
        crashParts.push({...boxObstacle(px,at,.17,.16),bottom:bridgeLift(at)+.01,top:bridgeLift(at)+.93});
      }
    }
    if (offset%21===0) {
      add('concrete',x,y-.61,z,8.08,.46,.82,'#a99783',yaw);
      obstacles.push({...boxObstacle(x,s,8.08,.82,yaw),kind:'bridge-span',overhead:true,bottom:y-.84,top:y-.38});
      for (const side of [-1,1]) {
        add('round',x+side*2.65,(y-2.4)/2,z,.67,y+1.6,.67,'#9a9383');
        obstacles.push({x:x+side*2.65,distance:s,radius:.335,bottom:-2,top:y-.40});
      }
    }
  }

  const rnd=randomFor(index*3917+8301);
  for (let k=0;k<34;k++) {
    const s=start+2+rnd()*(CHUNK-4), t=lagoonStation(s);
    if (Math.abs(t)>57) continue;
    const width=35*Math.sqrt(1-(t/59)**2);
    const lateral=32+(k%3?1:-1)*(width-.6+rnd()*2.1);
    if (lateral<8 || (Math.abs(t)<23 && lateral<26)) continue;
    for (let j=0;j<4;j++) {
      const l=lateral+rnd()-.5, at=s+rnd()*1.8-.9;
      const ground=groundHeight(l,at);
      const y=Math.max(-.63,ground), h=.94+rnd()*.60, px=roadCenter(at)+l;
      add('grass',px,y,start-at,.55,h,.55,'#bdba76',rnd()*6.28);
      if (j===0) {
        add('round',px,y+h*.52,start-at,.049,h,.049,'#95834e');
        add('round',px,y+h,start-at,.088,.28,.088,'#674b38');
      }
    }
  }
  if (lagoonStation(start)===0) {
    const s=start+16, x=roadCenter(s)+38, z=start-s;
    // The keel sits 13 cm below the water. The floorboards stay above it.
    add('boatContact',x,WATER_LEVEL+.005,z,1.22,1,2.56,'#ffffff',.57);
    add('lagoonRowboat',x,WATER_LEVEL-.13,z,1.18,1.18,1.18,'#ffffff',.57);
  }
}
