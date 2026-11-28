import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import sedanURL from './assets/cars/fin-tail-sedan.glb';
import wagonURL from './assets/cars/classic-station-wagon.glb';
import promenadeURL from './assets/promenade.glb';
import rowboatURL from './assets/rowboat.glb';
import yachtURL from './assets/sailing-yacht.glb';

import acaciaURL from './assets/gardens/acacia-tree.glb';
import cypressURL from './assets/gardens/italian-cypress.glb';
import shrubURL from './assets/gardens/flowering-shrub.glb';
import lifeguardURL from './assets/stops/lifeguard.glb';
import boardsURL from './assets/stops/boards.glb';
import pumpURL from './assets/stops/pump.glb';
import kioskURL from './assets/stops/kiosk.glb';

import courtFloorURL from './assets/street/basketball-court.glb';
import basketHoopURL from './assets/street/basketball-hoop.glb';
import gameBallURL from './assets/street/basketball.glb';
import railURL from './assets/street/pedestrian-guardrail-straight.glb';
import bakeryURL from './assets/street/bakers-awning-stall.glb';
import bananaURL from './assets/street/banana-plant.glb';
import strelitziaURL from './assets/street/bird-of-paradise-plant.glb';
import utilityCoverURL from './assets/street/anti-slip-manhole-cover.glb';
import parkingSignURL from './assets/street/parking-sign.glb';
import noEntryURL from './assets/street/no-entry-sign.glb';
import speedSignURL from './assets/street/speed-limit-sign.glb';
import advertTowerURL from './assets/street/billboard-tower.glb';
import buildingSiteURL from './assets/street/concrete-frame-build.glb';

import herbBoxURL from './assets/street/foam-box-herb-planter.glb';
import onionBoxURL from './assets/street/foam-box-spring-onion-planter.glb';
import foodCartURL from './assets/street/street-food-stall-cart.glb';
import signalURL from './assets/street/traffic-light.glb';
import picnicTableURL from './assets/street/picnic-table.glb';
import watercraftURL from './assets/street/personal-watercraft.glb';
import loungerURL from './assets/street/sun-lounger.glb';

import marketHall from './assets/market/railway-station.glb';
import marketCart from './assets/market/wire-shopping-trolley.glb';
import marketNested from './assets/market/nested-shopping-trolley-row.glb';
import marketTill from './assets/market/checkout-counter.glb';
import marketFridge from './assets/market/glass-door-fridge-row.glb';
import marketShelf from './assets/market/grocery-shelf-run.glb';
import marketDairy from './assets/market/multideck-dairy-chiller.glb';
import marketBaskets from './assets/market/stacked-shopping-baskets.glb';
import marketBench from './assets/market/leather-banquette-bench.glb';
import marketTable from './assets/market/marble-bistro-table.glb';
import marketGalleryBench from './assets/market/gallery-bench.glb';

import marketCoffeeCounter from './assets/market/coffee-bar-counter.glb';
import marketEspresso from './assets/market/espresso-machine.glb';
import marketSideboard from './assets/market/restaurant-server-station.glb';
import marketChair from './assets/market/bentwood-cafe-chair.glb';

import farmCorn from './assets/farm/corn-row.glb';
import farmPotatoes from './assets/farm/potato-plant.glb';
import farmSunflowers from './assets/farm/sunflower-patch.glb';
import farmCow from './assets/farm/dairy-cow.glb';
import farmSheep from './assets/farm/sheep.glb';
import farmTractor from './assets/farm/farm-tractor.glb';
import farmBarn from './assets/farm/hay-barn.glb';
import farmWell from './assets/farm/frontier-stone-well.glb';
import farmScarecrow from './assets/farm/scarecrow.glb';
import farmBale from './assets/farm/square-straw-bale.glb';
import farmBeds from './assets/farm/tilled-vegetable-bed.glb';
import farmWheelbarrow from './assets/farm/wheelbarrow.glb';
import farmBucket from './assets/farm/wooden-apple-bucket.glb';
import farmCan from './assets/farm/watering-can.glb';
import farmFence from './assets/farm/roundpole-fence.glb';
import farmGate from './assets/farm/steel-field-gate.glb';

