import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import sedanURL from './assets/cars/fin-tail-sedan.glb';
import wagonURL from './assets/cars/classic-station-wagon.glb';
import promenadeURL from './assets/promenade.glb';
import rowboatURL from './assets/rowboat.glb';

import acaciaURL from './assets/gardens/acacia-tree.glb';
import cypressURL from './assets/gardens/italian-cypress.glb';
import shrubURL from './assets/gardens/flowering-shrub.glb';
import lifeguardURL from './assets/stops/lifeguard.glb';
import boardsURL from './assets/stops/boards.glb';
import pumpURL from './assets/stops/pump.glb';
import kioskURL from './assets/stops/kiosk.glb';

export async function loadSceneryModels() {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  async function parts(url, normalizeCar = true) {
    const {scene}=await loader.loadAsync(url);
    scene.updateMatrixWorld(true);
    const unit=new T.Matrix4();
    if (normalizeCar) {
      const bounds=new T.Box3().setFromObject(scene);
      const center=bounds.getCenter(new T.Vector3()), size=bounds.getSize(new T.Vector3());
      // Unit footprint, wheels at ground level, nose towards the projection screen (-Z).
      unit.makeScale(-1/size.x,1/size.y,-1/size.z)
        .multiply(new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
    }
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
  const [parkedSedan,parkedWagon,lagoonRowboat,promenade,lifeguard,boards,pump,gasKiosk,acacia,cypress,floweringShrub]=await Promise.all([
    parts(sedanURL),parts(wagonURL),parts(rowboatURL,false),loader.loadAsync(promenadeURL),
    parts(lifeguardURL,false),parts(boardsURL,false),parts(pumpURL,false),parts(kioskURL,false),
    parts(acaciaURL,false),parts(cypressURL,false),parts(shrubURL,false),
  ]);
  return {parkedSedan,parkedWagon,lagoonRowboat,lifeguard,boards,pump,gasKiosk,acacia,cypress,floweringShrub,promenadeModels:promenade.scene};
}
