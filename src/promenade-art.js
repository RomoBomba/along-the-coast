import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomFor } from './coastline.js';

const ink='#284b49', cream='#f3dfbb', coral='#c57758';
const tiles={plain:[4,4,12,12], towel:[322,20,160,80],
  cafe:[8,109,280,78], menu:[303,110,146,176], boards:[8,305,496,192],
  terrace:[520,8,240,240],garden:[772,8,240,240],path:[520,260,240,240],mulch:[772,260,240,240]};

function atlas() {
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d'), rnd=randomFor(90612);
  function fill(x,y,w,h,color) {ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  fill(0,0,1024,512,'#fff');
  fill(320,18,164,84,'#d4dfd0');
  for(const y of [26,33,68,87,94]) fill(320,y,164,y===68?8:3,'#337f80');
  fill(6,107,284,82,ink);
  ctx.fillStyle=cream;ctx.textAlign='center';ctx.font='italic bold 48px Georgia';
  ctx.fillText('У прибоя',148,161);
  fill(45,174,206,2,coral);
  fill(301,108,150,180,'#344942');
  ctx.fillStyle='#f6e5bd';ctx.font='italic bold 31px Georgia';ctx.fillText('Меню',376,151);
  fill(329,162,94,2,'#c8b896');
  ctx.font='22px Georgia';
  for(const [word,y] of [['Кофе',194],['Лимонад',226],['Пирог',257]])ctx.fillText(word,376,y);
  // Eight crosswise planks. Grain, seams and nail heads share one mipmapped image.
  for(let i=0;i<8;i++) {
    const y=305+i*24, tone=Math.round(159+rnd()*19);
    fill(6,y,500,24,'rgb('+tone+','+(tone-17)+','+(tone-35)+')');
    for(let j=0;j<43;j++) fill(8+rnd()*480,y+2+rnd()*20,4+rnd()*69,.6+rnd()*.7,
      j%2?'rgba(92,72,56,.15)':'rgba(246,220,180,.23)');
    fill(6,y,500,1.6,'#837665');fill(6,y+2,500,1,'#cdb99d');
    for(const x of [44,464])fill(x,y+12,2,2,'#827767');
  }
  // Bake paving and soft contact shade once. These details cost no shadow draws.
  function paving(tile,width,depth,contacts) {
    const [x,y,w,h]=tiles[tile];
    ctx.save();ctx.translate(x,y);
    ctx.beginPath();ctx.rect(-2,-2,w+4,h+4);ctx.clip();
    fill(-2,-2,w+4,h+4,'#c7b396');
    const tileWidth=43,tileHeight=23;
    for(let row=0;row<=h/tileHeight;row++) {
      for(let left=-tileWidth+(row%2)*tileWidth/2;left<w;left+=tileWidth) {
        const tone=Math.round(197+rnd()*12);
        fill(left+1,row*tileHeight+1,tileWidth-1,tileHeight-1,
          'rgb('+tone+','+(tone-16)+','+(tone-38)+')');
      }
    }
    for(let i=0;i<2400;i++)fill(rnd()*w,rnd()*h,.9,.8,'rgba(98,81,66,.10)');
    for(const [px,pz,rx,rz,opacity] of contacts) {
      ctx.save();
      ctx.translate((.5+px/width)*w,(.5+pz/depth)*h);
      ctx.scale(rx*w/width,rz*h/depth);
      const shade=ctx.createRadialGradient(0,0,0,0,0,1);
      shade.addColorStop(0,'rgba(70,50,35,'+opacity+')');
      shade.addColorStop(1,'rgba(70,50,35,0)');
      ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    ctx.restore();
  }
  paving('terrace',6.95,6.78,[[0,-1.52,2.95,2.02,.48],[-1.61,2.03,1.4,.72,.47],
    [1.08,2.06,1.36,.65,.45],[2.71,2.48,.55,.32,.56],[2.58,-.28,.55,.43,.5],
    ...[-1.25,0,1.25].map(x=>[x,.60,.36,.29,.5])]);
  paving('garden',5.66,6.76,[[0,-1.66,1.48,.68,.55],[-1.79,-1.62,.48,.43,.60],
    [1.88,-.98,.52,.48,.65]]);
  paving('path',4,6.8,[]);
  const [mx,my,mw,mh]=tiles.mulch;
  fill(mx-2,my-2,mw+4,mh+4,'#a39178');
  for(let i=0;i<5700;i++){
    const tone=Math.floor(100+rnd()*84);
    fill(mx+rnd()*mw,my+rnd()*mh,.6+rnd()*2,.8+rnd()*1.8,
      'rgb('+tone+','+Math.floor(tone*.88)+','+Math.floor(tone*.72)+')');
  }
  ctx.save();ctx.translate(mx+mw*.5,my+mh*.5);ctx.scale(mw*.42,mh*.39);
  const contact=ctx.createRadialGradient(0,0,0,0,0,1);
  contact.addColorStop(0,'rgba(40,39,26,.52)');contact.addColorStop(.7,'rgba(54,48,33,.28)');
  contact.addColorStop(1,'rgba(54,48,33,0)');ctx.fillStyle=contact;ctx.fillRect(-1,-1,2,2);ctx.restore();
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

const cube=new T.BoxGeometry();
const plane=new T.PlaneGeometry();
const angles=new T.Euler(0,0,0,'YXZ'), rotation=new T.Quaternion();
function transform(x,y,z,w,h,d,yaw=0,pitch=0,roll=0) {
  rotation.setFromEuler(angles.set(pitch,yaw,roll,'YXZ'));
  return new T.Matrix4().compose(new T.Vector3(x,y,z),rotation,new T.Vector3(w,h,d));
}
export function atlasUV(tile,u,v) {
  const [x,y,w,h]=tiles[tile];
  return [(x+1+u*(w-2))/1024,1-(y+1+(1-v)*(h-2))/512];
}

function model(models,draw) {
  const pieces=[], solids=[];
  function part(shape,x,y,z,w,h,d,color,yaw=0,pitch=0,roll=0,tile='plain') {
    const g=shape.clone().applyMatrix4(transform(x,y,z,w,h,d,yaw,pitch,roll));
    const uv=g.attributes.uv, colors=[], pigment=new T.Color(color);
    for(let i=0;i<uv.count;i++) {
      uv.setXY(i,...atlasUV(tile,uv.getX(i),uv.getY(i)));
      colors.push(pigment.r,pigment.g,pigment.b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));pieces.push(g);
  }
  const box=(...values)=>part(cube,...values);
  function prop(name,x,y,z,scale=1,yaw=0) {
    const part=models[name].clone().applyMatrix4(transform(x,y,z,scale,scale,scale,yaw));
    pieces.push(part);
  }
  const decal=(tile,x,y,z,w,h,yaw=0,pitch=0)=>part(plane,x,y,z,w,h,1,'white',yaw,pitch,0,tile);
  const solid=(x,z,w,d,yaw=0,walkTop)=>solids.push({x,z,w,d,yaw,walkTop});
  draw({box,decal,prop,solid});
  const geometry=mergeGeometries(pieces);
  for(const p of pieces)p.dispose();
  return {geometry,solids};
}

function benchParts(prop,solid,z=0,scale=1) {
  prop('Bench',0,0,z,scale);
  // The seat and the taller back are separate landing and clearance tests.
  solid(0,z+.045*scale,1.80*scale,.53*scale,0,.47*scale);
  solid(0,z-.26*scale,1.80*scale,.18*scale,0,.89*scale);
}

function makeCafe({box,decal,prop,solid}) {
  box(0,-.10,0,6.95,.20,6.78,'#c3ab8d');
  decal('terrace',0,.003,0,6.95,6.78,0,-Math.PI/2);
  prop('Kiosk',0,0,.32);
  solid(0,-1.62,4.05,2.84);
  decal('cafe',0,2.80,-.188,2.76,.48);
  for(const x of [-1.25,0,1.25]) {
    prop('Stool',x,0,.60);
    solid(x,.60,.40,.40,0,.69);
  }
  prop('Coconuts',2.58,0,-.28);
  solid(2.58,-.28,.65,.38,0,.32);
  for(const [x,z,yaw,shade] of [[-1.62,2.03,.12,true],[1.08,2.06,-.22,false]]) {
    prop('Table',x,0,z,1,yaw);
    if(shade)prop('Parasol',x,0,z,1,yaw);
    solid(x,z,1.12,1.10,yaw,.73);
    for(const side of [-1,1]) solid(x+side*.92*Math.cos(yaw),z-side*.92*Math.sin(yaw),.40,.43,yaw,.47);
  }
  prop('Menu',2.71,0,2.48,1,.34);
  // The A-frame leans away from the customer at the top.
  decal('menu',2.71+.050,.60,2.48+.139,.53,.93,.34,-.2095);
  solid(2.71,2.48,.71,.45,.34);
}

function makeCourt({box,decal,prop,solid}) {
  // Low masonry sides leave the street-facing entrance and the path open.
  box(0,-.11,0,5.66,.22,6.76,'#c1ac92');
  decal('garden',0,.003,0,5.66,6.76,0,-Math.PI/2);
  for(const x of [-2.77,2.77]){
    box(x,.33,-.49,.16,.66,5.76,'#c7ab94');
    box(x,.68,-.49,.22,.055,5.82,'#e0c8aa');
    solid(x,-.49,.22,5.82,0,.68+.055/2);
  }
  for(const x of [-1.89,1.89]){
    box(x,.34,2.33,1.83,.67,.16,'#c7ab94');
    box(x,.69,2.33,1.87,.055,.22,'#dfc6a5');
    solid(x,2.33,1.87,.22,0,.69+.055/2);
  }
  for(let i=0;i<7;i++) {
    box(0,.005,2.99-i*.58,1.5,.018,.55,i%2?'#d6c3a6':'#ddc8ad');
  }
  benchParts(prop,solid,-1.66,1.12);
  for(const [x,z,size] of [[-1.79,-1.62,2.2],[1.88,-.98,2.6]]) {
    prop('Aloe',x,0,z,size,x);
    solid(x,z,.19*size,.19*size);
  }
}

function makeRing({prop,solid}) {
  prop('Ring',0,0,0);
  solid(0,.09,.79,.25);
}

function makeTowel({box,decal}) {
  box(0,.012,0,.76,.045,.13,'#d4dfd0');
  decal('towel',0,-.33,.070,.76,.69,0,-.024);
  decal('towel',0,-.16,-.071,.76,.34,Math.PI);
}

// Expand the quantized GLB attributes once, so the source geometry can share
// the same vertex-colour material and atlas as the locally lettered signs.
function readProps(scene) {
  const props={};
  scene.updateMatrixWorld(true);
  for(const root of scene.children) {
    const mesh=root.getObjectByProperty('isMesh',true);
    const src=mesh.geometry,geometry=new T.BufferGeometry();
    const vector=new T.Vector3();
    for(const key of ['position','normal','color']) {
      const attr=src.getAttribute(key),data=new Float32Array(attr.count*3);
      for(let i=0;i<attr.count;i++) {
        vector.set(attr.getX(i),attr.getY(i),attr.getZ(i)).toArray(data,i*3);
      }
      geometry.setAttribute(key,new T.BufferAttribute(data,3));
    }
    const uv=new Float32Array(src.attributes.position.count*2);
    const white=atlasUV('plain',.5,.5);
    for(let i=0;i<uv.length;i+=2)uv.set(white,i);
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    geometry.setIndex(src.index);
    props[root.name]=geometry.applyMatrix4(mesh.matrixWorld);
  }
  return props;
}

export function makePromenadeArt(scene) {
  const props=readProps(scene);
  // Fit the individual props exactly as on the beach prototype, then batch them.
  const boardwalk=model(props,({prop,solid,box,decal})=>{
    box(0,-.17,-6,10,.32,32,'#97816c');
    for(let i=0;i<16;i++)decal('boards',0,0,9-i*2,10,2,0,-Math.PI/2);
    function item(name,x,z,yaw,height,blocking=true){
      const g=props[name];g.computeBoundingBox();
      const bounds=g.boundingBox,size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
      const scale=height/size.y,cs=Math.cos(yaw),sn=Math.sin(yaw);
      prop(name,x-scale*(center.x*cs+center.z*sn),-bounds.min.y*scale,
        z-scale*(center.z*cs-center.x*sn),scale,yaw);
      if(blocking)solid(x,z,size.x*scale,size.z*scale,yaw,height<1?height:undefined);
    }
    item('Menu',1.45,-11.3,.2,.96);item('Aloe',4.35,-11.8,0,.62);
    decal('menu',1.475,.477,-11.18,.42,.73,.2,-.2095);
    decal('cafe',.45,.62,-14.605,1.06,.27);
    for(const [x,z,angle,h] of [[-2.7,-9.1,.2,2.50],[2.7,-6.8,-.3,2.60]]){
      item('Parasol',x,z,angle,h,false);
    }
    item('Bench',-4.25,2.8,-Math.PI/2,.84);
    item('Bench',-4.25,-5.7,-Math.PI/2,.84,false);
    item('Ring',-4.65,-2.8,1.4,1.42);
  });
  const result={boardwalk,
    material:new T.MeshLambertMaterial({map:atlas(),vertexColors:true}),
    cafe:model(props,makeCafe),court:model(props,makeCourt),
    beachBench:model(props,({prop,solid})=>benchParts(prop,solid)),
    ring:model(props,makeRing),towel:model(props,makeTowel),
  };
  for(const part of Object.values(props))part.dispose();
  return result;
}
