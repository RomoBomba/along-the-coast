import * as T from 'three';
import {modelRects} from './building-footprints.js';
import {box,slab,color,label,compact,half} from './render.js';

// The openings are modelled through the arcade. The shop windows sit in shadow behind it.
function arches(g, bays, span, z, h, stone, rect) {
  const pitch=span/bays,r=pitch*.38,foot=1.60;
  const face=new T.Shape();face.moveTo(-span/2,h);face.lineTo(-span/2,0);
  let edge=-span/2;
  for(let j=0;j<bays;j++){
    const x=-span/2+(j+.5)*pitch;
    rect((edge+x-r)/2,z+.19,x-r-edge,.38);
    edge=x+r;
    face.lineTo(x-r,0);face.lineTo(x-r,foot);
    face.absarc(x,foot,r,Math.PI,0,true);
    face.lineTo(x+r,0);
  }
  rect((edge+span/2)/2,z+.19,span/2-edge,.38);
  face.lineTo(span/2,0);face.lineTo(span/2,h);face.closePath();
  const geo=new T.ExtrudeGeometry(face,{depth:.38,bevelEnabled:false,curveSegments:10});
  const mesh=new T.Mesh(geo,color(stone));mesh.position.z=z;g.add(mesh);
  box(g,0,h+.05,z+.12,span+.18,.16,.64,stone);
}

const palettes={
  mint:{body:'#a7c9b5',accent:'#356c69',trim:'#f5e5c5',roof:'#a96c52'},
  coral:{body:'#e5a18d',accent:'#466a72',trim:'#ffe4bb',roof:'#aa6350'},
  butter:{body:'#e5c78e',accent:'#597b74',trim:'#fff0cb',roof:'#9f6450'}
};

