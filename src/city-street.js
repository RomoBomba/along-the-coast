import * as T from 'three';
import { CHUNK, districtIndex, roadCenter } from './coastline.js';
import { boxObstacle } from './collision.js';
import { surfaceHeightAt } from './road-surface.js';

const wrap=(index,period)=>((index%period)+period)%period;
export const hasSportsCourt=index=>wrap(index,24)===2;
export const hasBuildingSite=index=>wrap(index,36)===11;
export const streetViewRange={
  herbBox:85, onionBox:85, foodCart:155, signal:190,
  lounger:125, picnicTable:130, watercraft:165,
  courtFloor:230, courtFoundation:230, basketHoop:220, gameBall:95, rail:155,
  bakery:160, banana:180, strelitzia:110, utilityCover:90,
  parkingSign:160, noEntry:160, speedSign:160, advertTower:300, radioPoster:300, buildingSite:290,
};

export function radioPosterMaterial() {
  const c=document.createElement('canvas');c.width=768;c.height=256;
  const g=c.getContext('2d');
  g.fillStyle='#193e42';g.fillRect(0,0,768,256);
  g.fillStyle='#e38b61';g.beginPath();g.arc(617,122,91,0,Math.PI*2);g.fill();
  for(let i=0;i<6;i++) {
    const y=130+i*17;
    g.fillStyle='#193e42';g.fillRect(515,y,204,3+i*.8);
    g.fillStyle=i%2?'#87b4a4':'#61989a';
    g.beginPath();g.moveTo(440,y+31);g.lineTo(768,y-3);g.lineTo(768,y+2);g.closePath();g.fill();
  }
  g.fillStyle='#ddbb8f';g.font='bold 24px Arial';g.fillText('РАДИО ПОБЕРЕЖЬЯ',37,56);
  g.font='italic bold 112px Georgia';g.fillStyle='#fff0c9';g.fillText('Прибой',29,168);
  g.fillStyle='#e99b71';g.fillRect(37,191,235,5);g.fillRect(37,202,177,3);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map});
}

