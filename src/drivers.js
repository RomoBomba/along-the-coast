import * as T from 'three';

// All six seated poses have their hands at this wheel centre in the original sedan.
const reference=new T.Vector3(.37,.915,.245);
const wheels={
  'police-car':[.37,.91,.05], 'city-bus':[.72,1.21,4.97], 'fire-engine':[.73,2.13,4.69],
};
// Top of the footwell below the pedals, in each vehicle model's metres.
const floors={parkedSedan:.235,parkedWagon:.235,'police-car':.30,'city-bus':.36,'fire-engine':1.38};

function seatedGeometry(source,floor){
  const original=source.geometry,positions=original.attributes.position;
  const points=new T.Float32BufferAttribute(new Float32Array(positions.count*3),3);
  const point=new T.Vector3();
  let sole=Infinity;
  for(let i=0;i<points.count;i++){
    point.fromBufferAttribute(positions,i).applyMatrix4(source.matrixWorld);
    points.setXYZ(i,point.x,point.y,point.z);
    sole=Math.min(sole,point.y);
  }
  const lift=Math.max(0,floor+.008-sole);
  // Swing the shins towards the pedals. The shoe moves as a piece and the
  // adjustment tapers into the front of the knee, clear of the seat and hands.
  const shinHeight=.38,ankleOffset=.08;
  const forward=Math.sqrt(ankleOffset**2+shinHeight**2-Math.max(0,shinHeight-lift)**2)-ankleOffset;
  const weights=new Float32Array(points.count);
  for(let i=0;i<points.count;i++){
    const y=points.getY(i),z=points.getZ(i);
    const weight=T.MathUtils.clamp((.55-y)/.44,0,1)*T.MathUtils.smoothstep(z,-.18,-.05);
    weights[i]=weight;
    points.setY(i,y+lift*weight);
    points.setZ(i,z+forward*weight);
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(original.index);
  geometry.setAttribute('position',points);
  geometry.setAttribute('uv',original.attributes.uv);
  geometry.computeVertexNormals();
  // Retain the imported shading on rigid parts, including the face and shoes.
  const normalMatrix=new T.Matrix3().getNormalMatrix(source.matrixWorld);
  const normals=geometry.attributes.normal;
  for(let i=0;i<points.count;i++)if(weights[i]===0 || weights[i]===1){
    point.fromBufferAttribute(original.attributes.normal,i).applyNormalMatrix(normalMatrix);
    normals.setXYZ(i,point.x,point.y,point.z);
  }
  return geometry;
}

export function makeDriverView(scene,models,carUnits) {
  const seats={...carUnits};
  for(const [key,[x,y,z]] of Object.entries(wheels)){
    seats[key]=new T.Matrix4().makeTranslation(x-reference.x,y-reference.y,z-reference.z);
  }
  // Parked and moving vehicles with the same footwell share the fitted meshes.
  const byFloor=new Map(),cabins={},batches=[];
  for(const key of Object.keys(seats)){
    const floor=floors[key]-(wheels[key] ? wheels[key][1]-reference.y : 0);
    if(!byFloor.has(floor)){
      const group=models.map(source=>{
        const mesh=new T.InstancedMesh(seatedGeometry(source,floor),source.material,32);
        mesh.name='Cabin occupants';mesh.frustumCulled=false;mesh.visible=false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.receiveShadow=true;scene.add(mesh);
        return mesh;
      });
      byFloor.set(floor,group);
      batches.push(...group);
    }
    cabins[key]=byFloor.get(floor);
  }
  const matrix=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),1);
  let eye,frustum;
  return {
    begin(camera,viewFrustum){
      eye=camera.position;frustum=viewFrustum;
      for(const mesh of batches)mesh.count=0;
    },
    put(key,id,pose,offsetZ=0){
      bounds.center.setFromMatrixPosition(pose);bounds.center.z+=offsetZ;
      // The reference point is the vehicle centre. Include the nose of long vehicles.
      bounds.radius=key==='city-bus'?7:key==='fire-engine'?6:4;
      if(bounds.center.distanceToSquared(eye)>115**2 || !frustum.intersectsSphere(bounds))return;
      matrix.multiplyMatrices(pose,seats[key]);matrix.elements[14]+=offsetZ;
      const mesh=cabins[key][id];mesh.setMatrixAt(mesh.count++,matrix);
    },
    finish(){
      for(const mesh of batches){mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;}
    }
  };
}
