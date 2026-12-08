import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import {bikeFootprint} from './bike-footprint.js';
import chopper from './assets/bikes/chopper.glb';
import cruiser from './assets/bikes/cruiser.glb';
import vintage from './assets/bikes/vintage.glb';

// Cockpit offsets are metres above and behind the midpoint of the rider's wrists.
export const bikes = [
  {id:'chopper', name:'Chopper', url:chopper, seat:[.615,.47], peg:[.27,.308,-.345], grip:[.367,.583,.119], gripAxis:[.505,.303,-.808], gripRadius:.020, cockpitOffset:[.21,.33]},
  {id:'cruiser', name:'Cruiser Motorcycle', url:cruiser, seat:[.71,.39], peg:[.23,.275,-.21], grip:[.395,.469,-.156], gripAxis:[.466,.242,-.851], gripRadius:.019, cockpitOffset:[.11,.25]},
  {id:'vintage', name:'Vintage Motorcycle', url:vintage, seat:[.763,.416], peg:[.205,.232,-.106], grip:[.341,.336,-.142], gripAxis:[.434,.196,-.879], gripRadius:.018, cockpitOffset:[.19,.32]},
];

async function loadBike(spec,mirrorGlass) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene:model} = await loader.loadAsync(spec.url);
  model.rotation.y=Math.PI;
  model.getObjectByName('Side_Stand')?.removeFromParent();
  model.updateMatrixWorld(true);
  const profile=bikeFootprint(model);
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
  // Keep the frame, steered front assembly and rear tyre separate. Only hull
  // vertices are retained, measured once before the rider is attached.
  const crashHulls=container.children.map(part=>{
    const hull=new ConvexHull().setFromObject(part),points=new Set();
    for(const face of hull.faces){
      let edge=face.edge;
      do{points.add(edge.head().point);edge=edge.next;}while(edge!==face.edge);
    }
    if(part===fork)for(const p of points)fork.worldToLocal(p);
    return {steered:part===fork,points:[...points]};
  });
  return {spec,container,fork,grips,wheels,front:front.axle,rear:rear.axle,wheelRadius:rear.radius,profile,crashHulls};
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
