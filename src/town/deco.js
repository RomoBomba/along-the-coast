import * as T from 'three';
import {box,slab,color,label,compact,half} from './render.js';
import {modelRects,roundedFootprint} from './building-footprints.js';
import {artwork} from './posters.js';
const cream='#f5dfbd',tile='#15646a',rose='#f29386',peach='#f1ba94',aqua='#86d5cf';
function tube(parent,x,y,z,w,h,d,hue){
  return box(parent,x,y,z,w,h,d,new T.MeshBasicMaterial({color:hue}));
}
function windows(parent,w,y,z,n,span,glass='#435b65'){
  for(let j=0;j<n;j++){
    const x=(j-(n-1)/2)*span/n,ww=w/n;
    box(parent,x,y,z,ww,1.65,.13,cream);
    box(parent,x,y,z+.088,ww-.14,1.51,.08,glass);
    box(parent,x-ww*.17,y+.09,z+.14,.055,1.45,.04,'#bcac97');
    box(parent,x,y+.38,z+.13,ww-.13,.045,.04,cream);
    if(j%3!==1)box(parent,x+ww*.23,y,z+.134,ww*.32,1.42,.023,j%2?'#d8aaa0':'#a9b6ad');
  }
}
function doors(g,x,z){
  box(g,x,1.22,z,2.5,2.45,.24,'#a57e64');
  for(const side of [-1,1]){
    box(g,x+side*.61,1.19,z+.14,1.14,2.3,.1,'#37585c');
    box(g,x+side*.62,1.51,z+.204,.94,1.36,.03,'#688887');box(g,x+side*.16,1.03,z+.25,.045,.45,.06,cream);
  }
}
function addFinished(scene,root,x,z,angle){
  const final=compact(root);final.position.set(x,.155,z);final.rotation.y=angle;scene.add(final);
}
export function hotel(scene,city,x,z,angle){
  const g=new T.Group(),W=27,D=13;
  const rect=modelRects({x,z,angle},city.block.bind(city));
  roundedFootprint(rect,0,0,W,D,1.8);
  roundedFootprint(rect,0,5.93,4.85,2.6,.48);
  slab(g,0,0,0,W,D,3.46,1.8,peach);
  for(let floor=0;floor<4;floor++){
    const y=3.46+floor*2.83;
    slab(g,0,y,0,W-.35,D-.6,2.86,1.8,floor%2?'#f2c9b2':'#f4c6ab');
    for(const side of [-1,1]){
      const wing=new T.Group();wing.position.set(side*7.7,0,0);g.add(wing);
      windows(wing,9.2,y+1.47,6.27,4,9.6,floor%2?'#647e80':'#466871');
      slab(wing,0,y+.12,5.8,10.9,3.4,.24,.9,cream);
      for(const level of [.52,.89])box(wing,0,y+level,7.31,10.18,.06,.08,tile);
      for(let s=-4;s<=4;s+=2)box(wing,s,y+.50,7.31,.05,.8,.06,tile);
    }
    for(const side of [-1,1])for(let j=-2;j<=2;j++){
      box(g,side*13.35,y+1.48,j*2.05,.14,1.56,1.15,'#607983');
      box(g,side*13.46,y+.61,j*2.05,.32,.12,1.44,cream);
    }
    slab(g,0,y+2.58,0,W+.3,D+.1,.24,1.9,cream);
  }
  for(const [w,d,y] of [[27.8,13.7,14.78],[20,11,15.12],[12.4,8.3,15.65]])slab(g,0,y,0,w,d,.61,1.1,cream);
  slab(g,0,.02,5.93,4.85,2.6,17.12,.48,'#e8a18e');
  for(const [offset,height] of [[-1.72,16.9],[0,19.1],[1.72,16.9]]){
    box(g,offset,height/2,6.94,.48,height,.61,cream);tube(g,offset,height/2,7.28,.072,height-.22,.05,'#ffe7a9');
  }
  slab(g,0,3.29,6.77,13.5,5.4,.62,1.45,'#277278');
  slab(g,0,3.93,6.77,13.65,5.49,.14,1.48,cream);
  label(g,'РИВЬЕРА',0,3.62,9.51,8.1,.57,{bg:'#23595a',ink:'#ffe3a6',lines:false});
  for(const side of [-1,1]){
    rect(side*2.7,6.60,2.5,.34);
    rect(side*5.7,8.93,.22,.22);
    doors(g,side*2.7,6.49);
    for(let j=0;j<3;j++){const wx=side*(6.2+j*2.53);box(g,wx,1.59,6.47,2.22,2.5,.13,'#486c70');box(g,wx,2.32,6.55,2.22,.09,.05,cream);}
    box(g,side*5.7,1.62,8.93,.22,3.28,.22,'#d5b08e');
  }
  const blade=new T.Group();blade.rotation.y=half;blade.position.set(.02,0,7.53);g.add(blade);
  box(blade,0,10.4,0,1.58,10.25,.40,'#28696b');
  for(let i=0;i<5;i++){
    const c='ОТЕЛЬ'[i];label(blade,c,0,14.3-i*1.87,.215,1.49,1.78,{bg:'#28696b',ink:'#fff1b9',lines:false});
    label(blade,c,0,14.3-i*1.87,-.215,1.49,1.78,{bg:'#28696b',ink:'#fff1b9',lines:false,yaw:Math.PI});
  }
  for(const side of [-1,1]){
    rect(side*(W/2+.10),0,.20,6.7);
    for(const zz of [-4.7,4.7])rect(side*(W/2+.28),zz,.56,.32);
    const inset=new T.Group();inset.position.set(side*(W/2+.04),0,0);inset.rotation.y=side*half;g.add(inset);
    box(inset,0,1.75,.06,6.7,3.14,.12,'#b58169');
    artwork(inset,0,1.75,.14,6.4,2.9,0,'riviera');
    box(inset,0,3.42,.25,7.15,.15,.55,'#e8c79d');
    for(const dx of [-4.7,4.7]){box(inset,dx,4.8,0,.26,9.4,.19,cream);box(inset,dx,1.6,.26,.32,3.2,.55,tile);}
  }
  addFinished(scene,g,x,z,angle);
}
export function cinema(scene,city,x,z,angle){
  const g=new T.Group();
  const rect=modelRects({x,z,angle},city.block.bind(city));
  roundedFootprint(rect,0,0,25,17,1.15);
  roundedFootprint(rect,0,5,25.5,7.4,.9);
  for(const side of [-1,1]){
    rect(side*1.56,8.78,2.5,.34);
    rect(side*12.82,0,.26,15.1);
  }
  slab(g,0,0,0,25,17,8.6,1.15,'#ce9987');
  slab(g,0,0,5.0,25.5,7.4,5.6,.9,'#d78078');
  for(const [w,h,y] of [[15.4,3.0,6.2],[11.5,3.8,7.0],[7.4,4.4,8]]){
    box(g,0,y,8.3,w,h,.52,'#f1c98b');box(g,0,y+h*.5,8.4,w+.4,.18,.65,cream);
  }
  for(const side of [-1,1])for(let i=0;i<3;i++)box(g,side*(4+i*.46),6.2,8.87,.16,4.2-i*.46,.12,cream);
  for(const side of [-1,1]){doors(g,side*1.56,8.67);
    label(g,side<0?'ЛУННЫЙ СВЕТ':'ПРИЛИВ',side*7.8,1.67,8.76,2.55,2.86,{bg:side<0?'#334d64':'#974e4a',ink:'#ffdfad'});}
  for(const [y,h,w,d,c] of [[3.1,.26,16.9,5.4,tile],[3.38,.95,16.55,5.16,'#ffd5a4'],[4.33,.22,16.95,5.45,tile]])slab(g,0,y,8.89,w,d,h,.85,c);
  label(g,'СЕГОДНЯ   ·   ВЕЧЕРНИЙ СЕАНС',0,3.87,11.485,14,.77,{bg:'#edcf9d',ink:'#543e43',lines:false,font:'bold 70px sans-serif'});
  label(g,'ЛУНА',0,7.35,8.96,7.8,2.08,{bg:'#226971',ink:'#fff0bc',font:'italic bold 80px Georgia'});
  tube(g,0,4.57,10.9,15.65,.07,.08,'#ffb6a2');
  // A continuous strip of show windows and illuminated frames wraps the side street.
  for(const side of [-1,1]){
    const wall=new T.Group();wall.rotation.y=side*half;wall.position.set(side*12.82,0,0);g.add(wall);
    box(wall,0,.34,0,15.1,.60,.22,tile);box(wall,0,5.22,0,15.3,.26,.35,cream);
    for(const zz of [-5.6,-2.8,0,2.8,5.6]){
      box(wall,zz,2.1,0,2.05,2.98,.27,tile);
      artwork(wall,zz,2.08,.154,1.86,2.69,0,zz<=0?'moon':'tide');
      tube(wall,zz,3.65,.12,1.99,.08,.2,'#ffdfa1');
    }
    for(let j=0;j<3;j++)box(wall,0,6.28+j*.41,-.16,15.2,.14,.58,cream);
  }
  artwork(g,-7.8,1.67,8.78,2.5,2.83,0,'moon');artwork(g,7.8,1.67,8.78,2.5,2.83,0,'tide');
  addFinished(scene,g,x,z,angle);
}
