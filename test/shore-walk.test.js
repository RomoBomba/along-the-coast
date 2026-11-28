import test from 'node:test';
import assert from 'node:assert/strict';
import { makeShoreWalk, beachBench } from '../src/shore-walk.js';
import { walkerHits, boxObstacle, roadsidePost } from '../src/collision.js';

const park={x:0,s:30,yaw:0},site={entry:{x:-2,s:30},bench:{x:-10,s:30}};
test('stop, walk to the bench, stand and return to the parked bike',()=>{
  const walk=makeShoreWalk(()=>false);
  assert.equal(walk.dismount(park,site,6),false);
  assert.equal(walk.dismount(park,null,0),false);
  assert.ok(walk.dismount(park,site,0));
  for(let i=0;i<420 && walk.action()!=='sit';i++)walk.move(1,0,1/60);
  assert.equal(walk.interact(),'sit');
  const seatedX=walk.x;walk.move(1,1,1);assert.equal(walk.x,seatedX);
  assert.equal(walk.interact(),'stand');
  for(let i=0;i<420 && walk.action()!=='mount';i++)walk.move(-1,0,1/60);
  assert.deepEqual(walk.park,park);
  assert.equal(walk.interact(),'mount');assert.equal(walk.mode,'bike');
});
test('safe side to dismount and foot collision at a thin post or rotated bench',()=>{
  const walk=makeShoreWalk(x=>x<0);
  assert.ok(walk.dismount(park,site,0));assert.ok(walk.x>0);
  const props=[roadsidePost(0,1),boxObstacle(3,0,1.8,.68,Math.PI/2)];
  assert.ok(walkerHits(0,1,props));assert.ok(walkerHits(3,.93,props));
  assert.equal(walkerHits(3.7,0,props),false);
  const p={x:0,s:0,dx:-15,ds:0,nx:0,ns:1};
  assert.ok(beachBench(p,[[-13,1.85]]).s<0);
});


test('turning in place alternates planted feet without translating the player',()=>{
  const walk=makeShoreWalk(()=>false);
  walk.dismount(park,site,0);
  const {x,s,yaw}=walk;
  const lifted=new Set();
  for(let i=0;i<120;i++){
    const before=walk.gait.feet.map(f=>[f.x,f.s,f.yaw]);
    walk.move(0,1,1/60);
    assert.ok(walk.gait.feet.some((f,j)=>f.lift===0 && f.x===before[j][0] && f.s===before[j][1] && f.yaw===before[j][2]));
    walk.gait.feet.forEach((f,j)=>{if(f.lift>.04)lifted.add(j);});
  }
  assert.deepEqual([walk.x,walk.s],[x,s]);
  assert.equal(lifted.size,2);assert.ok(walk.yaw<yaw-3);
  for(let i=0;i<100;i++)walk.move(0,0,1/60);
  const stopped=walk.gait.feet.map(f=>({...f}));
  for(let i=0;i<50;i++)walk.move(0,0,1/60);
  assert.deepEqual(walk.gait.feet,stopped);
  assert.ok(stopped.every(f=>f.lift===0 && f.pitch===0));
});
