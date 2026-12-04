import test from 'node:test';
import assert from 'node:assert/strict';
import {boxObstacle} from '../src/collision.js';
import {crashImpact} from '../src/crash.js';
import {ejection} from '../src/crash-dynamics.js';
import {makeShoreWalk} from '../src/shore-walk.js';

test('a closing impact requires strictly more than 55 km/h',()=>{
  const wall=boxObstacle(0,20,8,1);
  for(const kmh of [54,55,55.01]){
    const speed=kmh/3.6;
    assert.equal(!!crashImpact(wall,0,18,0,speed,speed),kmh>55);
  }
  assert.equal(crashImpact(null,0,18,0,30,30),null);
  assert.equal(crashImpact(wall,0,18,0,-30,30),null);
});

test('a side impact throws the rider away from either side and preserves forward momentum',()=>{
  for(const side of [-1,1]){
    const obstacle=boxObstacle(2*side,100,12,1,Math.PI/2);
    const impact=crashImpact(obstacle,0,100,side*7,20,22);
    const launch=ejection(impact.normal,impact.incoming,impact.closing);
    assert.ok(launch.x*side<0 && launch.z<0 && launch.y>0);
  }
});

test('contact between moving vehicles uses their relative velocity',()=>{
  const lead={body:boxObstacle(0,12,2,5),speed:23};
  assert.equal(crashImpact(lead,0,8,0,20,20),null);
  lead.speed=10;
  assert.equal(crashImpact(lead,0,8,0,20,20).closing,10);
});

test('the rider recovers on clear ground, approaches the fallen bike and mounts',()=>{
  const walk=makeShoreWalk((x,s)=>Math.hypot(x,s)<.6,null,()=>.2);
  const park={x:7,s:0,y:.2,yaw:0,fallen:true};
  walk.mode='down';
  assert.ok(walk.recover(park,0,0,.4));
  assert.equal(walk.mode,'foot');
  assert.equal(walk.jump.y,.2);
  assert.equal(walk.action(),null);
  assert.ok(Math.hypot(walk.x,walk.s)>=.6);
  for(let i=0;i<360 && !walk.action();i++)walk.move(1,0,1/60);
  assert.equal(walk.interact(),'mount');
  assert.equal(walk.mode,'bike');
  assert.equal(walk.park,null);
});

test('a rider cannot mount through a wall beside a fallen bike',()=>{
  const walk=makeShoreWalk(x=>Math.abs(x-.8)<.2,null);
  assert.ok(walk.recover({x:1.55,s:0,y:0,yaw:0,fallen:true},0,0,0));
  assert.equal(walk.action(),null);
});
