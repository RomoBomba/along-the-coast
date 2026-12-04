import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,BufferGeometry,Float32BufferAttribute,Group,Matrix4,Mesh,MeshBasicMaterial,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {fitContact,placeContact} from '../src/fitted-contact.js';
import {bikeHits,walkerHits} from '../src/collision.js';
import {bikeFootprint} from '../src/bike-footprint.js';
import {makeTownBicycles} from '../src/town/bicycles.js';

async function loadScene(path){
  const file=await readFile(new URL('../src/assets/'+path,import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'collision-only',loadMaterial:()=>Promise.resolve(new MeshBasicMaterial())}));
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  scene.updateMatrixWorld(true);
  return scene;
}

async function loadContact(path,step){
  const scene=await loadScene(path);
  const parts=[];
  scene.traverse(m=>{if(m.isMesh)parts.push([m.geometry,,,m.matrixWorld]);});
  return fitContact(parts,step);
}

test('the raised speedboat bow clears a front wheel and still stops a rider or walker at the hull',async()=>{
  const cells=await loadContact('boatyard/speedboat.glb',.18);
  const boat=placeContact(cells,3,200,1.23,1,0);
  assert.equal(walkerHits(3,195.70,[boat],.24,.03),false);
  assert.equal(walkerHits(3,196.35,[boat],.24,.03),true);
  const tyre=[[-.10,.10,.65,1.45]],profile={reach:1.55,heightBands:[{bottom:0,top:.78,parts:tyre}]};
  assert.equal(bikeHits(3,195.15,0,[boat],profile,.03),false);
  assert.equal(bikeHits(3,197.0,0,[boat],profile,.03),true);
});

test('a chopper wheel fits under the fire engine body until it reaches the chassis',async()=>{
  const [truck,bike]=await Promise.all([loadScene('town/fire-engine.glb'),loadScene('bikes/chopper.glb')]);
  const bounds=new Box3().setFromObject(truck,true),mid=bounds.getCenter(new Vector3());
  const center=new Matrix4().makeTranslation(-mid.x,-bounds.min.y,-mid.z);
  const parts=[];
  truck.traverse(m=>{if(m.isMesh)parts.push([m.geometry,,,center.clone().multiply(m.matrixWorld)]);});
  const cells=fitContact(parts,.22);
  bike.rotation.y=Math.PI;bike.getObjectByName('Side_Stand')?.removeFromParent();bike.updateMatrixWorld(true);
  const profile=bikeFootprint(bike);
  for(const yaw of [0,-Math.PI/2,.67]){
    const shape=placeContact(cells,55,32,.024,1,yaw),c=Math.cos(yaw),n=Math.sin(yaw);
    const hit=u=>bikeHits(55+u*c+2.78*n,32+u*n-2.78*c,yaw+Math.PI/2,[shape],profile,.03);
    assert.equal(hit(2.35),false);
    assert.equal(hit(1.95),true);
  }
});

test('the town bicycle tips once towards the impact, with a sector-local footprint on return',async()=>{
  const source=await loadScene('town/step-through-shopping-bicycle.glb');
  const bounds=new Box3().setFromObject(source,true),mid=bounds.getCenter(new Vector3());
  const packed=new Group(),town=new Group();
  source.traverse(m=>{
    if(!m.isMesh)return;
    const pos=m.geometry.attributes.position,vertices=[],p=new Vector3();
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      vertices.push(p.x-mid.x,p.y-bounds.min.y,p.z-mid.z);
    }
    const geo=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(vertices,3));
    geo.setIndex(m.geometry.index);packed.add(new Mesh(geo,m.material));
  });
  const field=makeTownBicycles(town,packed);
  const x=37,s=-97,root=town.children.find(b=>b.position.x===x && b.position.z===-s);
  for(const side of [-1,1]){
    field.prepare(0,side);
    assert.equal(root.rotation.z,0);
    assert.ok(field.blocksWalk(x,s,.02));
    const sweep=(offset,y)=>field.strike(x+side*2,s+offset,x,s+offset,side*Math.PI/2,undefined,y);
    assert.equal(sweep(2,0),false);
    assert.equal(sweep(0,2),false);
    assert.equal(sweep(0,0),true);
    field.step(.12);const early=root.rotation.z;
    field.step(.5);const settled=root.rotation.z;
    assert.ok(Math.abs(early)>0 && Math.abs(early)<Math.abs(settled));
    assert.ok(settled*side>Math.PI/3);
    assert.equal(sweep(0,0),false);
    assert.equal(field.blocksWalk(x,s,.8),false);
    field.prepare(1,side);assert.equal(root.rotation.z,0);
    field.prepare(0,side);assert.equal(root.rotation.z,settled);
  }
});

test('the rotated tent blocks its canvas and leaves space around its sloped end',async()=>{
  const cells=await loadContact('detours/camping-tent.glb',.10);
  for(const yaw of [.32,-1.2]){
    const tent=placeContact(cells,-4,120,6,1.15,yaw),c=Math.cos(yaw),n=Math.sin(yaw);
    const hit=(u,v,y)=>walkerHits(-4+u*c+v*n,120+u*n-v*c,[tent],.08,6+y);
    assert.equal(hit(0,0,.01),true);
    assert.equal(hit(1.08,.67,.01),false);
    assert.equal(hit(.95,.12,.02),true);
    assert.equal(hit(.95,.12,1),false);
  }
});

test('a bucket catches the front tyre but clears a handlebar passing above it',()=>{
  const tyre=[[-.09,.09,.75,1.35]],bars=[[-.42,.42,-.10,.10]];
  const profile={reach:1.55,fullParts:[...tyre,...bars],heightBands:[
    {bottom:.04,top:.25,parts:tyre},{bottom:1.20,top:1.30,parts:bars},
  ]};
  const bucket={x:2,distance:11,radius:.15,bottom:6,top:6.289};
  assert.equal(bikeHits(2,10,0,[bucket],profile,6),true);
  assert.equal(bikeHits(2.34,11,0,[bucket],profile,6),false);
  assert.equal(bikeHits(2,10,0,[bucket],profile,6.32),false);
});
