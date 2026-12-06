import {loadPeople} from './people-assets.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import sedanURL from './assets/cars/fin-tail-sedan.glb';
import wagonURL from './assets/cars/classic-station-wagon.glb';
import promenadeURL from './assets/promenade.glb';
import rowboatURL from './assets/rowboat.glb';
import yardSpeedboat from './assets/boatyard/speedboat.glb';
import radioRoom from './assets/radio-station/control-room.glb';
import radioDesk from './assets/radio-station/mic-desk.glb';
import radioTower from './assets/radio-station/tower.glb';
import radioDrums from './assets/radio-station/drum-kit.glb';
import radioAmp from './assets/radio-station/tube-combo-guitar-amp.glb';
import radioStand from './assets/radio-station/folding-guitar-stand.glb';
import radioGuitar from './assets/radio-station/sunburst-electric-guitar.glb';
import radioRug from './assets/radio-station/shaggy-area-rug.glb';
import yardTrawler from './assets/boatyard/fishing-trawler.glb';
import yardShoreBoat from './assets/boatyard/rowboat.glb';
import yardDrumTeal from './assets/boatyard/steel-drum.glb';
import yardDrumRed from './assets/boatyard/steel-drum-red.glb';
import yardDrumYellow from './assets/boatyard/steel-drum-yellow.glb';
import yardKeg from './assets/boatyard/hooped-powder-keg.glb';
import yardFishTable from './assets/boatyard/fishmongers-table.glb';
import yardBuoy from './assets/boatyard/buoy.glb';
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

import keeperFireplace from './assets/detours/great-hall-fireplace.glb';
import yardBlock from './assets/detours/chopping-block.glb';
import yardThorn from './assets/detours/dead-thornbush.glb';
import yardCorn from './assets/detours/dry-corn-row.glb';
import yardBoard from './assets/detours/frontier-notice-board.glb';
import keeperStand from './assets/detours/nightstand.glb';
import keeperCandles from './assets/detours/brass-candelabra.glb';
import keeperBookcase from './assets/detours/library-oak-bookcase.glb';
import towerTable from './assets/detours/dining-table.glb';
import towerChair from './assets/detours/dining-chair.glb';
import towerMoss from './assets/detours/hanging-moss-drape.glb';
import keeperChair from './assets/detours/armchair.glb';
import keeperTable from './assets/detours/round-steel-street-table.glb';
import keeperBooks from './assets/detours/lying-book-stack.glb';
import keeperPot from './assets/detours/blue-enamel-coffee-pot.glb';
import keeperMug from './assets/detours/blue-enamel-mug.glb';
import keeperRug from './assets/detours/persian-wool-rug.glb';
import shoreStoneA from './assets/detours/granite-pond-edge-stone-2.glb';
import shoreStoneB from './assets/detours/granite-pond-edge-stone-3.glb';
import shoreTomato from './assets/detours/caged-tomato-plant.glb';
import campRing from './assets/detours/campfire-ring.glb';
import campTent from './assets/detours/camping-tent.glb';
import campTrout from './assets/detours/galvanized-bucket-with-trout.glb';
import campBag from './assets/detours/rolled-sleeping-bag.glb';
import campHatchet from './assets/detours/camp-hatchet.glb';
import campFilter from './assets/detours/pump-water-filter.glb';
import routeTower from './assets/detours/lighthouse.glb';
import routeLoader from './assets/detours/wheel-loader.glb';
import routeCutting from './assets/detours/road-cutting.glb';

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

import pitGarage from './assets/kart/pit-garage.glb';
import kartGate from './assets/kart/start-gantry.glb';
import kartTyres from './assets/kart/tyre-barrier.glb';
import kartSpare from './assets/kart/race-tyre-stack.glb';
import kartMarshal from './assets/kart/marshal-post.glb';
import kartJack from './assets/kart/pit-jack.glb';
import kartRacer from './assets/kart/racing-kart.glb';
import kartTrolley from './assets/kart/kart-on-trolley.glb';
const warmupModels={
  herbBox:herbBoxURL, onionBox:onionBoxURL, foodCart:foodCartURL, signal:signalURL,
  picnicTable:picnicTableURL, watercraft:watercraftURL, lounger:loungerURL,
  pitGarage,kartGate,kartTyres,kartSpare,kartMarshal,kartJack,kartRacer,kartTrolley,
};

