import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {makeCityCulling} from '../src/city-culling.js';

test('city batches preserve off-camera shadow casters and restore every instance on exit',()=>{
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-3,3,3,-3,.1,30);
  camera.position.set(0,0,10);
  camera.updateMatrixWorld();
  const light=new T.DirectionalLight();
  light.position.set(16,0,10);
  light.target.position.set(16,0,0);
  Object.assign(light.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.1,far:30});
  light.shadow.camera.updateProjectionMatrix();
  scene.add(light,light.target);

  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3);
  mesh.castShadow=true;
  for(const [i,x] of [16,0,-25].entries()){
    mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,0));
    mesh.setColorAt(i,new T.Color(i/3,.5,1));
  }
  const matrices=mesh.instanceMatrix.array.slice(), colors=mesh.instanceColor.array.slice();
  scene.add(mesh);
  const culling=makeCityCulling();
  let inTown=true;
  culling.track(mesh);
  culling.install(scene,light,()=>inTown);
  const frame=()=>{scene.updateMatrixWorld();scene.onBeforeRender(null,scene,camera);};
  frame();
  assert.equal(mesh.count,1);
  assert.equal(mesh.instanceMatrix.array[12],0);
  assert.deepEqual(mesh.instanceColor.array.slice(0,3),colors.slice(3,6));
  const [shadow]=mesh.children;
  assert.equal(mesh.castShadow,false);
  assert.equal(shadow.count,0);
  shadow.onBeforeShadow();
  assert.equal(shadow.count,1);
  assert.equal(shadow.instanceMatrix.array[12],16);
  shadow.onAfterShadow();
  assert.equal(shadow.count,0);

  inTown=false;
  frame();
  assert.equal(mesh.castShadow,true);
  assert.equal(mesh.count,3);
  assert.deepEqual(mesh.instanceMatrix.array,matrices);
  assert.deepEqual(mesh.instanceColor.array,colors);
  assert.equal(shadow.parent,null);
  inTown=true;
  frame();
  assert.equal(shadow.parent,mesh);
  let disposed=false;
  shadow.addEventListener('dispose',()=>{disposed=true;});
  mesh.dispose();
  assert.ok(disposed);
  assert.equal(shadow.parent,null);
  frame();
  assert.equal(shadow.parent,null);
});
