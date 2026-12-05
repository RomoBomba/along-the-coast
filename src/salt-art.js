import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

function texture(style){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');let seed=82931;
  const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  ctx.fillStyle=style==='wood'?'#bcaa8f':'#c3c0ae';ctx.fillRect(0,0,256,256);
  if(style==='wood'){
    for(let i=0;i<1100;i++){
      const x=rnd()*256,y=rnd()*256;ctx.strokeStyle=rnd()<.48?'rgba(246,236,205,.14)':'rgba(57,42,35,.18)';
      ctx.lineWidth=.2+rnd();ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+7,y-1,x+23,y+2,x+8+rnd()*99,y);ctx.stroke();
    }
    for(let i=0;i<6;i++){const x=rnd()*256,y=rnd()*256;for(let j=1;j<=4;j++){ctx.beginPath();ctx.ellipse(x,y,j*2.7,j*.75,.04,0,Math.PI*2);ctx.strokeStyle='rgba(77,51,36,.22)';ctx.stroke();}}
  }else{
    for(let i=0;i<6200;i++){const x=rnd()*256,y=rnd()*256;
      ctx.fillStyle=rnd()>.48?'rgba(85,56,40,.22)':'rgba(239,231,201,.24)';ctx.fillRect(x,y,.4+rnd()*2,.4+rnd()*2);}
    for(let i=0;i<38;i++){const x=rnd()*256,y=rnd()*256;ctx.fillStyle='rgba(122,70,43,.17)';ctx.fillRect(x,y,.9+rnd()*1.7,3+rnd()*14);}
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
export function saltArt(group,ox){
  const lists=new Map(),assets=new Set(),textures=new Set(),yAxis=new T.Vector3(0,1,0);
  const woodMap=texture('wood'),ironMap=texture('iron');textures.add(woodMap);textures.add(ironMap);
  const mat=(color,map,metalness=0,roughness=.83)=>{const m=new T.MeshStandardMaterial({color,map:map??null,metalness,roughness});assets.add(m);return m;};
  const m={wood:mat('#a18a69',woodMap),board:mat('#c6ae89',woodMap),darkWood:mat('#64594c',woodMap),
    blue:mat('#547777',ironMap,.18),edge:mat('#394d4d',ironMap,.40),iron:mat('#635b4c',ironMap,.43),
    bolt:mat('#acaa93',null,.51,.5),red:mat('#a85338',ironMap,.27),stone:mat('#c4b8a4',ironMap),
    cream:mat('#e9deba',ironMap,.1),salt:mat('#e8e4d7',ironMap),roof:mat('#778783',ironMap,.35)};
  function append(g,material,pos,rotation,scale,parent){
    const quaternion=rotation?.isQuaternion?rotation:new T.Quaternion().setFromEuler(new T.Euler(...(rotation??[0,0,0])));
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...pos),quaternion,new T.Vector3(...(scale??[1,1,1]))));
    if(parent){const mesh=new T.Mesh(g,material);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return;}
    if(!lists.has(material))lists.set(material,[]);
    const flat=g.index?g.toNonIndexed():g;if(flat!==g)g.dispose();lists.get(material).push(flat);
  }
  const box=(x,y,q,w,h,d,material,angle=0)=>append(new T.BoxGeometry(w,h,d),material,[ox+x,y,-q],[0,angle,0]);
  function rod(a,b,r,material,r2=r,sides=10,parent=null){
    const A=new T.Vector3(...a),B=new T.Vector3(...b),dir=B.clone().sub(A);
    const rot=new T.Quaternion().setFromUnitVectors(yAxis,dir.clone().normalize());
    append(new T.CylinderGeometry(r2,r,dir.length(),sides),material,A.lerp(B,.5).toArray(),rot,null,parent);
  }
  const pipe=(x,y,q,X,Y,Q,r,material,r2=r,n=10)=>rod([ox+x,y,-q],[ox+X,Y,-Q],r,material,r2,n);
  function brace(x,y,q,X,Y,Q,w,h,material){
    const a=new T.Vector3(ox+x,y,-q),b=new T.Vector3(ox+X,Y,-Q),dir=b.clone().sub(a);
    append(new T.BoxGeometry(w,dir.length(),h),material,a.lerp(b,.5).toArray(),new T.Quaternion().setFromUnitVectors(yAxis,dir.normalize()));
  }
  function sign(x,y,q,w,h,angle,draw){
    const canvas=document.createElement('canvas');canvas.width=896;canvas.height=Math.round(896*h/w);
    const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
    c.fillStyle='#284a49';c.fillRect(0,0,W,H);c.strokeStyle='#c2b598';c.lineWidth=4;c.strokeRect(10,10,W-20,H-20);
    draw(c,W,H);
    for(const xx of [20,W-20])for(const yy of [20,H-20]){c.fillStyle='#ab9d80';c.beginPath();c.arc(xx,yy,3,0,6.29);c.fill();}
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;textures.add(map);
    const enamel=mat('#ffffff',map,0,.81);
    box(x,y,q,w+.055,h+.055,.072,m.edge,angle);
    append(new T.PlaneGeometry(w,h),enamel,[ox+x+.041*Math.sin(angle),y,-q+.041*Math.cos(angle)],[0,angle,0]);
  }
  function heap(x,y,q,rx,rz,h,seed){
    const g=new T.SphereGeometry(1,32,12,0,Math.PI*2,0,Math.PI/2),p=g.attributes.position,colors=[];
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),v=p.getY(i),b=p.getZ(i),noise=Math.sin(a*7+b*3+seed)*Math.cos(b*5-a*2);
      const scale=1+.1*noise+.035*Math.sin(b*13+seed);
      p.setXYZ(i,a*rx*scale+(v*v)*.28*rx,h*(1-Math.sqrt(Math.max(0,1-v*v)))*(.96+.09*noise),b*rz*scale);
      const shade=.83+.11*(noise*.5+.5)+.07*v;colors.push(shade,shade*.99,shade*.96);
    }
    g.computeVertexNormals();g.setAttribute('color',new T.Float32BufferAttribute(colors,3));m.salt.vertexColors=true;
    append(g,m.salt,[ox+x,y,-q]);
  }
  function batchMoving(root){
    const batches=new Map();
    for(const obj of [...root.children]){
      if(!batches.has(obj.material))batches.set(obj.material,[]);
      const g=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry;
      if(g!==obj.geometry)obj.geometry.dispose();batches.get(obj.material).push(g);root.remove(obj);
    }
    for(const [material,pieces] of batches){const mesh=new T.Mesh(mergeGeometries(pieces),material);
      pieces.forEach(g=>g.dispose());mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);}
  }
  function finish(){for(const [material,pieces] of lists){const geo=mergeGeometries(pieces);
    for(const g of pieces)g.dispose();const mesh=new T.Mesh(geo,material);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);}}
  function dispose(){for(const res of [...assets,...textures])res.dispose();}
  return {m,mat,append,box,rod,pipe,brace,sign,heap,batchMoving,finish,dispose};
}
