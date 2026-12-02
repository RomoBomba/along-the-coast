import * as T from 'three';
import { CHUNK, WATER_LEVEL, detourAt, roadCenter, shoreOffset, randomFor } from './coastline.js';
import { addLagoon } from './lagoon.js';
import { addCinema, cinemaMeshes } from './cinema.js';

import { addStation, addRescueBeach, coastalStopMeshes } from './coastal-stops.js';

export function landmarkMeshes(stone,clock={value:0}) {
  const paint=new T.MeshLambertMaterial({side:T.DoubleSide});
  const contact=new T.CircleGeometry(1,24).rotateX(-Math.PI/2);
  const opacity=[];
  for (let i=0;i<contact.getAttribute('position').count;i++) opacity.push(1,1,1,i===0?.59:0);
  contact.setAttribute('color',new T.Float32BufferAttribute(opacity,4));
  const waterShade=new T.MeshBasicMaterial({color:'#263b3c',vertexColors:true,transparent:true,depthWrite:false});
  return {
    ...cinemaMeshes(clock),...coastalStopMeshes(),
    boatContact:[contact,waterShade,false],
    round:[new T.CylinderGeometry(.5,.5,1,16),paint,true],
    reef:[stone[0],stone[1],true],
  };
}

export function addLandmark(index,area,add,solidBox,reservations,obstacles,rideSeed=0) {
  if (area.kind==='station') return addStation(index,add,reservations,obstacles,rideSeed);
  if (area.kind==='rescue') return addRescueBeach(index,add,reservations,obstacles);
  if (area.kind==='lagoon') return addLagoon(index,add,reservations,obstacles);
  if (area.kind==='cinema') return addCinema(index,add,solidBox,reservations,obstacles,rideSeed);
  const start=index*CHUNK;
  const rnd=randomFor(17421+index*7591);
  const shore=s=>roadCenter(s)+shoreOffset(s);
  if(area.kind==='marina'){
    const s=start+37, z=start-s, land=shore(s)+4.2;
    reservations.push({left:land-3,right:land+2,front:s-5,back:s+5});
    // One central finger pier per section, with the landward edge matching its collision box.
    solidBox('concrete',land-10,.32,z,20,.25,1.85,'#98734d');
    for(let n=0;n<15;n++)add('concrete',land-.5-n*1.30,.451,z,.045,.016,1.83,'#765939');
    for(let n=0;n<4;n++)for(const side of [-1,1]){
      add('round',land-1-n*5.4,.13,z+side*.84,.22,1.65,.22,'#796448');
      add('round',land-1-n*5.4,.97,z+side*.84,.23,.12,.23,'#e9d8ae');
    }
    function yacht(x, boatZ, scale, yaw, rig) {
      add('boatContact',x,WATER_LEVEL+.005,boatZ,2.65*scale,1,7.65*scale,'#ffffff',yaw);
      for (const key of ['yachtBody',rig]) {
        add(key,x,WATER_LEVEL,boatZ,scale,scale,scale,'#ffffff',yaw);
      }
    }
    // The two moored hulls lie parallel to the pier. Allow for its piles and half the beam.
    for (const side of [-1,1]) {
      const scale=.66+rnd()*.09;
      yacht(land-13-rnd(),z+side*(1.25+2.1*scale),scale,side*Math.PI/2,'yachtFurled');
    }
    for (const side of [-1,1]) {
      const along=s+side*(19+rnd()*7);
      const yaw=(side>0?Math.PI:0)+side*(.38+rnd()*.55);
      yacht(shore(along)-23-rnd()*11,start-along,.68+rnd()*.15,yaw,'yachtSet');
    }
    return;
  }

  // Interlocking rock shelves project into the water; the riding corridor stays open.
  if(area.kind!=='cape')return;
  for(let i=0;i<31;i++){
    const s=start+2+rnd()*80;
    const head=area.part===area.anchor;
    const x=shore(s)-(head?5:2)-rnd()*(head?13:8);
    const size=2+rnd()*4.5;
    const section=detourAt(s);
    if(section?.route.kind==='lighthouse' && Math.abs(section.u-.5)<.2 &&
        x+size*1.6>roadCenter(s)-42)continue;
    add('reef',x,-.65+rnd()*.6,start-s,size*1.55,size*(head?.62:.45),size,
      ['#ae9280','#937d70','#aa9580','#947e72'][i%4],rnd()*6.28);
  }
}
