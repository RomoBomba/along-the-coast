import * as T from 'three';

// Keep a short ribbon in one draw call. Each slot contains an independent quad,
// so separate slides never connect when the buffer wraps around.
export function makeSkidTrail(scene) {
  const capacity=192, lifetime=4, halfWidth=.075;
  const geometry=new T.BufferGeometry();
  const positions=new T.Float32BufferAttribute(new Float32Array(capacity*12),3);
  const colors=new T.Uint8BufferAttribute(new Uint8Array(capacity*16).fill(255),4,true);
  geometry.setAttribute('position',positions.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('color',colors.setUsage(T.DynamicDrawUsage));
  const indices=[];
  for(let i=0;i<capacity;i++){
    const v=i*4;
    indices.push(v,v+1,v+2,v+2,v+1,v+3);
  }
  geometry.setIndex(indices);
  const material=new T.MeshBasicMaterial({color:0x302a29,vertexColors:true,transparent:true,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.visible=false;
  scene.add(mesh);

  const born=new Float64Array(capacity);
  let slot=0,count=0,originS=0,joined=false,tracking=false;
  let lastX=0,lastY=0,lastS=0,lastSideX=0,lastSideZ=0,lastTime=0;
  function clear(){
    count=slot=0;
    joined=tracking=mesh.visible=false;
    geometry.setDrawRange(0,0);
  }
  return {
    clear,
    lift(){ tracking=joined=false; },
    contact(x,y,s,time){
      if(tracking){
        const dx=x-lastX,ds=s-lastS,length=Math.hypot(dx,ds);
        if(length<.24)return;
        if(count===0)originS=lastS;
        const sideX=halfWidth*ds/length,sideZ=halfWidth*dx/length;
        if(!joined){lastSideX=sideX;lastSideZ=sideZ;}
        const v=slot*4;
        positions.setXYZ(v,lastX-lastSideX,lastY+.012,originS-lastS-lastSideZ);
        positions.setXYZ(v+1,lastX+lastSideX,lastY+.012,originS-lastS+lastSideZ);
        positions.setXYZ(v+2,x-sideX,y+.012,originS-s-sideZ);
        positions.setXYZ(v+3,x+sideX,y+.012,originS-s+sideZ);
        positions.needsUpdate=true;
        lastSideX=sideX;lastSideZ=sideZ;
        born[slot]=lastTime=time;
        slot=(slot+1)%capacity;
        count=Math.min(capacity,count+1);
        geometry.setDrawRange(0,count*6);
        joined=true;
      }
      tracking=true;
      lastX=x;lastY=y;lastS=s;
    },
    draw(viewerS,time){
      if(!count)return;
      if(time-lastTime>=lifetime){clear();return;}
      mesh.position.z=viewerS-originS;
      mesh.visible=true;
      for(let i=0;i<count;i++){
        const alpha=Math.round(115*T.MathUtils.clamp((born[i]+lifetime-time)/1.6,0,1));
        const first=i*16+3;
        for(let j=first;j<first+16;j+=4)colors.array[j]=alpha;
      }
      colors.needsUpdate=true;
    }
  };
}
