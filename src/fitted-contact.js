import {Box3,Matrix4,Vector3} from 'three';
import {boxObstacle} from './collision.js';

// Clip the actual triangles into height and length slices. A slice fills the
// space between the two sides of the hull or canvas, including its interior.
function clip(points,axis,edge,sign){
  const result=[];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const inside=(a[axis]-edge)*sign>=0;
    if(inside)result.push(a);
    if(inside!==((b[axis]-edge)*sign>=0))
      result.push(a.clone().lerp(b,(edge-a[axis])/(b[axis]-a[axis])));
  }
  return result;
}

export function fitContact(parts,step){
  const cells=new Map();
  for(const [geometry,,,matrix] of parts){
    const pos=geometry.attributes.position,index=geometry.index;
    const vertices=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(matrix));
    for(let i=0;i<(index?.count??pos.count);i+=3){
      const tri=[0,1,2].map(j=>vertices[index?index.getX(i+j):i+j]);
      const lo=Math.floor(Math.min(...tri.map(v=>v.y))/step),hi=Math.floor(Math.max(...tri.map(v=>v.y))/step);
      for(let layer=lo;layer<=hi;layer++){
        const band=clip(clip(tri,'y',layer*step,1),'y',(layer+1)*step,-1);
        if(!band.length)continue;
        const first=Math.floor(Math.min(...band.map(v=>v.z))/step),last=Math.floor(Math.max(...band.map(v=>v.z))/step);
        for(let row=first;row<=last;row++){
          const strip=clip(clip(band,'z',row*step,1),'z',(row+1)*step,-1);
          if(!strip.length)continue;
          const key=layer+','+row;
          if(!cells.has(key))cells.set(key,{min:new Vector3(Infinity,Infinity,Infinity),max:new Vector3(-Infinity,-Infinity,-Infinity)});
          const cell=cells.get(key);
          for(const p of strip){cell.min.min(p);cell.max.max(p);}
        }
      }
    }
  }
  return [...cells.values()];
}

// Packed town meshes already share one local coordinate system.
export function fitPackedContact(packed,step,orientation=new Matrix4()){
  return fitContact(packed.children.map(mesh=>[mesh.geometry,,,orientation]),step);
}

export function transformContact(cells,matrix){
  return cells.map(({min,max})=>new Box3(min.clone(),max.clone()).applyMatrix4(matrix));
}

export function placeContact(cells,x,s,y,scale,yaw){
  const c=Math.cos(yaw),n=Math.sin(yaw);
  const pieces=cells.map(({min,max})=>{
    const u=(min.x+max.x)*scale/2,v=(min.z+max.z)*scale/2;
    return {...boxObstacle(x+u*c+v*n,s+u*n-v*c,(max.x-min.x)*scale,(max.z-min.z)*scale,yaw),
      bottom:y+min.y*scale,top:y+max.y*scale};
  });
  const reach=Math.max(...cells.map(({min,max})=>Math.hypot(Math.max(-min.x,max.x),Math.max(-min.z,max.z))))*scale;
  return {x,distance:s,reach,pieces};
}