export function streetBlock(index,add,reservations,obstacles) {
  const start=index*CHUNK;
  function model(key,x,y,s,yaw=0,size=1) {
    add(key,x,y,start-s,size,size,size,'#ffffff',yaw);
  }
  function solid(x,s,w,d,yaw=0) {
    obstacles.push({...boxObstacle(x,s,w,d,yaw),kind:'fixture'});
  }
  function reserve(x,s,w,d) {
    reservations.push({left:x-w/2,right:x+w/2,front:s-d/2,back:s+d/2});
  }
  function sign(key,x,s,yaw) {
    const floor=surfaceHeightAt(x,s), tall=key==='noEntry' ? 2.39 : 2.35;
    model(key,x,floor,s,yaw);
    obstacles.push({...boxObstacle(x,s,.075,.055,yaw),kind:'fixture',top:floor+tall});
    obstacles.push({...boxObstacle(x,s,key==='noEntry' ? .64 : .60,.06,yaw),overhead:true,bottom:floor+tall-.62,top:floor+tall});
  }
  function rail(x,y,s,yaw) {
    model('rail',x,y,s,yaw);
    // The asset starts at its first post and extends along local +X.
    solid(x+.96*Math.cos(yaw),s+.96*Math.sin(yaw),2.04,.13,yaw);
  }
  return {
    court() {
      const s=start+22,x=roadCenter(s)+23.4,y=.18;
      reserve(x,s,20.5,34);
      add('courtFoundation',x,y-.20,start-s,19.10,.32,32.10,'#aa9580');
      model('courtFloor',x,y,s,Math.PI/2);
      for(const side of [-1,1]){
        const pole=s+side*14.6;
        model('basketHoop',x,y,pole,side===1?0:Math.PI);
        solid(x,pole,.32,.37);
        // Two short runs face the sidewalk. The central opening is five metres wide.
        for(let i=0;i<5;i++)rail(x-9.36,y,s+side*2.8+side*i*1.92,side*Math.PI/2);
      }
      model('gameBall',x-2.7,y+.003,s+9.7,.65);
    },
    construction() {
      const s=start+22,x=roadCenter(s)+30.5;
      reserve(x-1.6,s,32.6,23);
      model('buildingSite',x,.05,s);
      // Ground-level columns, stair core, pallets and hoist. The open bays stay clear.
      for(const dx of [-11.78,-6,0,6,11.75])for(const dz of [-8.76,-3,3,8.76]){
        if((dx===0 || dx===6) && dz<0)continue;
        solid(x+dx,s-dz,.44,.44);
      }
      solid(x+3,s+5.9,6.2,6.0);
      solid(x-13.7,s-1.5,3.0,3.4);
      solid(x-7.5,s-6.5,1.0,1.2);
      solid(x+9,s-7,1.0,1.2);
      // The service access ends at two visible barriers beside the hoist.
      for(const side of [-1,1]){
        const sx=x-15.6,ss=s+4.4+side*3.9;
        add('concrete',sx,.28,start-ss,.50,.55,4.4,'#bd9f7e');
        solid(sx,ss,.50,4.4);
      }
      sign('noEntry',x-15.9,s+2.84,-1.40);
    },
    bakery() {
      for(const local of [40,75,8,36,46,69]){
        const s=start+local,x=roadCenter(s)+15.3;
        if(reservations.some(r=>r.left<x+3.5 && r.right>x-2.3 && r.front<s+3.6 && r.back>s-3.6))continue;
        reserve(x+.55,s,5.8,7.2);
        const y=surfaceHeightAt(x,s);
        model('bakery',x,y+.035,s,-Math.PI/2);
        solid(x,s,2.52,1.16,-Math.PI/2);
        const plantX=x+1,plantS=s+2.25;
        model('banana',plantX,surfaceHeightAt(plantX,plantS),plantS,.42,.72);
        solid(plantX,plantS,.22,.22);
        model('strelitzia',x-.8,surfaceHeightAt(x-.8,s-2.1),s-2.1,-.92,.93);
        return;
      }
    },
    kitchenGarden(fronts) {
      if(fronts.length<2)return;
      const [a,b]=fronts, near=a.s+a.depth/2+2.4, far=b.s-b.depth/2-2.4;
      if(far<near)return;
      for(const s of [(near+far)/2,near,far])for(const lateral of [14.15,12.5]){
        const x=roadCenter(s)+lateral;
        if(reservations.some(r=>r.left<x+.65 && r.right>x-.65 && r.front<s+1.1 && r.back>s-1.1))continue;
        reserve(x,s,1.3,2.2);
        for(const [key,ds,yaw] of [['herbBox',-.46,1.49],['onionBox',.46,1.68]]){
          model(key,x,surfaceHeightAt(x,s+ds),s+ds,yaw);
          solid(x,s+ds,.56,.36,yaw);
        }
        return;
      }
    },
    crossing(entry,planters) {
      // Find the nearest clear opening from the boardwalk to the hotel sidewalk.
      for(const offset of [0,3.5,-3.5,6,-6,9,-9]){
        const s=entry+offset,x=roadCenter(s);
        if(s-start<4 || s-start>CHUNK-4)continue;
        if(planters.some(([, ,z, , ,length])=>Math.abs(start-z-s)<length/2+1.55))continue;
        if(reservations.some(r=>r.left<x+10 && r.right>x+4 && r.front<s+1.65 && r.back>s-1.65))continue;
        for(const side of [-1,1]){
          const pole=s-side*2.65,px=roadCenter(pole)+side*4.7;
          model('signal',px,surfaceHeightAt(px,pole),pole,side===1?0:Math.PI);
          solid(px,pole,.15,.15,0);
        }
        return s;
      }
      return null;
    },
    details(area) {
      const phase=districtIndex(index);
      if(phase===0 || phase===2){
        const s=start+(phase===0?37:64);
        const x=roadCenter(s)+(phase===0?1.7:-1.45);
        model('utilityCover',x,surfaceHeightAt(x,s)+.004,s,.31*index);
      }
      if(phase===11){
        const s=start+6;
        sign('speedSign',roadCenter(s)+5.5,s,-.13);
      }
      if(area?.kind==='cinema' || area?.kind==='station'){
        const s=start+8.5;
        sign('parkingSign',roadCenter(s)+7.85,s,-.17);
      }
      if(wrap(index,24)===3){
        const s=start+58,x=roadCenter(s)+19,y=surfaceHeightAt(x,s),yaw=-.58,scale=.82;
        reserve(x,s,13,10);
        model('advertTower',x,y,s,yaw,scale);
        solid(x,s,.95,.95);
        const dz=.80*scale;
        add('radioPoster',x+Math.sin(yaw)*dz,y+11.95*scale,start-s+Math.cos(yaw)*dz,
          12.74*scale,4.15*scale,1,'#ffffff',yaw);
      }
    },
  };
}
