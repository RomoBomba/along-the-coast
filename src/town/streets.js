import * as T from 'three';
import {boxObstacle} from '../collision.js';
import {box,slab,label,compact,pi,half} from './render.js';
import {hotel,cinema} from './deco.js';
import {streetLife} from './street-life.js';
import {makeTrunk,palmObstacle,barkTexture,trunkX,trunkZ,frondGeometry} from '../vegetation.js';
import {avenues,streets,islands,pavementOutline,addWheelFootprints,policeStation,addPoliceStationFootprints,depot,fireBays,motel} from './layout.js';
import {coastalGrove} from './grove.js';
import {residence} from './houses.js';
const curbs=new T.MeshStandardMaterial({color:'#d7bfa0',roughness:.92});
function paving(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  g.fillStyle='#bcae9b';g.fillRect(0,0,256,256);
  for(let j=0;j<8;j++)for(let i=-1;i<=4;i++){
    const k=(i+1+7*j)%5;g.fillStyle=['#dfcebb','#dcccb9','#e2d1bf','#e4d3c1','#d9c9b7'][k];
    g.fillRect(i*64+(j%2)*32+1,j*32+1,63,31);
  }
  const map=new T.CanvasTexture(c);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return new T.MeshStandardMaterial({map,roughness:1});
}
function palms(scene,city,points,trackCityBatch){
  const trunk=makeTrunk(), leaf=frondGeometry(),wood=new T.MeshLambertMaterial({map:barkTexture(),color:'#e5cba8'});
  const green=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,color:'#d9e7bd'});
  const cells=new Map();
  for(const p of points){const key=Math.floor(p[0]/65)+','+Math.floor(p[1]/65);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(p);}
  const o=new T.Object3D();
  for(const pts of cells.values()){
    const trunks=new T.InstancedMesh(trunk,wood,pts.length),leaves=new T.InstancedMesh(leaf,green,pts.length*10);
    for(const [i,[x,z,h]] of pts.entries()){
      const yaw=x*.63+z*.16,w=h*.044+.66;
      const px=x+w*(trunkX(1)*Math.cos(yaw)+trunkZ(1)*Math.sin(yaw)),pz=z+w*(trunkZ(1)*Math.cos(yaw)-trunkX(1)*Math.sin(yaw));
      o.position.set(x,.12,z);o.scale.set(w,h,w);o.rotation.set(0,yaw,0);o.updateMatrix();trunks.setMatrixAt(i,o.matrix);
      city.solids.push(palmObstacle(x,-z,.12,w,h,yaw));
      for(let j=0;j<10;j++){const a=2.15+h*.15+(j%3)*.18;o.position.set(px,h+.09,pz);o.scale.set(a,a*.8,a);
        o.rotation.set((j%3)*.07,yaw+j*2.399,j<3?.37:-.18,'YXZ');o.updateMatrix();leaves.setMatrixAt(i*10+j,o.matrix);}
    }
    trunks.castShadow=leaves.castShadow=true;scene.add(trunks,leaves);
    trackCityBatch(trunks);
    trackCityBatch(leaves);
  }
}
// A kerb follows the same outline as the paving, including the returns into each forecourt.
function island(scene,layout,pavers){
  const shape=new T.Shape(pavementOutline(layout).map(([x,z])=>new T.Vector2(x,-z)));
  const geo=new T.ExtrudeGeometry(shape,{bevelEnabled:false,depth:.15}).rotateX(-half);
  const pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)/4,pos.getZ(i)/4);
  const m=new T.Mesh(geo,[pavers,curbs]);m.receiveShadow=true;scene.add(m);
}

function districtGround(scene){
  const pavers=paving();
  for(const layout of islands)island(scene,layout,pavers);
  const first=streets[0],last=streets.at(-1);
  const marks=new T.Group(),paint='#e4d8b9';
  for(const x of avenues.slice(1))for(let z=first;z<=last;z+=6){
    if(streets.some(t=>Math.abs(z-t)<9))continue;
    box(marks,x,.014,z,.105,.016,2.75,'#d8ac64');
  }
  for(const z of streets){
    for(let x=12;x<avenues[1]-8;x+=6)box(marks,x,.014,z,2.65,.015,.10,paint);
    for(const x of avenues){
      const inward=x===0?1:-1;
      for(let j=-3;j<=3;j++)box(marks,x+inward*7.7,.022,z+j*1.19,2.15,.012,.48,paint);
      for(const dir of [-1,1])if(x!==0&&((dir>0&&z<last)||(dir<0&&z>first)))
        for(let j=-3;j<=3;j++)box(marks,x+j*1.19,.022,z+dir*7.7,.49,.012,2.18,paint);
    }
  }
  scene.add(compact(marks));
}

