import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import sedanURL from './assets/cars/fin-tail-sedan.glb';
import wagonURL from './assets/cars/classic-station-wagon.glb';

export async function loadParkedCars() {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  async function parts(url) {
    const {scene}=await loader.loadAsync(url);
    scene.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(scene);
    const center=bounds.getCenter(new T.Vector3()), size=bounds.getSize(new T.Vector3());
    // Unit footprint, wheels at ground level, nose towards the projection screen (-Z).
    const unit=new T.Matrix4().makeScale(-1/size.x,1/size.y,-1/size.z)
      .multiply(new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
    const meshes=[];
    scene.traverse(mesh=>{
      if (!mesh.isMesh) return;
      const material=mesh.material;
      if (material.transparent) {
        material.depthWrite=false;
        material.forceSinglePass=true;
      }
      meshes.push([mesh.geometry, material, !material.transparent,
        unit.clone().multiply(mesh.matrixWorld), material.name==='Enamel']);
    });
    return meshes;
  }
  const [parkedSedan,parkedWagon]=await Promise.all([parts(sedanURL),parts(wagonURL)]);
  return {parkedSedan,parkedWagon};
}
