import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {addKeeperHouse} from '../src/route-stops.js';
import {CHUNK, detourForChunk, selectRoute} from '../src/coastline.js';
import {addDetourScenery} from '../src/detour-scenery.js';
import {surfaceHeightAt} from '../src/road-surface.js';

async function lighthouseMeshes(){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(parser=>({name:'geometry-only',loadMaterial:async index=>{
    const material=new T.MeshBasicMaterial({side:T.DoubleSide});
    material.name=parser.json.materials[index].name;
    return material;
  }}));
  const file=await readFile(new URL('../src/assets/detours/lighthouse.glb',import.meta.url));
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  scene.scale.setScalar(.8);
  scene.updateMatrixWorld(true);
  const meshes=new Map();
  scene.traverse(mesh=>{if(mesh.isMesh)meshes.set(mesh.material.name,mesh)});
  return meshes;
}

const vertex=(mesh,i)=>mesh.localToWorld(new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i));

test('the open cottage door clears the eave and its brass knob meets the leaf',async()=>{
  const meshes=await lighthouseMeshes();
  const leaves=meshes.get('wood_l2'),trim=meshes.get('trim_l2');
  const door=new T.Box3();
  for(let i=0;i<leaves.geometry.attributes.position.count;i++){
    const p=vertex(leaves,i);
    if(p.x>-2)door.expandByPoint(p); // The tower door shares the wood mesh, farther left.
  }
  assert.ok(!door.isEmpty());
  const size=door.getSize(new T.Vector3());
  assert.ok(size.z>size.x && size.z<2*size.x,'the leaf stands partly open over the porch');
  const indices=trim.geometry.index.array;
  for(let i=0;i<indices.length;i+=3){
    const face=new T.Triangle(vertex(trim,indices[i]),vertex(trim,indices[i+1]),vertex(trim,indices[i+2]));
    assert.ok(!door.intersectsTriangle(face),'cottage leaf intersects exterior trim');
  }

  const parts=[];
  addKeeperHouse(0,0,0,0,(...part)=>parts.push(part),[],[]);
  const knob=parts.find(([key,x,,,,,,hue])=>key==='round' && hue==='#bca06e' && x>-2);
  const [,x,y,z,,depth,,,yaw,pitch]=knob;
  const axis=new T.Vector3(0,-1,0).applyEuler(new T.Euler(pitch,yaw,0,'YXZ'));
  const hit=new T.Raycaster(new T.Vector3(x,y,z),axis,0,depth/2).intersectObject(leaves)[0];
  assert.ok(hit && door.containsPoint(hit.point),'knob base must reach the outer face of the cottage door');
});

test('the sand covers the lower edge of the lighthouse boulders on each cape',async()=>{
  const rock=(await lighthouseMeshes()).get('rock_l2');
  const edge=[];
  for(let i=0;i<rock.geometry.attributes.position.count;i++){
    const p=vertex(rock,i);
    if(p.y<.024)edge.push(p);
  }
  assert.ok(edge.length>0);
  for(const seed of [1,17,187]){
    selectRoute(seed);
    for(const sector of [-1,0,1]){
      const route=Array.from({length:36},(_,i)=>detourForChunk(36*sector+i)).find(r=>r?.kind==='lighthouse');
      const mid=route.start+route.length/2,parts=[];
      addDetourScenery(mid/CHUNK,route,(...p)=>parts.push(p),[],[]);
      const [,x,y]=parts.find(([key])=>key==='routeTower');
      for(const p of edge)assert.ok(y+p.y<=surfaceHeightAt(x+p.x,mid-p.z)+.01,'exposed bottom edge');
    }
  }
});