export function makeStreets(scene,city,renderer,art,parkVehicle,trackCityBatch){
  districtGround(scene);const P=(...a)=>city.place(...a),props=new T.Group(),trees=[];
  function old(key,x,z,angle=0,y=.15){const m=new T.Mesh(art[key].geometry,art.material);m.position.set(x,y,z);m.rotation.y=angle;m.castShadow=m.receiveShadow=true;scene.add(m);
    for(const b of art[key].solids){city.block(x+b.x*Math.cos(angle)+b.z*Math.sin(angle),z-b.x*Math.sin(angle)+b.z*Math.cos(angle),b.w,b.d,angle+(b.yaw||0),b.walkTop===undefined ? undefined : y+b.walkTop);}}
  old('cafe',14.8,55,-half);old('court',34,-92,half);old('court',54,11,-half);  // From north to south along the promenade.
  addWheelFootprints((...args)=>city.block(...args));
  P('hot-dog-cart',9.8,-94,.1);P('waste-bin',8.4,-90);P('telephone-booth',33.7,-110,half);
  P('roadside-motel',motel.x,motel.z,motel.angle,motel.scale,motel.base);
  const sign=new T.Group();sign.position.set(motel.x,motel.base,motel.z);sign.rotation.y=motel.angle;sign.scale.setScalar(motel.scale);props.add(sign);
  for(const side of [-1,1]){
    const a=side===1?0:pi;
    label(sign,'Лагуна',-17.07,8.68,6.97+side*.408,4.23,2.40,{bg:'#206369',ink:'#ffdfa1',font:'italic bold 80px Georgia',yaw:a});
    label(sign,'М О Т Е Л Ь',-17.07,6.48,6.97+side*.274,3.26,.81,{bg:'#f4d8b1',ink:'#994a45',font:'bold 62px sans-serif',yaw:a,lines:false});
  }
  for(const zz of [-68,-64.4,-60.8,-57.2,-53.6,-50]){
    box(props,15.4,.019,zz,5.95,.015,.095,'#e4d3aa');
    box(props,17.97,.09,zz+1.75,.23,.15,1.55,'#c4b8a3');
    city.walkOnly.push(boxObstacle(17.97,-zz-1.75,.23,1.55,0,.165));
  }
  hotel(scene,city,17,-6,-half);
  P('corner-shop-block',31.2,-17.9,half,.70);
  residence(scene,city,31.7,1.4,half,{bays:3,floors:2,tone:'mint',shop:'ЦВЕТЫ'});
  P('roadside-diner',17,37,-half,.94);
  residence(scene,city,31.0,35.0,half,{bays:4,floors:2,tone:'butter',shop:'БАКАЛЕЯ',arcade:false});
  P('korean-villa-block',31,52.4,half,.91);
  residence(scene,city,13,84.7,-half,{bays:4,floors:2,tone:'coral',shop:'ПЕКАРНЯ'});
  old('court',13,99,-half);

  // The station has two marked bus bays and a passenger island directly on the return lane.
  for(const bx of [26,31.6]){
    parkVehicle('city-bus',bx,88,pi,.014,bx===26?0:1);
    for(const dx of [-1.97,1.97])box(props,bx+dx,.018,88,.10,.01,16.7,'#ead49e');
  }
  P('glass-bus-shelter',37.45,88.8,half,1,.15);P('newsstand-kiosk',31.3,73.2,pi);
  P('drink-vending-machine-white',34,73.5,half);P('waste-bin',37.3,83.9,half);
  P('glass-bus-shelter',7.8,55,-half);P('waste-bin',8,51,-half);
  for(const [x,z,yaw] of [[8.1,58.4,-half],[37.6,92.4,half]]){
    const marker=new T.Group();marker.position.set(x,0,z);marker.rotation.y=yaw;props.add(marker);
    box(marker,0,1.53,0,.09,2.86,.09,'#386366');box(marker,0,2.76,0,.95,.67,.12,'#245556');
    label(marker,'04',0,2.76,.073,.89,.61,{bg:'#245556',ink:'#ffe49d',font:'bold 70px sans-serif'});
  }

  // Landward frontages share the same pavement. Walls and planted courts close the few gaps.
  residence(scene,city,58,-114,-half,{bays:3,floors:1,tone:'butter',shop:'МАСТЕРСКАЯ',arcade:false});
  P('corner-shop-block',60,-94,-half,.88);
  P('police-station',policeStation.x,policeStation.z,policeStation.angle,policeStation.scale,.15,{solid:false});
  addPoliceStationFootprints((...args)=>city.block(...args));
  parkVehicle('police-car',52.5,-62,-half,.015,3);parkVehicle('police-car',52.5,-56.5,-half,.015,5);
  P('korean-villa-block',59.4,-34.1,-half,.9);
  cinema(scene,city,61,-6,-half);
  // Extend the model's concrete apron to the kerb under the front axles.
  box(props,51.48,.014,36.31,4.35,.010,14.18,'#9f9a91');
  P('fire-station',depot.x,depot.z,-half,depot.scale,.022);
  for(const [i,z] of fireBays.entries())parkVehicle('fire-engine',depot.truckX,z,-half,.024,2+i);
  residence(scene,city,58,66,-half,{bays:3,floors:2,tone:'coral',shop:'АТЕЛЬЕ',arcade:false});
  residence(scene,city,59.8,84.2,-half,{bays:5,floors:2,tone:'mint',shop:'САДОВАЯ'});
  residence(scene,city,58,103.8,-half,{bays:4,floors:1,tone:'butter',shop:'ПОЧТА'});
  old('court',58,-76,-half);old('court',60,19.2,-half);
  for(const [x,z,a] of [[7.9,31,-half],[37.6,5.0,half],[51,-19,-half],[54,74,-half],[37,97,half],[35.9,55.9,half]])
    P('step-through-shopping-bicycle',x,z,a,1,.16,{range:65});
  P('a-frame-chalkboard-sign',10.4,44,-half);P('a-frame-chalkboard-sign',52,3.8,-half);
  P('drink-vending-machine-blue',11.8,46.5,-half);
  for(const [x,z,a] of [[6.5,10,.1],[6.5,24,.1],[37.1,10,pi],[37.1,-25,pi],[50.7,-25,.1]])
    P('pedestrian-guardrail-corner',x,z,a,1,.15,{range:75});
  for(const z of [-107,-73,-22,45,72,103])P('city-street-lamp',6.9,z,-half,.82,.15,{range:123});
  for(const z of [-111,-75,-26,11,57,96])P('city-street-lamp',50.6,z,-half,.79,.15,{range:123});
  for(const z of [-97,-73,-40,-24,9,29,60,72,102])trees.push([8.1,z,6.7+Math.abs(Math.cos(z))*1.7]);
  for(const z of [-114,-85,-76,-41,-23,8,25,57,74,97,111])trees.push([51.6,z,6.9+Math.abs(Math.sin(z))*1.7]);
  for(const [x,z] of [[33,-103],[36,-41],[36,24],[36,59],[24,100],[68,-77],[66,16],[68,57],[67,96]])
    P('acacia',x,z,.2,.68,.15);
  for(const [x,z] of [[10,5.6],[10,-18],[52,-79],[36,-88],[52,11],[51,101]]){
    city.walkOnly.push(boxObstacle(x,-z,2.48,1.33,0,.40));
    slab(props,x,.15,z,2.5,1.36,.25,.40,'#c9a489');P('flowers',x,z,.58,.74,.40,{solid:false,range:70});
  }
  for(const [x,z] of [[10,48],[9,-19],[19,58],[33,-86],[54,-72],[52,24]])P('banana',x,z,x,.75,.16,{range:85});
  // A planted garden boundary behind the last houses, then rolling coastal scrub.
  for(const [a,b] of [[-125,-84],[-78,115]]){
    box(props,75,.65,(a+b)/2,.36,1.45,b-a,'#c9b995');city.block(75,(a+b)/2,.36,b-a,0,.65+1.45/2);
  }
  const grove=[];
  for(let z=-120.5;z<=113;z+=9.5){
    if(Math.abs(z+81)>18)grove.push([79+1.4*Math.sin(z*.16),z,z*.17,.71+.17*Math.cos(z),-.025]);
  }
  coastalGrove(renderer,scene,city.models.acacia,grove);
  streetLife(scene,city);palms(scene,city,trees,trackCityBatch);scene.add(compact(props));
}
