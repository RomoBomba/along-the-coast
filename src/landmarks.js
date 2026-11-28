import * as T from 'three';
import { CHUNK, roadCenter, shoreOffset, randomFor } from './coastline.js';
import { addLagoon } from './lagoon.js';
import { addCinema, cinemaMeshes } from './cinema.js';

import { addStation, addRescueBeach, coastalStopMeshes } from './coastal-stops.js';

function hullGeometry() {
  const positions=[], indices=[];
  // Sections from the transom to the pointed bow; the deck closes the hull.
  for(const [z,width,sheer] of [[.5,.28,.10],[.32,.45,.05],[0,.5,.04],[-.30,.38,.07],[-.52,.012,.18]]){
    for(const [x,y] of [[-width,.40+sheer],[-width*.85,-.05],[-width*.28,-.45],[width*.28,-.45],[width*.85,-.05],[width,.40+sheer]])
      positions.push(x,y,z);
  }
  for(let r=0;r<4;r++)for(let j=0;j<6;j++){
    const a=r*6+j,b=r*6+(j+1)%6;
    indices.push(a,b,b+6,a,b+6,a+6);
  }
  for(let j=1;j<5;j++)indices.push(0,j+1,j,24,24+j,25+j);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
  return g;
}

function sailGeometry(jib) {
  const positions=[],idx=[];
  const sign=jib?-1:1,rows=8;
  for(let i=0;i<=rows;i++){
    const t=i/rows;
    const foot=1-t;
    for(let j=0;j<=4;j++){
      const v=j/4;
      positions.push(.11*Math.sin(Math.PI*v)*foot,t+.09*v*foot,sign*v*foot);
    }
  }
  for(let i=0;i<rows;i++)for(let j=0;j<4;j++){const a=i*5+j;idx.push(a,a+1,a+5,a+1,a+6,a+5);}
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(idx);g.computeVertexNormals();
  return g;
}

export function landmarkMeshes(stone,clock={value:0}) {
  const paint=new T.MeshLambertMaterial({side:T.DoubleSide});
  const contact=new T.CircleGeometry(1,24).rotateX(-Math.PI/2);
  const opacity=[];
  for (let i=0;i<contact.getAttribute('position').count;i++) opacity.push(1,1,1,i===0?.59:0);
  contact.setAttribute('color',new T.Float32BufferAttribute(opacity,4));
  const waterShade=new T.MeshBasicMaterial({color:'#263b3c',vertexColors:true,transparent:true,depthWrite:false});
  const lamp=new T.MeshBasicMaterial({color:0xffdf99});
  return {
    ...cinemaMeshes(clock),...coastalStopMeshes(),
    boatContact:[contact,waterShade,false],
    hull:[hullGeometry(),paint,true],
    sail:[sailGeometry(false),paint,false],jib:[sailGeometry(true),paint,false],
    round:[new T.CylinderGeometry(.5,.5,1,16),paint,true],
    taper:[new T.CylinderGeometry(.44,.50,1,20),paint,true],
    roof:[new T.ConeGeometry(.5,1,16),paint,true],
    beacon:[new T.SphereGeometry(.5,12,8),lamp,false],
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
    const colors=['#487679','#a45d43','#3c5365','#d2ba86'];
    for(let i=0;i<4;i++){
      const along=s+[-19,-7,7,22][i];
      const x=shore(along)-(i%2?11:19)-rnd()*2.1;
      const boatZ=start-along, size=.85+.32*rnd(),yaw=(rnd()-.5)*.38;
      const c=Math.cos(yaw),sn=Math.sin(yaw);
      const part=(key,ox,y,oz,w,h,l,col)=>add(key,x+(ox*c+oz*sn)*size,-.23+y*size,boatZ+(-ox*sn+oz*c)*size,w*size,h*size,l*size,col,yaw);
      part('hull',0,.29,0,2.5,.99,8.2,colors[((i+index)%4+4)%4]);
      part('hull',0,.67,0,2.45,.23,8.12,'#ede2c4');
      part('concrete',0,1.00,.20,1.49,.53,2.15,'#ebd8b8');
      part('panes',0,1.07,.17,1.51,.20,1.64,'#3f5b62');
      part('round',0,5.6,-.55,.095,9.9,.095,'#c6bfa3');
      part('concrete',0,1.86,1.0,.11,.11,3.2,'#9f8260');
      if(i!==1){
        part('sail',0,1.9,-.53,2.4,8.05,3.13,i%2?'#edd8af':'#f7ead1');
        part('jib',0,1.48,-.66,1.5,6.78,2.88,i===2?'#c37957':'#e4d2ac');
      }
    }
    return;
  }

  const baseS=start+42;
  // Interlocking rock shelves project into the water; the riding corridor stays open.
  for(let i=0;i<31;i++){
    const s=start+2+rnd()*80;
    const head=area.part===area.anchor;
    const x=shore(s)-(head?5:2)-rnd()*(head?13:8);
    const size=2+rnd()*4.5;
    add('reef',x,-.65+rnd()*.6,start-s,size*1.55,size*(head?.62:.45),size,
      ['#ae9280','#937d70','#aa9580','#947e72'][i%4],rnd()*6.28);
  }
  if(area.part!==area.anchor)return;
  const x=shore(baseS)-5.5,z=start-baseS;
  obstacles.push({x,distance:baseS,radius:3.15});
  add('reef',x,-.64,z,10.2,4.6,8.6,'#a3917f',.45);
  add('round',x,1.62,z,6.3,.95,6.3,'#a7967f');
  let base=2.05;
  for(let i=0;i<4;i++){
    const diameter=4.4*Math.pow(.88,i);
    add('taper',x,base+2.32,z,diameter,4.64,diameter,i%2?'#ab5443':'#f1dfb9');
    base+=4.64;
  }
  add('round',x,base+.15,z,4.0,.4,4.0,'#46534c');
  add('round',x,base+.71,z,3.92,.09,3.92,'#5d6257');
  for(let n=0;n<12;n++){
    const angle=n*Math.PI/6;
    add('round',x+1.88*Math.cos(angle),base+.49,z+1.88*Math.sin(angle),.055,.65,.055,'#48524b');
    if(n%2===0)add('round',x+1.11*Math.cos(angle),base+1.29,z+1.11*Math.sin(angle),.11,1.89,.11,'#445653');
  }
  add('beacon',x,base+1.24,z,1.38,1.75,1.38,'#ffdf99');
  add('roof',x,base+2.73,z,3.57,1.42,3.57,'#815146');
  add('round',x,base+3.65,z,.14,.93,.14,'#5c584d');
  for(let i=0;i<3;i++)add('panes',x+1.94-i*.22,5+i*4.9,z,.18,1.16,.58,'#415050');
}