export async function prepareSceneryGraphics(renderer,scene,camera,models) {
  // Compile the same instanced materials the road chunks draw, while the rider loads.
  const samples=new T.Group(), materials=new Set(), textures=new Set();
  for(const key of Object.keys(warmupModels)){
    for(const [geometry,material,,,tinted] of models[key]){
      if(materials.has(material))continue;
      materials.add(material);
      for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
      const sample=new T.InstancedMesh(geometry,material,1);
      if(tinted)sample.setColorAt(0,new T.Color(0xffffff));
      sample.receiveShadow=true;
      samples.add(sample);
    }
  }
  try {
    for(const texture of textures)renderer.initTexture(texture);
    await renderer.compileAsync(samples,camera,scene);
    // Three queries the linked program's uniforms and attributes on its first draw.
    // Resolve that driver round trip here too, before the player reaches the track.
    for(const material of materials)renderer.properties.get(material).currentProgram.getUniforms();
  } finally {
    for(const mesh of samples.children)mesh.dispose();
  }
}

export async function loadSceneryModels() {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const carUnits={};
  async function parts(url, normalizeCar) {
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
      carUnits[normalizeCar]=unit;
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
    radioRoom,radioDesk,radioTower,radioDrums,radioAmp,radioStand,radioGuitar,radioRug,
    yardSpeedboat,yardTrawler,yardBuoy,yardShoreBoat,yardDrumTeal,yardDrumRed,yardDrumYellow,yardKeg,yardFishTable,
    routeTower,routeLoader,routeCutting,
    keeperFireplace, keeperChair, keeperTable, keeperBooks, keeperPot, keeperMug, keeperRug,
    keeperStand, keeperCandles, keeperBookcase, towerTable, towerChair, towerMoss,
    yardBlock, yardThorn, yardCorn, yardBoard,
    shoreStoneA, shoreStoneB, shoreTomato, campRing, campTent, campTrout, campBag, campHatchet, campFilter,
    marketHall, marketCart, marketNested, marketTill, marketFridge, marketShelf, marketDairy, marketBaskets, marketBench, marketTable,
    marketCoffeeCounter, marketEspresso, marketSideboard, marketChair, marketGalleryBench,
    farmCorn, farmPotatoes, farmSunflowers, farmTractor, farmBarn, farmWell,
    farmScarecrow, farmBale, farmBeds, farmWheelbarrow, farmBucket, farmCan, farmFence, farmGate,
    ...warmupModels,
    lagoonRowboat:rowboatURL, lifeguard:lifeguardURL, boards:boardsURL, pump:pumpURL, gasKiosk:kioskURL,
    acacia:acaciaURL, cypress:cypressURL, floweringShrub:shrubURL,
    courtFloor:courtFloorURL, basketHoop:basketHoopURL, gameBall:gameBallURL, rail:railURL,
    bakery:bakeryURL, banana:bananaURL, strelitzia:strelitziaURL, utilityCover:utilityCoverURL,
    parkingSign:parkingSignURL, noEntry:noEntryURL, speedSign:speedSignURL,
    advertTower:advertTowerURL, buildingSite:buildingSiteURL,
  };
  const [props,parkedSedan,parkedWagon,promenade,yacht,cow,sheep,people]=await Promise.all([
    Promise.all(Object.entries(objects).map(async ([key,url])=>[key,await parts(url,false)])),
    parts(sedanURL,'parkedSedan'),parts(wagonURL,'parkedWagon'),loader.loadAsync(promenadeURL),loader.loadAsync(yachtURL),loader.loadAsync(farmCow),loader.loadAsync(farmSheep),loadPeople(loader),
  ]);
  // Both rigs use the same hull and deck. The water shader does not sample shadow maps.
  for (const key of ['yachtBody','yachtSet','yachtFurled']) {
    props.push([key,meshParts(yacht.scene.getObjectByName(key),false,false)]);
  }
  return {...Object.fromEntries(props),carUnits,people,livestock:{farmCow:cow,farmSheep:sheep},parkedSedan,parkedWagon,promenadeModels:promenade.scene};
}
