import { CHUNK, randomFor, roadCenter } from './coastline.js';
import { surfaceHeightAt } from './road-surface.js';
import { parkedCarObstacle } from './collision.js';

export const carSize = {parkedSedan:[2.10,1.47,5.14], parkedWagon:[2.10,1.47,5.10]};
export const carPaint = ['#659c9b','#b86853','#527564','#dbba89','#849fad','#ddd0b5'];

export function parkCar(add,obstacles,start,model,x,s,yaw,color) {
  const [width,height,length]=carSize[model];
  const c=Math.cos(yaw), n=Math.sin(yaw);
  const tire=(side,along)=>surfaceHeightAt(x+side*c-along*n,s+side*n+along*c);
  const fl=tire(-.81,1.48), fr=tire(.81,1.48);
  const rl=tire(-.81,-1.48), rr=tire(.81,-1.48);
  const ground=(fl+fr+rl+rr)/4;
  const pitch=Math.atan2((fl+fr-rl-rr)/2,2.96);
  const roll=Math.atan2((fr+rr-fl-rl)/2,1.62);
  add('carShadow',x,ground+.014,start-s,width*1.30,1,length*1.10,'#ffffff',yaw,pitch,roll);
  add(model,x,ground,start-s,width,height,length,color,yaw,pitch,roll);
  obstacles.push({...parkedCarObstacle(x,s,width,length,yaw,model),model,ground,yaw,pitch,roll,top:ground+height});
}

function parkingRandom(index,rideSeed) {
  return randomFor(Math.imul(rideSeed,0x85ebca6b) ^ Math.imul(index,0x9e3779b1));
}

export function parkCinemaCars(index,rideSeed,cx,add,obstacles) {
  const rnd=parkingRandom(index,rideSeed);
  const spaces=[[17,35],[23.5,36],[30,34],[37,36],[18,54],[24.5,56],[31.5,54],[38,55]];
  const models=['parkedSedan','parkedWagon','parkedSedan','parkedWagon',
    rnd()<.5?'parkedSedan':'parkedWagon'];
  const paints=[...carPaint], start=index*CHUNK;
  for(const model of models) {
    const [dx,ds]=spaces.splice(Math.floor(rnd()*spaces.length),1)[0];
    const yaw=Math.atan2(dx-22,73-ds)*.63+(rnd()-.5)*.08;
    const color=paints.splice(Math.floor(rnd()*paints.length),1)[0];
    parkCar(add,obstacles,start,model,cx+dx,start+ds,yaw,color);
  }
}

export function parkStationCars(index,rideSeed,x,centers,add,obstacles) {
  const rnd=parkingRandom(index,rideSeed);
  const vacant=Math.floor(rnd()*centers.length);
  const models=['parkedSedan','parkedWagon',rnd()<.5?'parkedSedan':'parkedWagon'];
  const paints=[...carPaint];
  const draw=pool=>pool.splice(Math.floor(rnd()*pool.length),1)[0];
  for(const [bay,s] of centers.entries()) {
    if(bay===vacant)continue;
    const yaw=(rnd()<.5?0:Math.PI)+(rnd()-.5)*.075;
    parkCar(add,obstacles,index*CHUNK,draw(models),x+(rnd()-.5)*.24,
      s+(rnd()-.5)*.66,yaw,draw(paints));
  }
}

export function addHotelParking(index,fronts,add,reservations,obstacles) {
  const start=index*CHUNK, rnd=randomFor(34179+index*1398147);
  for (const {s:hotel,depth} of fronts) {
    if (rnd()<.29) continue;
    // The porch occupies the far half of the facade. Leave its approach open.
    const s=hotel-depth*(.26+.17*rnd());
    const x=roadCenter(s)+6.40+.45*rnd();
    const yaw=-Math.atan2(roadCenter(s+2)-roadCenter(s-2),4)+(rnd()-.5)*.10;
    const box={left:x-1.4,right:x+1.4,front:s-3,back:s+3};
    if (reservations.some(r=>box.left<=r.right && box.right>=r.left &&
        box.front<=r.back && box.back>=r.front)) continue;
    const model=rnd()<.55?'parkedSedan':'parkedWagon';
    parkCar(add,obstacles,start,model,x,s,yaw+(rnd()<.27?Math.PI:0),carPaint[Math.floor(rnd()*carPaint.length)]);
    reservations.push(box);
  }
}
