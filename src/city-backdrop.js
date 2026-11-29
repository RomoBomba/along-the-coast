import * as T from 'three';
import { boxObstacle } from './collision.js';
import { CHUNK, districtIndex, groundHeight, landmarkAt, randomFor, roadCenter } from './coastline.js';

// Three facades share one atlas. The fourth tile is plain stucco for rooflines.
export function cityMaterial() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d'), rnd=randomFor(2918);
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  rect(0,0,256,256,'#e1d7c9');
  for(let style=0;style<3;style++){
    const left=(style%2)*128, top=Math.floor(style/2)*128;
    for(let floor=0;floor<8;floor++)for(let col=0;col<8;col++){
      const x=left+col*16,y=top+floor*16,light=rnd();
      const glass=light<.18?'#d4ae8d':light<.48?'#aaa2a0':'#90949b';
      if(style===0) {
        rect(x+2,y+4,11,7,glass);
        rect(x+7,y+4,1,7,'#d2c9bd');
        rect(x,y+11,16,2,'#f1e6d7');
        rect(x,y+13,16,2,'#c3b8ae');
      } else if(style===1) {
        rect(x+2,y+3,5,9,glass);rect(x+9,y+3,5,9,glass);
        rect(x+2,y+11,12,1,'#c0b5ad');
      } else {
        rect(x,y+4,16,8,glass);
        rect(x+2,y+4,1,8,'#cbc5bd');
        rect(x+14,y,2,16,'#eee2cf');
      }
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshLambertMaterial({map,vertexColors:true});
}

const facadeColors=['#c5b4a9','#c7c2b5','#b9afb3','#b7bdba','#d0b6aa','#c3c1bf'];

export function cityGeometry(index,obstacles=[]) {
  const phase=districtIndex(index), lagoon=landmarkAt(index)?.kind==='lagoon';
  const town=phase<=2 || phase===11;
  if(!town && phase!==3 && phase!==10 && !lagoon)return null;
  const start=index*CHUNK, rnd=randomFor(Math.imul(index,952771)+1978541);
  const pos=[],normal=[],uv=[],colors=[],indices=[];
  function face(a,b,c,d,n,tile,columns,floors,tint) {
    const i=pos.length/3;
    pos.push(...a,...b,...c,...d);
    const u=(tile%2)*.5+1/256, v=.5-Math.floor(tile/2)*.5+1/256;
    const w=columns/16-2/256,h=floors/16-2/256;
    uv.push(u,v,u+w,v,u+w,v+h,u,v+h);
    for(let k=0;k<4;k++){normal.push(...n);colors.push(tint.r,tint.g,tint.b);}
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function block(x,y,z,w,h,d,style,tint) {
    const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,top=y+h;
    const a=[x0,y,z1], b=[x1,y,z1], c=[x1,y,z0], e=[x0,y,z0];
    const A=[x0,top,z1],B=[x1,top,z1],C=[x1,top,z0],E=[x0,top,z0];
    const bays=size=>Math.max(1,Math.min(8,Math.round(size/2.85)));
    const floors=Math.min(8,Math.max(1,Math.round(h/2.75)));
    face(a,b,B,A,[0,0,1],style,bays(w),floors,tint);
    face(b,c,C,B,[1,0,0],style,bays(d),floors,tint);
    face(c,e,E,C,[0,0,-1],style,bays(w),floors,tint);
    face(e,a,A,E,[-1,0,0],style,bays(d),floors,tint);
    face(A,B,C,E,[0,1,0],3,1,1,tint);
  }
  for(let row=0;row<2;row++) {
    const count=town?(row?4:3):lagoon?(row?4:2):(row?3:2);
    const spacing=CHUNK/count;
    for(let i=0;i<count;i++){
      const s=start+spacing*(i+.5)+(rnd()-.5)*spacing*.11;
      const lateral=(lagoon?94:72)+row*35+rnd()*10;
      const x=roadCenter(s)+lateral,z=start-s;
      const w=10+rnd()*10,d=spacing*(.54+rnd()*.27);
      const base=groundHeight(lateral,s)-.5;
      const floors=2+Math.floor(rnd()*(town?5:3))+row*(town?2:1);
      const h=floors*2.75,style=Math.floor(rnd()*3);
      const tint=new T.Color(facadeColors[Math.floor(rnd()*facadeColors.length)]);
      block(x,base,z,w,h,d,style,tint);
      obstacles.push(boxObstacle(x,s,w,d));
      if(style===0 || style===2)block(x,base+h,z,w+.4,.4,d+.5,3,tint);
      if(rnd()<.67) {
        const high=floors>=5 && rnd()<.55;
        block(x+w*.08,base+h+.02,z-d*.07,w*(high?.72:.37),high?4.1:1.35,d*(high?.75:.34),high?style:3,tint);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  for(const [key,values,size] of [['position',pos,3],['normal',normal,3],['uv',uv,2],['color',colors,3]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(values,size));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}
