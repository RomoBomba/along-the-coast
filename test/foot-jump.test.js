import assert from 'node:assert/strict';
import test from 'node:test';
import { makeShoreWalk } from '../src/shore-walk.js';

const dt=1/60;
const park={x:0,s:30,yaw:0};

function jumpAfterRunup(forward,jog=false,ground=()=>0){
  const walk=makeShoreWalk(()=>false,undefined,ground);
  assert.ok(walk.dismount(park,null,0));
  for(let i=0;i<120;i++)walk.move(forward,0,dt,jog);
  const start=walk.s;
  assert.equal(walk.leap(),true);
  assert.equal(walk.leap(),false);
  let apex=0,steps=0;
  while(walk.jump.airborne && steps<120){
    walk.move(0,0,dt);
    apex=Math.max(apex,walk.jump.height);
    steps++;
  }
  assert.equal(walk.jump.height,0);
  assert.ok(steps<120);
  const distance=walk.s-start;
  assert.equal(walk.leap(),false);
  for(let i=0;i<12;i++)walk.move(0,0,dt);
  assert.ok(walk.leap());
  return {distance,flightSteps:steps,apex};
}

test('a standing jump is vertical and a running jump carries momentum after release',()=>{
  const standing=jumpAfterRunup(0), walking=jumpAfterRunup(1), running=jumpAfterRunup(1,true);
  assert.equal(standing.distance,0);
  assert.ok(running.distance>walking.distance && walking.distance>1.3);
  assert.ok(standing.apex>.63 && standing.apex<.66);
  assert.ok(running.distance>3.45 && running.distance<3.52);
  assert.equal(running.flightSteps,38);
  assert.ok(jumpAfterRunup(1,true,(x,s)=>.2*s).flightSteps<running.flightSteps);
});

test('solid obstacles stop a jump and a rider cannot mount or jump twice in the air',()=>{
  const walk=makeShoreWalk((x,s)=>s>30.45);
  assert.equal(walk.leap(),false);
  walk.dismount(park,null,0);
  assert.ok(walk.leap(1));
  assert.equal(walk.interact(),null);
  for(let i=0;i<60;i++)walk.move(1,0,dt,true);
  assert.ok(walk.s<=30.45 && walk.s>30.4);
  assert.equal(walk.interact(),'mount');
  assert.equal(walk.jump.height,0);
  assert.equal(walk.leap(),false);
});
