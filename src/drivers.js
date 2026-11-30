import * as T from 'three';

// All six seated poses have their hands at this wheel centre in the original sedan.
const reference=new T.Vector3(.37,.915,.245);
const wheels={
  'police-car':[.37,.91,.05], 'city-bus':[.72,1.21,4.97], 'fire-engine':[.73,2.13,4.69],
};

export function makeDriverView(scene,models,carUnits) {
  const seats={...carUnits};
  for(const [key,[x,y,z]] of Object.entries(wheels)){
    seats[key]=new T.Matrix4().makeTranslation(x-reference.x,y-reference.y,z-reference.z);
  }
  // One draw per visible face, across parked vehicles, the bus and both traffic lanes.
  const batches=models.map(source=>{
    const mesh=new T.InstancedMesh(source.geometry,source.material,32);
    mesh.name='Cabin occupants';mesh.frustumCulled=false;mesh.visible=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.receiveShadow=true;scene.add(mesh);
    return mesh;
  });
  const fitted=Object.fromEntries(Object.entries(seats).map(([key,seat])=>
    [key,models.map(m=>seat.clone().multiply(m.matrixWorld))]));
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
      matrix.multiplyMatrices(pose,fitted[key][id]);matrix.elements[14]+=offsetZ;
      const mesh=batches[id];mesh.setMatrixAt(mesh.count++,matrix);
    },
    finish(){
      for(const mesh of batches){mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;}
    }
  };
}
