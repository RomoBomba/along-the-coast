import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Matrix4} from 'three';
import {boxObstacle} from '../src/collision.js';
import {cameraShell,cameraSolids} from '../src/follow-camera.js';

test('a follow camera stays in front of a thin wall even if the desired eye is beyond it',()=>{
  const sweep=cameraSolids([boxObstacle(24,12,.12,8,Math.PI/4)]);
  const c=Math.SQRT1_2;
  for(const side of [-1,1]){
    const f=sweep(24+side*2*c,1.55,12+side*2*c,-side*5*c,.8,-side*5*c,.15);
    assert.ok(Math.abs(f-(2-.06-.15)/5)<1e-8);
  }
});

test('doorways and the space above low furniture stay clear of both camera offsets',()=>{
  const sweep=cameraSolids([boxObstacle(-1.6,2,2,.15),boxObstacle(1.6,2,2,.15),
    boxObstacle(0,1.3,1,.6,0,.8)]);
  for(const shoulder of [-.7,0,.7])assert.equal(sweep(0,1.52,0,shoulder,.35,5,.15),1);
  assert.ok(sweep(.55,1.6,0,0,.4,5,.15)<.4);
});

test('a camera under an elevated building can pass below the slab but cannot rise through it',()=>{
  const slab=cameraShell(new BoxGeometry(6,.2,6),new Matrix4().makeTranslation(3,3,-8),84);
  const sweep=cameraSolids([slab]);
  assert.equal(sweep(3,1.55,92,2.4,.15,0,.14),1);
  const stop=sweep(3,1.55,92,.5,3.8,1,.14);
  assert.ok(stop>0 && 1.55+stop*3.8<2.9);
});
