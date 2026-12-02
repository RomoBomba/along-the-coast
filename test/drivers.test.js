import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {makeDriverView} from '../src/drivers.js';

test('all six drivers keep their shoes on each cabin floor and their upper body at the wheel',async()=>{
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'geometry-only',loadMaterial:async()=>new T.MeshBasicMaterial()}));
  const drivers=await Promise.all(['m007','f005','m004','m017','f002','m027'].map(async name=>{
    const data=await readFile(new URL('../src/assets/people/'+name+'.glb',import.meta.url));
    const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    scene.updateMatrixWorld(true);
    return scene.getObjectByProperty('isMesh',true);
  }));
  const scene=new T.Scene(),unit=new T.Matrix4(),camera=new T.PerspectiveCamera();
  const view=makeDriverView(scene,drivers,{parkedSedan:unit,parkedWagon:unit});
  const body=new T.Matrix4().makeRotationY(.8).setPosition(10,2,-14);
  for(const [key,floor,dx,dy,dz] of [
    ['parkedSedan',.235,0,0,0],['parkedWagon',.235,0,0,0],['police-car',.30,0,-.005,-.195],
    ['city-bus',.36,.35,.295,4.725],['fire-engine',1.38,.36,1.215,4.445],
  ]){
    for(const [id,source] of drivers.entries()){
      view.begin(camera,{intersectsSphere:()=>true});
      view.put(key,id,body);
      view.finish();
      const instance=scene.children.find(o=>o.visible),pose=new T.Matrix4();
      instance.getMatrixAt(0,pose);
      pose.premultiply(body.clone().invert());
      const fitted=instance.geometry.attributes.position,original=source.geometry.attributes.position;
      const p=new T.Vector3(),q=new T.Vector3(),wheelOffset=new T.Vector3(dx,dy,dz);
      let sole=Infinity,upperError=0;
      for(let i=0;i<original.count;i++){
        p.fromBufferAttribute(original,i).applyMatrix4(source.matrixWorld);
        q.fromBufferAttribute(fitted,i).applyMatrix4(pose);
        sole=Math.min(sole,q.y);
        if(p.y>.55)upperError=Math.max(upperError,p.add(wheelOffset).distanceTo(q));
      }
      assert.ok(sole>=floor && sole<floor+.015,`${key}, driver ${id}: sole ${sole}, floor ${floor}`);
      assert.ok(upperError<.00001,`${key}, driver ${id}: upper body moved`);
    }
  }
});
