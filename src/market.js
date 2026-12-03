import * as T from 'three';
import { CHUNK, roadCenter, randomFor } from './coastline.js';
import { boxObstacle } from './collision.js';
import { propWalkParts } from './prop-surfaces.js';
import {browse,wait} from './town/resident-routes.js';
import { parkCar, carPaint } from './parking.js';

// The facade faces the highway. Local u follows the highway, v points inland.
export function addMarket(index,add,reservations,obstacles,seed,modelHeight=()=>undefined) {
  const start=index*CHUNK, s=start+44, x=roadCenter(s)+32, floor=.055;
  const yaw=Math.PI/2, tileY=.084;
  reservations.push({left:x-29,right:x+12,front:start+5,back:start+77});
  const put=(key,u,v,y,sx,sy,sz,hue,angle=0)=>
    add(key,x+v,y,start-s-u,sx,sy,sz,hue,yaw+angle);
  function solid(u,v,w,d,angle=0,walkTop,walkParts){
    const obstacle={...boxObstacle(x+v,s+u,w,d,yaw+angle,walkTop),kind:'fixture',walkParts};
    obstacles.push(obstacle);
    return obstacle;
  }
  function fixture(key,u,v,w,d,angle=0,offsetU=0,offsetV=0,baseY=tileY){
    put(key,u,v,baseY,1,1,1,'#ffffff',angle);
    const c=Math.cos(angle),n=Math.sin(angle);
    const height=modelHeight(key);
    const obstacle=solid(u+c*offsetU+n*offsetV,v-n*offsetU+c*offsetV,w,d,angle,
      height===undefined ? undefined : baseY+height,propWalkParts(key,x+v,s+u,baseY,yaw+angle));
    if(key==='marketCart' || key==='marketNested'){
      // Both trolley models have a 1.018 m handle when no model bounds are supplied.
      obstacle.top=obstacle.walkTop ?? baseY+1.018;
    }
  }
  put('marketHall',0,0,floor-1.21,1.28,1,1.30,'#ffffff');
  // The original central double doors open onto a level, two-metre passage.
  for(const side of [-1,1]){
    solid(side*6.28,-5.89,10.42,.44);
    solid(side*11.31,-1.56,.44,9.10);
  }
  solid(0,2.77,22.9,.44);
  // Raised platform at the rear of the former station and its canopy columns.
  for(const u of [-7.5,-2.5,2.5,7.5])solid(u*1.28,6.5,.23,.23);
  put('concrete',0,-7.17,.055,4.6,.045,2.90,'#c9b9a2');
  put('concrete',0,-6.82,.087,1.94,.014,.92,'#9e8c6e');
  put('concrete',0,-6.82,.101,1.88,.014,.86,'#56483b');
  put('marketSign',0,-6.18,3.02,5.70,1.04,1,'#ffffff',Math.PI);
  const roadX=roadCenter(start+12)+8;
  add('concrete',roadX,1.01,-12,.18,2.02,.18,'#536c68');
  obstacles.push({...boxObstacle(roadX,start+12,.18,.18),kind:'fixture',top:2.02});
  add('concrete',roadX,2.72,-12,3.65,1.50,.14,'#e1ca9f');
  add('marketSign',roadX,2.72,-11.92,3.55,1.39,1,'#ffffff');
  add('marketSign',roadX,2.72,-12.08,3.55,1.39,1,'#ffffff',Math.PI);

  const rnd=randomFor(index*7297+seed);
  const bays=[-13,-9.55,10,13.45];
  for(const u of [-14.7,-11.25,-7.85,8.3,11.75,15.15]){
    put('concrete',u,-13.8,.056,.075,.009,5.50,'#d7cba7');
  }
  for(const [i,model] of ['parkedSedan','parkedWagon'].entries()){
    const u=bays[2*i+(rnd()<.5?0:1)];
    parkCar(add,obstacles,start,model,x-13.8,s+u,(i===0?1:-1)*yaw,carPaint[Math.floor(rnd()*carPaint.length)]);
  }
  fixture('marketCart',-7.1,-11.6-rnd()*.55,.52,1.05,.40+.45*rnd(),0,0,floor);
  fixture('marketCart',12.4+rnd()*.75,-16.9,.52,1.05,-.65+.36*rnd(),0,0,floor);

  fixture('marketNested',-2.48,-4.88,.52,2.12,yaw);
  fixture('marketBaskets',1.47,-4.90,.46,.39);
  fixture('marketTill',3.25,-2.64,3.50,1.72,Math.PI,0,-.49);
  fixture('marketGalleryBench',4.61,-5.36,1.60,.46);
  // Two short merchandise racks fit the brick piers either side of the small rear window.
  for(const u of [1.90,4.48]){
    put('marketShelf',u,2.16,tileY,.51,.66,.60,'#ffffff',Math.PI);
    solid(u,2.16,2.54*.51,1.03*.60,Math.PI);
  }
  const chilled=rnd()<.5?['marketFridge','marketDairy']:['marketDairy','marketFridge'];
  fixture(chilled[0],-7.8,1.98,3.76,1.02,Math.PI);
  fixture(chilled[1],-3.35,1.98,3.76,1.02,Math.PI);
  const aisleAngle=rnd()<.5?0:Math.PI/2;
  for(const u of [-7.45,-3.32])fixture('marketShelf',u,-1.64+(rnd()-.5)*.32,2.54,1.03,aisleAngle);
  // Both ends meet brick between the shopfront windows and the rear glazing.
  const partitionU=7.30;
  for(const [v,length] of [[-4.02,3.44],[1.31,2.52]]){
    solid(partitionU,v,.18,length);
    // Stack the trim and panelling so the visible end faces meet edge to edge.
    put('marketPartition',partitionU,v,.55,.16,1.00,length,'#597971');
    put('marketPartition',partitionU,v,1.09,.18,.08,length,'#af8064');
    put('marketPartition',partitionU,v,2.26,.14,2.26,length,'#d4c3a8');
  }
  const counterU=partitionU+.52, counterV=-4.85;
  fixture('marketCoffeeCounter',counterU,counterV,1.20,.77,yaw);
  // The machine's feet are centred under its boiler, with the handles facing the aisle.
  put('marketEspresso',counterU-.10,counterV,tileY+.956,1,1,1,'#ffffff',yaw);
  fixture('marketSideboard',10.33,2.18,1.22,.554,Math.PI,0,.027);
  for(const [v,chairOffset,chairAngle] of [[-3.62,.10,-.19],[-.45,-.08,.26]]){
    fixture('marketBench',10.60,v,1.42,.58,-yaw);
    fixture('marketTable',9.64,v,.60,.60);
    fixture('marketChair',8.97,v+chairOffset,.484,.48,yaw+chairAngle);
  }
  put('marketFloor',0,-1.56,tileY,22.35,1,8.34,'#ffffff');
  put('marketLight',0,-1.56,3.43,22.35,.09,8.34,'#ad9f8f');
  for(const u of [-7.6,-2.5,3.0,8.8]){
    put('marketLight',u,-1.60,3.35,1.60,.085,.30,'#ffe7b8');
  }
  return {
    population:{
      routes:[wait(3,x-.91,start-s-2.90,-yaw,tileY,'counter'),browse(2,x+.42,start-s+6.6,start-s+8.05,tileY)],
      canStep:(px,ps)=>px>x-5.62 && px<x+2.42 && Math.abs(ps-s)<10.96,
    },
    kind:'market',entry:{x:x-13,s},door:{x:x-5.55,s},
    parking:{left:x-20,right:x-6.15,front:s-23,back:s+23},
    interior:{left:x-7.10,right:x+3,front:s-11.6,back:s+11.6},
  };
}

export function marketSignMaterial(){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=236;
  const g=canvas.getContext('2d');
  g.fillStyle='#16463f';g.fillRect(0,0,768,236);
  g.strokeStyle='#eedcb3';g.lineWidth=5;g.strokeRect(12,12,744,212);
  g.fillStyle='#e59366';g.fillRect(26,28,716,5);
  g.textAlign='center';g.fillStyle='#fff0c9';g.font='italic bold 118px Georgia';g.fillText('БРИЗ',384,149);
  g.fillStyle='#f3c58c';g.font='bold 33px Arial';g.fillText('П Р О Д У К Т Ы',384,202);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map:texture});
}


export function marketFloorMaterial(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const g=canvas.getContext('2d');
  g.fillStyle='#928675';
  g.fillRect(0,0,128,128);
  const stone=['#c6bfac','#c0b7a4','#beb7a5','#cac2ae'];
  for(let i=0;i<4;i++){
    g.fillStyle=stone[i];
    g.fillRect((i%2)*64+1,Math.floor(i/2)*64+1,63,63);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(17,6);
  return new T.MeshStandardMaterial({map,roughness:.89});
}
