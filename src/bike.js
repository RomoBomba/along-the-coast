import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import chopper from './assets/bikes/chopper.glb';
import cruiser from './assets/bikes/cruiser.glb';
import vintage from './assets/bikes/vintage.glb';

// Cockpit offsets are metres above and behind the midpoint of the rider's wrists.
export const bikes = [
  {id:'chopper', name:'Chopper', url:chopper, seat:[.615,.47], peg:[.25,.308,-.46], grip:[.367,.583,.119], gripAxis:[.505,.303,-.808], gripRadius:.020, cockpitOffset:[.21,.33]},
  {id:'cruiser', name:'Cruiser Motorcycle', url:cruiser, seat:[.71,.33], peg:[.23,.275,-.21], grip:[.395,.469,-.156], gripAxis:[.466,.242,-.851], gripRadius:.019, cockpitOffset:[.11,.25]},
  {id:'vintage', name:'Vintage Motorcycle', url:vintage, seat:[.752,.416], peg:[.205,.22,-.106], grip:[.341,.336,-.142], gripAxis:[.434,.196,-.879], gripRadius:.018, cockpitOffset:[.19,.32]},
];

// Slices are measured once per bike. A tyre, a grip and an exhaust can pass
// different parts of the same parked car at different heights.
function footprint(model) {
  const full=new Map(), low=new Map(), body=new Map(), upper=new Map(), mirrors=new Map();
  const postLayers=new Map();
  const heightLayers=new Map();
  const point=new T.Vector3();
  function include(bins,bin,x,s) {
    let box=bins.get(bin);
    if (!box) bins.set(bin,box=[x,x,s,s]);
    box[0]=Math.min(box[0],x); box[1]=Math.max(box[1],x);
    box[2]=Math.min(box[2],s); box[3]=Math.max(box[3],s);
  }
  model.traverse(mesh => {
    if (!mesh.isMesh || !mesh.visible) return;
    const pos=mesh.geometry.attributes.position;
    for (let i=0;i<pos.count;i++) {
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      const s=-point.z, bin=Math.floor(s/.12);
      include(full,bin,point.x,s);
      const band=Math.floor(point.y/.10);
      if(!heightLayers.has(band))heightLayers.set(band,new Map());
      include(heightLayers.get(band),bin,point.x,s);
      if (point.y<=.76) {
        include(low,bin,point.x,s);
        const layer=Math.floor(point.y/.10);
        if(!postLayers.has(layer))postLayers.set(layer,new Map());
        include(postLayers.get(layer),bin,point.x,s);
      }
      include(point.y<1 ? body : upper,bin,point.x,s);
      if (point.y>.78 && point.y<1.10) include(mirrors,bin,point.x,s);
    }
  });
  function slices(bins) {
    // Join adjacent slices; keep the true ends at the front and rear tyres.
    return [...bins].map(([bin,[left,right,rear,front]])=>[left,right,
      bins.has(bin-1)?bin*.12:rear,bins.has(bin+1)?(bin+1)*.12:front]);
  }
  const fullParts=slices(full);
  const reach=Math.max(...fullParts.map(([left,right,rear,front])=>
    Math.hypot(Math.max(-left,right),Math.max(-rear,front))));
  const postBands=Array.from(postLayers,([layer,bins])=>({bottom:layer*.10,parts:slices(bins)}));
  const heightBands=Array.from(heightLayers,([layer,bins])=>({bottom:layer*.10,top:(layer+1)*.10,parts:slices(bins)}));
  return {reach,fullParts,postBands,heightBands,lowParts:slices(low),bodyParts:slices(body),upperParts:slices(upper),mirrorParts:slices(mirrors)};
}

async function loadBike(spec,mirrorGlass) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene:model} = await loader.loadAsync(spec.url);
  model.rotation.y=Math.PI;
  model.getObjectByName('Side_Stand')?.removeFromParent();
  model.updateMatrixWorld(true);
  const profile=footprint(model);
  const container=new T.Group();
  container.add(model);
  model.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=true;
    if(o.material.name==='Mirror')o.material=mirrorGlass;
  });
  const steering=model.getObjectByName('Fork');
  const fork=new T.Group();
  steering.getWorldPosition(fork.position);
  const grips=new Map();
  for(const sign of [-1,1]){
    const [x,y,z]=spec.grip;
    grips.set(sign,steering.localToWorld(new T.Vector3(-x*sign,y,z)).sub(fork.position));
  }
  container.add(fork);
  fork.attach(steering);
  const wheels=[];
  for (const [name,parent] of [['Wheel_Front',fork],['Wheel_Rear',container]]) {
    const node=model.getObjectByName(name) ?? steering.getObjectByName(name);
    const wheel=new T.Group();
    const center=node.getWorldPosition(new T.Vector3());
    wheel.position.copy(parent.worldToLocal(center.clone()));
    parent.add(wheel);
    wheel.attach(node);
    wheels.push({wheel,axle:-center.z,radius:center.y});
  }
  const [front,rear]=wheels;
  return {spec,container,fork,grips,wheels,front:front.axle,rear:rear.axle,wheelRadius:rear.radius,profile};
}

export function makeBike(mirrorGlass) {
  const root=new T.Group(), lean=new T.Group(), cache=new Map();
  root.add(lean);
  return {
    root,lean,fork:new T.Group(),wheels:[],front:1.13,rear:-1.018,wheelRadius:.409,
    prepare(spec) {
      if(!cache.has(spec.id)) cache.set(spec.id,loadBike(spec,mirrorGlass).catch(error=>{cache.delete(spec.id);throw error;}));
      return cache.get(spec.id);
    },
    mount(rig) {
      this.container?.removeFromParent();
      Object.assign(this,rig);
      lean.add(rig.container);
    },
  };
}

export function makeContactShadow() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const glow=ctx.createRadialGradient(64,64,5,64,64,59);
  glow.addColorStop(0,'rgba(30,18,16,0.76)');
  glow.addColorStop(.40,'rgba(30,18,16,0.55)');
  glow.addColorStop(1,'rgba(30,18,16,0)');
  ctx.fillStyle=glow;
  ctx.fillRect(0,0,128,128);
  const shadow=new T.Mesh(new T.PlaneGeometry(1.62,3.8),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,opacity:.70}));
  shadow.rotation.x=-Math.PI/2;
  return shadow;
}
