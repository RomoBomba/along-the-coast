import test from 'node:test';
import assert from 'node:assert/strict';
import {makeShoreWalk} from '../src/shore-walk.js';
import {walkerHits,walkerSupport,boxObstacle} from '../src/collision.js';

const park={x:4,s:0,yaw:0,y:0};
const site={seat:{x:0,s:.79,yaw:0,y:0,radius:2.55,entry:{x:0,s:1.34,y:0},
  waypoints:[{x:-.79,s:1.36},{x:.79,s:1.36},{x:-.79,s:-1.35},{x:.79,s:-1.35}]}};
const bed={...boxObstacle(0,0,.72,1.90),top:.35};
function start(x,s,boxes=[bed]){
  const walk=makeShoreWalk((x,s,y)=>walkerHits(x,s,boxes,.24,y),null,()=>0,
    (x,s,y,r)=>walkerSupport(x,s,boxes,y,r),()=>boxes);
  walk.startWalking({x,s},park,site,0,0);return walk;
}

test('approach from either side or behind the backrest, lower onto the bed, rise on clear sand',()=>{
  for(const [x,s] of [[-.83,-.2],[.76,-.14],[0,-1.45],[0,2.4]]){
    const walk=start(x,s);
    assert.equal(walk.interact(),'approach');
    assert.deepEqual([walk.x,walk.s],[x,s]);
    const events=[];
    for(let i=0;i<600 && walk.lounger;i++){
      const {x,s}=walk;
      assert.equal(walk.leap(),false);
      const event=walk.stepLounger(1/60);
      if(event)events.push(event);
      assert.ok(Math.hypot(walk.x-x,walk.s-s)<.027);
      if(walk.mode==='foot')assert.equal(walkerHits(walk.x,walk.s,[bed]),false);
    }
    assert.deepEqual(events,['lower','seated']);
    assert.equal(walk.interact(),'rise');
    for(let i=0;i<75 && walk.lounger;i++)walk.stepLounger(1/60);
    assert.equal(walk.mode,'foot');
    assert.ok(Math.hypot(walk.x-site.seat.entry.x,walk.s-site.seat.entry.s)<.001);
    walk.move(1,0,.1);assert.ok(walk.s>site.seat.entry.s);
  }
});

test('a blocked route leaves the walker in control, including an obstruction arriving mid-step',()=>{
  const boxes=[bed],walk=start(.8,.2,boxes);
  const crate=boxObstacle(0,1.34,.4,.4);
  boxes.push(crate);assert.equal(walk.interact(),null);assert.equal(walk.mode,'foot');
  boxes.pop();assert.equal(walk.interact(),'approach');
  boxes.push(crate);
  for(let i=0;i<450 && walk.lounger;i++)walk.stepLounger(1/60);
  assert.equal(walk.mode,'foot');assert.equal(walk.lounger,null);
  assert.equal(walkerHits(walk.x,walk.s,[crate]),false);
});

test('land on the slats, walk off, and recover if the feet already overlap the chair',()=>{
  const walk=start(0,-.2);
  Object.assign(walk.jump,{airborne:true,y:.90,vy:-1,takeoffY:0});
  for(let i=0;i<90;i++)walk.move(0,0,1/60);
  assert.equal(walk.jump.y,bed.top);
  for(let i=0;i<120;i++)walk.move(1,0,1/60);
  assert.ok(walk.s>1.5);assert.equal(walk.jump.y,0);
  walk.startWalking({x:0,s:.15},park,site,0,0);
  walk.move(1,0,1/60);
  assert.equal(walkerHits(walk.x,walk.s,[bed]),false);
});
