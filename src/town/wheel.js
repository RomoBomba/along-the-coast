import * as T from 'three';
import {compact} from './render.js';
import {wheelSite} from './layout.js';
export function wheel(scene,source){
  const model=source.clone(),rotor=model.getObjectByName('wheel'),anchors=[],cars=[];
  const nodes=rotor.children.filter(o=>/^gondola_\d+$/.test(o.name));
  nodes.forEach((o,i)=>{if(i<3)cars.push(compact(o));anchors.push(o.position.clone());o.removeFromParent();});
  // A pin runs through both sides of the rim at every gondola pivot.
  const axle=new T.CylinderGeometry(.125,.125,3.82,12).rotateX(Math.PI/2);
  const steel=new T.MeshStandardMaterial({color:'#768185',roughness:.64});
  for(const pivot of anchors){
    const pin=new T.Mesh(axle,steel);pin.position.copy(pivot);rotor.add(pin);
  }
  const rim=compact(rotor);rim.position.copy(rotor.position);rotor.removeFromParent();axle.dispose();const root=compact(model);
  root.add(rim);root.position.set(wheelSite.x,.16,wheelSite.z);root.scale.setScalar(wheelSite.scale);root.rotation.y=wheelSite.angle;scene.add(root);
  const orbitRadius=Math.max(...anchors.map(p=>p.length()));
  const sets=cars.map((group,i)=>group.children.map(part=>{
    const m=new T.InstancedMesh(part.geometry,part.material,anchors.filter((_,j)=>j%3===i).length);
    part.geometry.computeBoundingSphere();
    const extent=part.geometry.boundingSphere;
    m.boundingSphere=new T.Sphere(rim.position.clone(),orbitRadius+extent.center.length()+extent.radius);
    root.add(m);return m;}));
  const mat=new T.Matrix4();return t=>{const a=t*.055,c=Math.cos(a),s=Math.sin(a);rim.rotation.z=a;
    anchors.forEach((p,i)=>{mat.makeTranslation(rim.position.x+c*p.x-s*p.y,rim.position.y+s*p.x+c*p.y,rim.position.z+p.z);
      for(const m of sets[i%3])m.setMatrixAt(Math.floor(i/3),mat);});for(const arr of sets)for(const m of arr)m.instanceMatrix.needsUpdate=true;
  };
}
