import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {makeGetUp} from '../src/get-up.js';

for(const [rider,roll] of [['alex',1.45],['max',-1.42]]){
  test(rider+' plants a hand and the opposite boot while getting up on a slope',async()=>{
    const loader=new GLTFLoader();
    loader.register(()=>({name:'geometry-only',loadMaterial:async()=>new T.MeshBasicMaterial()}));
    const data=await readFile(new URL('../src/assets/riders/'+rider+'.glb',import.meta.url));
    const {scene:model}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    const group=new T.Group();
    group.position.set(12,2,-3);group.rotation.y=.8;
    const rest=[];
    model.traverse(b=>{if(b.isBone)rest.push([b,b.quaternion.clone()]);});
    const walk={x:12,s:35,yaw:.8,jump:{y:2},footGround:(x,s)=>2+.07*(x-12)-.03*(s-35)};
    const joint=name=>group.worldToLocal(model.getObjectByName('Bip01_'+name).getWorldPosition(new T.Vector3()));
    model.position.copy(group.position);model.rotation.set(.16,Math.PI,roll);
    const fell=joint('Head');
    let stood;
    const pose=makeGetUp({model,rest},group,walk,()=>{
      group.add(model);model.rotation.set(0,Math.PI,0);model.position.set(0,0,0);
      stood=joint('Head');
    });
    pose(0);
    assert.ok(joint('Head').distanceTo(fell)<1e-5);
    // The main game shifts the origin to the pedestrian as the camera follows.
    group.position.z=0;
    pose(.29);
    const side=joint('R_Hand').y<joint('L_Hand').y?'R_':'L_';
    const palm=joint(side+'Hand');
    pose(.37);
    assert.ok(joint(side+'Hand').distanceTo(palm)<.015);
    const boot=(side==='R_'?'L_':'R_')+'Foot';
    pose(.56);
    const support=joint(boot);
    for(const t of [.65,.75,.88,.96]){
      pose(t);
      assert.ok(joint(boot).distanceTo(support)<.01);
    }
    pose(1);
    assert.ok(joint('Head').distanceTo(stood)<1e-5);
  });
}