function shutter(g,x,y,z,w,c){
  box(g,x,y,z,w,1.48,.12,c);
  for(let l=0;l<5;l++)box(g,x,y-.54+l*.26,z+.07,w*.84,.062,.055,'#73938a');
}
function windowBay(g,x,y,z,style,wide=false) {
  const {trim,accent}=style,w=wide?2.5:1.54;
  box(g,x,y,z,w+.22,1.85,.16,trim);
  box(g,x,y,z+.09,w,1.64,.075,'#394f57');
  box(g,x-.26*w,y+.03,z+.14,.41*w,1.49,.025,'#7b9899');
  box(g,x,y,z+.18,.065,1.64,.045,trim);
  box(g,x,y+.43,z+.18,w,.055,.045,trim);
  box(g,x,y-.92,z+.12,w+.42,.14,.38,trim);
  if(!wide)for(const dir of [-1,1])shutter(g,x+dir*(w/2+.27),y,z+.01,.42,accent);
}
function balcony(g,x,y,z,w,style){
  slab(g,x,y,z+.42,w+1.1,1.38,.19,.25,style.trim);
  for(const side of [-1,1])box(g,x+side*(w/2+.44),y+.49,z+.5,.10,.78,1.14,style.body);
  for(const h of [.38,.89])box(g,x,y+h,z+1.01,w+.87,.065,.07,style.accent);
  for(let i=0;i<8;i++)box(g,x+(i/7-.5)*(w+.77),y+.56,z+1.01,.04,.67,.04,style.accent);
}
function shopDisplay(g,x,shop,style){
  box(g,x,.66,4.29,1.46,.11,.36,'#c7a07c');
  if(shop==='ЦВЕТЫ'||shop==='САДОВАЯ'){
    for(const [offset,height,hue] of [[-.43,1.47,'#d69496'],[.02,1.25,'#ebb97b'],[.45,1.62,'#c9838d']]){
      box(g,x+offset,.86,4.32,.29,.35,.23,style.roof);
      box(g,x+offset,(height+1)/2,4.32,.04,height-1,.035,'#577b62');
      for(const side of [-1,1]){
        box(g,x+offset+side*.07,height-.16,4.32,.17,.10,.06,'#73977b').rotation.z=side*.5;
        box(g,x+offset+side*.065,height,4.32,.15,.15,.10,hue).rotation.z=side*.7;
      }
    }
  }else{
    const bakery=shop==='ПЕКАРНЯ';
    for(let i=0;i<4;i++){
      const item=box(g,x+(i-1.5)*.33,bakery?.84:.92,4.33,bakery?.17:.27,bakery?.54:.38,.20,
        bakery?'#d1a261':i%2?'#c99a78':'#ccd3b1');
      if(bakery)item.rotation.z=-.34;
    }
  }
}
export function residence(scene,city,x,z,yaw,{bays=3,floors=2,tone='mint',shop='',arcade=true}={}){
  const s=palettes[tone],g=new T.Group(),pitch=4.15,w=bays*pitch,d=9.4,fh=2.76,base=3.86,top=base+floors*fh;
  const rect=modelRects({x,z,angle:yaw},city.block.bind(city));
  rect(0,-.6,w,d-1.2);
  rect(0,3.78,w-.3,.56); // closed ground-floor facade up to the shopfront
  box(g,0,base/2,-.6,w,base,d-1.2,s.body);
  box(g,0,base/2,4.0,w-.3,base-.14,.12,'#9a806c');
  if(arcade)arches(g,bays,w,4.72,base,s.trim,rect);
  for(let i=0;i<bays;i++){
    const bx=(i-(bays-1)/2)*pitch;
    box(g,bx,1.38,4.11,2.65,2.54,.15,'#476269');
    box(g,bx+.52,1.43,4.21,.06,2.47,.06,s.trim);
    box(g,bx,2.13,4.21,2.65,.08,.06,s.trim);
    box(g,bx-.51,1.18,4.215,1.06,1.52,.03,i%2?'#7f9b91':'#a3aaa0');
    rect(bx,4.13,2.65,.16);
    if(i%2===0&&shop){
      shopDisplay(g,bx,shop,s);
      rect(bx,4.29,1.46,.36);
    }
    else {
      box(g,bx+.83,1.07,4.285,.047,.35,.06,s.trim);
      box(g,bx+.83,1.42,4.27,.28,.10,.035,s.accent);
    }
    if(!arcade){
      for(let k=0;k<8;k++){const p=box(g,bx+(k-3.5)*.39,2.97,4.65,.39,.09,1.42,k%2?s.trim:s.accent);p.rotation.x=.18;}
    }
    if(shop&&i===Math.floor(bays/2))label(g,shop,bx,3.56,arcade?5.12:4.17,3.55,.46,{bg:s.accent,ink:s.trim,lines:false});
  }
  for(const side of [-1,1]){
    rect(side*(w/2-.10),3.97,.2,1.5);
    box(g,side*(w/2-.10),base/2,3.97,.2,base,1.5,s.body);
    const end=new T.Group();end.rotation.y=side*half;end.position.x=side*w/2;g.add(end);
    for(const u of [-2.2,1.4])windowBay(end,u,1.79,.04,s);
  }
  for(let f=0;f<floors;f++){
    const b=base+f*fh,y=b+1.45;
    box(g,0,b+fh/2,0,w,fh,d,s.body);
    for(const side of [-1,1]){
      const wall=new T.Group();wall.rotation.y=side===1?0:Math.PI;wall.position.z=side*d/2;g.add(wall);
      for(let i=0;i<bays;i++){
        const bx=(i-(bays-1)/2)*pitch,bal=side===1&&(arcade?i%2===0:i%2===1);
        windowBay(wall,bx,y,.045,s,bal);
        if(bal)balcony(wall,bx,b+.19,0,2.35,s);
      }
      const end=new T.Group();end.position.x=side*w/2;end.rotation.y=side*half;g.add(end);
      for(const u of [-2.23,2.23])windowBay(end,u,y,.05,s);
    }
  }
  // Recessed roof terrace, coloured parapet and a pergola give each bay a silhouette.
  slab(g,0,top,0,w+.55,d+.55,.22,.28,s.trim);
  for(const side of [-1,1]){
    box(g,0,top+.4,side*(d/2-.12),w,.47,.24,s.body);
    box(g,side*(w/2-.12),top+.4,0,.24,.47,d,s.body);
    box(g,0,top+.67,side*(d/2-.12),w+.13,.10,.37,s.roof);
  }
  const pergola=w*.21;
  for(const dx of [-2,2])for(const dz of [-1.15,1.15])box(g,pergola+dx,top+1.16,dz,.14,1.9,.14,s.trim);
  for(const dz of [-1.15,1.15])box(g,pergola,top+2.13,dz,4.55,.18,.13,s.roof);
  for(let k=0;k<7;k++)box(g,pergola+(k-3)*.68,top+2.25,0,.18,.11,2.85,s.roof);
  const packed=compact(g);packed.position.set(x,.15,z);packed.rotation.y=yaw;scene.add(packed);
}