const streetAndBeach={
  herbBox:herbBoxURL, onionBox:onionBoxURL, foodCart:foodCartURL, signal:signalURL,
  picnicTable:picnicTableURL, watercraft:watercraftURL, lounger:loungerURL,
};

export async function prepareStreetGraphics(renderer,scene,camera,models) {
  // Upload the small atlases and compile the instanced variants while the rider loads.
  const samples=new T.Group(), materials=new Set(), textures=new Set();
  for(const key of Object.keys(streetAndBeach))for(const [geometry,material] of models[key]){
    if(materials.has(material))continue;
    materials.add(material);
    if(material.map)textures.add(material.map);
    if(material.emissiveMap)textures.add(material.emissiveMap);
    const sample=new T.InstancedMesh(geometry,material,1);
    sample.receiveShadow=true;
    samples.add(sample);
  }
  try {
    for(const texture of textures)renderer.initTexture(texture);
    await renderer.compileAsync(samples,camera,scene);
  } finally {
    for(const mesh of samples.children)mesh.dispose();
  }
}

export async function loadSceneryModels() {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  async function parts(url, normalizeCar = true) {
    return meshParts((await loader.loadAsync(url)).scene, normalizeCar);
  }
  function meshParts(scene, normalizeCar, castShadow = true) {
    scene.updateWorldMatrix(true,true);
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
      meshes.push([mesh.geometry, material, castShadow && !material.transparent,
        unit.clone().multiply(mesh.matrixWorld), material.name==='Enamel']);
    });
    return meshes;
  }
  const objects={
    marketHall, marketCart, marketNested, marketTill, marketFridge, marketShelf, marketDairy, marketBaskets, marketBench, marketTable,
    marketCoffeeCounter, marketEspresso, marketSideboard, marketChair, marketGalleryBench,
    farmCorn, farmPotatoes, farmSunflowers, farmTractor, farmBarn, farmWell,
    farmScarecrow, farmBale, farmBeds, farmWheelbarrow, farmBucket, farmCan, farmFence, farmGate,
    ...streetAndBeach,
    lagoonRowboat:rowboatURL, lifeguard:lifeguardURL, boards:boardsURL, pump:pumpURL, gasKiosk:kioskURL,
    acacia:acaciaURL, cypress:cypressURL, floweringShrub:shrubURL,
    courtFloor:courtFloorURL, basketHoop:basketHoopURL, gameBall:gameBallURL, rail:railURL,
    bakery:bakeryURL, banana:bananaURL, strelitzia:strelitziaURL, utilityCover:utilityCoverURL,
    parkingSign:parkingSignURL, noEntry:noEntryURL, speedSign:speedSignURL,
    advertTower:advertTowerURL, buildingSite:buildingSiteURL,
  };
  const [props,parkedSedan,parkedWagon,promenade,yacht,cow,sheep]=await Promise.all([
    Promise.all(Object.entries(objects).map(async ([key,url])=>[key,await parts(url,false)])),
    parts(sedanURL),parts(wagonURL),loader.loadAsync(promenadeURL),loader.loadAsync(yachtURL),loader.loadAsync(farmCow),loader.loadAsync(farmSheep),
  ]);
  // Both rigs use the same hull and deck. The water shader does not sample shadow maps.
  for (const key of ['yachtBody','yachtSet','yachtFurled']) {
    props.push([key,meshParts(yacht.scene.getObjectByName(key),false,false)]);
  }
  return {...Object.fromEntries(props),livestock:{farmCow:cow,farmSheep:sheep},parkedSedan,parkedWagon,promenadeModels:promenade.scene};
}
