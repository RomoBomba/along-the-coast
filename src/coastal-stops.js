import * as T from 'three';
import { CHUNK, WATER_LEVEL, roadCenter, shoreOffset } from './coastline.js';
import { surfaceHeightAt } from './road-surface.js';
import { boxObstacle } from './collision.js';
import {wait} from './town/resident-routes.js';
import { parkStationCars } from './parking.js';

function pumpRoof() {
  // A shallow butterfly roof with raised eaves and a continuous enamel fascia.
  const profile=new T.Shape();
  profile.moveTo(-4.5,.63);profile.lineTo(0,.04);profile.lineTo(4.5,.63);
  profile.lineTo(4.5,.34);profile.lineTo(0,-.22);profile.lineTo(-4.5,.34);profile.closePath();
  return new T.ExtrudeGeometry(profile,{depth:12.8,bevelEnabled:false}).translate(0,0,-6.4);
}

function stationSign() {
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const g=c.getContext('2d');
  g.fillStyle='#193f42';g.fillRect(0,0,512,256);
  g.strokeStyle='#f1cb91';g.lineWidth=6;g.strokeRect(10,10,492,236);
  g.fillStyle='#f5dba7';g.textAlign='center';
  g.font='bold 22px Arial';g.fillText('Б Е Н З И Н',256,56);
  g.font='italic bold 96px Georgia';g.fillText('Волна',251,151);
  for(let i=0;i<2;i++){
    g.strokeStyle=i?'#e68e67':'#f3ce96';g.lineWidth=i?4:7;
    g.beginPath();g.moveTo(93,192+i*13);
    g.bezierCurveTo(165,160+i*13,227,221+i*13,305,190+i*13);
    g.quadraticCurveTo(364,165+i*13,421,184+i*13);g.stroke();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map});
}

export function coastalStopMeshes() {
  return {
    pumpRoof:[pumpRoof(),new T.MeshLambertMaterial(),true],
    stationSign:[new T.PlaneGeometry(),stationSign(),false],
  };
}

function fixture(obstacles,x,s,width,length,yaw=0,top) {
  obstacles.push({...boxObstacle(x,s,width,length,yaw),kind:'fixture',top});
}

