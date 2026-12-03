import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshBasicMaterial} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {fitContact,placeContact} from '../src/fitted-contact.js';
import {bikeHits,walkerHits} from '../src/collision.js';

async function loadContact(path,step){
  const file=await readFile(new URL('../src/assets/'+path,import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'collision-only',loadMaterial:()=>Promise.resolve(new MeshBasicMaterial())}));
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  scene.updateMatrixWorld(true);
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
