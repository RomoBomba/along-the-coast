import * as T from 'three';
import { roadHeight } from './coastline.js';
import { carSize } from './parking.js';
import { trafficCapacity } from './traffic.js';

// Each pair shares the parked models' geometry, materials and contact shadow.
export function makeTrafficView(scene,parts) {
  const group=new T.Group(), pose=new T.Object3D(), matrix=new T.Matrix4(), tint=new T.Color();
  const frustum=new T.Frustum(), bounds=new T.Sphere(new T.Vector3(),3.4);
  function batch([geometry,material,,local,tinted],count) {
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;
    mesh.frustumCulled=false;
    mesh.receiveShadow=Boolean(local);
    group.add(mesh);
    return {mesh,local,tinted};
  }
  const bodies=Object.fromEntries(Object.keys(carSize).map(model=>[model,parts[model].map(part=>batch(part,trafficCapacity/2))]));
  const shadow=batch(parts.carShadow[0],trafficCapacity).mesh;
  scene.add(group);

  return function draw(cars,distance,camera) {
    group.visible=cars.length>0;
    if (!group.visible) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for (const mesh of group.children) mesh.count=0;
    for (const car of cars) {
      const [width,height,length]=carSize[car.model];
      const front=roadHeight(car.lane,car.s+1.48), rear=roadHeight(car.lane,car.s-1.48);
      const y=(front+rear)*.5+.018;
      bounds.center.set(car.body.x,y+height*.5,distance-car.s);
      if (!frustum.intersectsSphere(bounds)) continue;
      pose.rotation.set(car.direction*Math.atan2(front-rear,2.96),car.yaw,0,'YXZ');
      pose.position.set(car.body.x,y+.008,distance-car.s);
      pose.scale.set(width*1.30,1,length*1.10);pose.updateMatrix();
      shadow.setMatrixAt(shadow.count++,pose.matrix);
      pose.position.y=y;
      pose.scale.set(width,height,length);pose.updateMatrix();
      tint.set(car.paint);
      for (const {mesh,local,tinted} of bodies[car.model]) {
        const slot=mesh.count++;
        mesh.setMatrixAt(slot,matrix.multiplyMatrices(pose.matrix,local));
        if (tinted) mesh.setColorAt(slot,tint);
      }
    }
    for (const mesh of group.children) {
      mesh.visible=mesh.count>0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate=true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    }
  };
}