export function addStation(index,add,reservations,obstacles,rideSeed) {
  const start=index*CHUNK,center=roadCenter(start+40),x=center+14.9,s=start+38;
  const ground=surfaceHeightAt(x,s);
  reservations.push({left:center+3,right:center+28,front:start+3,back:start+81});
  add('pumpRoof',x,ground+3.9,-38,1,1,1,'#e8d7b5');
  obstacles.push({...boxObstacle(x,s,9,12.8),overhead:true,bottom:ground+3.68,top:ground+4.53});
  // Only the pump bodies and the slim supports touch a passing motorcycle.
  for(const side of [-1,1]) {
    add('concrete',x+side*4.5,ground+4.40,-38,.085,.16,12.85,'#bf5844');
    const postS=s+side*5.2;
    add('round',x,ground+1.88,start-postS,.22,3.76,.22,'#477876');
    fixture(obstacles,x,postS,.22,.22,0,ground+3.76);
    const pumpS=s+side*2.65;
    add('pump',x,ground,start-pumpS,1.18,1.18,1.18,'#ffffff',-Math.PI/2);
    fixture(obstacles,x-.028,pumpS-.085,.56,.81,0,ground+1.93*1.18);
    add('boatContact',x,ground+.016,start-pumpS,.61,1,.67,'#ffffff');
    add('concrete',x+side*2.28,ground+3.95,-38,.20,.10,4.1,'#ecddbc');
  }
  for(const shift of [-3.65,3.65]) {
    add('concrete',x+shift,ground+.012,-38,.07,.014,11.6,'#d1b483');
  }
  const boothX=center+22.8,boothS=start+62,angle=-1.12,scale=1.3;
  add('gasKiosk',boothX,ground,start-boothS,scale,scale,scale,'#ffffff',angle);
  fixture(obstacles,boothX,boothS,4.15,3.15,angle,ground+3*1.3);

  // Parallel bays let the bike pull in with its normal steering radius.
  const bayX=center+21.9, spacing=10.0, first=18;
  for(let i=0;i<=4;i++) {
    const edge=first+(i-.5)*spacing;
    add('concrete',bayX,ground+.012,-edge,3.30,.014,.09,'#e4d2b0');
  }
  add('concrete',bayX+1.62,ground+.012,-first-1.5*spacing,.08,.014,4*spacing,'#e4d2b0');
  const centers=Array.from({length:4},(_,bay)=>start+first+bay*spacing);
  parkStationCars(index,rideSeed,bayX,centers,add,obstacles);

  const signX=center+16.9,signS=start+13,signY=surfaceHeightAt(signX,signS),yaw=-.43;
  add('round',signX,signY+1.86,start-signS,.24,3.72,.24,'#517b76');
  fixture(obstacles,signX,signS,.24,.24,0,signY+3.72);
  obstacles.push({...boxObstacle(signX,signS,4.02,.18,yaw),overhead:true,bottom:signY+3.64,top:signY+5.66});
  add('concrete',signX,signY+4.65,start-signS,4.02,2.02,.18,'#b68e67',yaw);
  for(const side of [-1,1]) {
    add('stationSign',signX+side*.096*Math.sin(yaw),signY+4.65,start-signS+side*.096*Math.cos(yaw),
      3.98,1.98,1,'#ffffff',side===1?yaw:yaw+Math.PI);
  }
  // The service window faces local +Z. Leave the middle pane free for the player.
  function byWindow(face,u,v,turn,floorY,gesture){
    return wait(face,boothX+scale*(u*Math.cos(angle)+v*Math.sin(angle)),
      start-boothS+scale*(v*Math.cos(angle)-u*Math.sin(angle)),angle+turn,floorY,gesture);
  }
  return {population:{
    routes:[
      byWindow(0,-.96,-.49,.22,ground+.15*scale,'counter'),
      wait(1,x-.96,start-s+2.65,Math.PI/2,undefined,'inspect'),
      byWindow(2,.76,2.1,Math.PI+.38),
    ],
    canStep:(px,ps)=>px>center+8 && px<center+26 && ps>start+10 && ps<start+73,
  }};
}

export function addRescueBeach(index,add,reservations,obstacles) {
  const start=index*CHUNK,s=start+45,x=roadCenter(s)-14.5,y=surfaceHeightAt(x,s)-.032;
  const yaw=.85,cos=Math.cos(yaw),sin=Math.sin(yaw);
  reservations.push({left:x-8,right:x+9,front:start+9,back:start+72});
  add('lifeguard',x,y,start-s,1,1,1,'#ffffff',yaw);
  // The raised deck has open space underneath. Fit only the braced sides,
  // the back, the sloping access ramp and the board leaning on the front.
  function solid(localX,localZ,width,length) {
    fixture(obstacles,x+localX*cos+localZ*sin,s+localX*sin-localZ*cos,width,length,yaw);
  }
  for(const side of [-1,1])solid(side*1.71,.12,.30,3.39);
  solid(0,-1.42,3.42,.18);
  solid(.855,4.24,1.35,4.55);
  solid(-1.71,2.24,.59,.45);

  const boardS=start+19,boardX=roadCenter(boardS)-12.4;
  add('boards',boardX,surfaceHeightAt(boardX,boardS)-.012,start-boardS,1,1,1,'#ffffff',.58);
  fixture(obstacles,boardX,boardS,3.18,.52,.58);

  // The float line sits just offshore and leaves the foreground clear.
  let last;
  for(let i=0;i<6;i++) {
    const at=start+14+i*10,px=roadCenter(at)+shoreOffset(at)-5.6;
    add('round',px,WATER_LEVEL+.065,start-at,.43,.26,.43,'#c66c42');
    add('round',px,WATER_LEVEL+.23,start-at,.29,.10,.29,'#f0dab1');
    if(last!==undefined){
      const dx=px-last;
      add('concrete',(px+last)*.5,WATER_LEVEL+.055,start-at+5,.034,.034,Math.hypot(10,dx),'#ac9c79',-Math.atan2(dx,10));
    }
    last=px;
  }
}
