import test from 'node:test';
import assert from 'node:assert/strict';
import { makeShoreWalk, beachBench } from '../src/shore-walk.js';
import { walkerHits, boxObstacle, roadsidePost } from '../src/collision.js';

const park={x:0,s:30,yaw:0},site={entry:{x:-2,s:30},seat:{x:-10,s:30,yaw:Math.PI/2}};
test('a forward jog blends out to walking, with a planted stance and a brief flight',()=>{
  const walk=makeShoreWalk(()=>false);
  assert.ok(walk.dismount(park,site,0));
  let flights=0,stances=0;
  for(let i=0;i<180;i++){
    const before=walk.gait.feet.map(f=>({...f}));
    walk.move(1,0,1/60,true);
    if(i<100)continue;
    if(walk.gait.feet.every(f=>f.lift>.001))flights++;
    for(const [j,f] of walk.gait.feet.entries())if(f.lift===0 && before[j].lift===0){
      assert.deepEqual([f.x,f.s],[before[j].x,before[j].s]);stances++;
    }
  }
  assert.ok(flights>4 && stances>35);
  assert.ok(Math.abs(walk.velocity-3.25)<.001);
  walk.move(1,0,1/60,false);
  assert.ok(walk.velocity>2.8);
  for(let i=0;i<100;i++)walk.move(1,0,1/60,false);
  assert.ok(Math.abs(walk.velocity-1.78)<.003 && walk.gait.jog<.003);
  for(let i=0;i<120;i++)walk.move(-1,0,1/60,true);
  assert.ok(Math.abs(walk.velocity+1.12)<.001 && walk.gait.jog<.001);
});

test('jogging into a wall settles the boots and lets the rider turn away',()=>{
  const walk=makeShoreWalk((x,s)=>s>34);
  assert.ok(walk.dismount(park,site,0));
  for(let i=0;i<240;i++)walk.move(1,0,1/60,true);
  assert.ok(walk.s>33.9 && walk.s<=34 && walk.gait.jog<.001);
  assert.ok(walk.gait.feet.every(f=>f.lift===0));
  const startX=walk.x;
  for(let i=0;i<65;i++)walk.move(1,1,1/60,true);
  assert.ok(walk.x>startX+1 && walk.s<=34);
});
test('stop, walk to the bench, stand and return to the parked bike',()=>{
  const walk=makeShoreWalk(()=>false);
  const park={x:0,s:30,yaw:Math.PI/2};
  assert.equal(walk.dismount(park,site,6),false);
  assert.ok(walk.dismount(park,site,0));
  for(let i=0;i<420 && walk.action()!=='sit';i++)walk.move(1,0,1/60);
  assert.equal(walk.interact(),'sit');
  const seatedX=walk.x;walk.move(1,1,1);assert.equal(walk.x,seatedX);
  assert.equal(walk.interact(),'stand');
  for(let i=0;i<420 && walk.action()!=='mount';i++)walk.move(-1,0,1/60);
  assert.deepEqual(walk.park,park);
  assert.equal(walk.interact(),'mount');assert.equal(walk.mode,'bike');
});
test('dismount away from a walk stop uses a clear side and keeps the bike available',()=>{
  let clearSide=false;
  const walk=makeShoreWalk((x,s)=>x<-.10 || (!clearSide && x>.10));
  assert.equal(walk.dismountSpot(park,null),null);
  assert.equal(walk.dismount(park,null,0),false);
  assert.equal(walk.mode,'bike');
  assert.equal(walk.park,null);
  clearSide=true;
  const spot=walk.dismountSpot(park,null);
  assert.ok(spot.x>1);
  assert.equal(walk.dismount(park,null,2),false);
  assert.ok(walk.dismount(park,null,0));
  assert.deepEqual({x:walk.x,s:walk.s},spot);
  assert.deepEqual(walk.park,park);
  for(let i=0;i<180;i++)walk.move(1,0,1/60);
  assert.equal(walk.action(),null);
  for(let i=0;i<420 && walk.action()!=='mount';i++)walk.move(-1,0,1/60);
  assert.equal(walk.interact(),'mount');
  assert.equal(walk.mode,'bike');
});
test('a long jog can cross several chunks and return to the same parked bike',()=>{
  const walk=makeShoreWalk(()=>false);
  assert.ok(walk.dismount(park,null,0));
  for(let i=0;i<12000;i++)walk.move(1,0,1/60,true);
  assert.ok(walk.s>park.s+600);
  assert.equal(walk.action(),null);
  assert.deepEqual(walk.park,park);
  walk.yaw+=Math.PI;
  for(let i=0;i<12200 && walk.action()!=='mount';i++)walk.move(1,0,1/60,true);
  assert.equal(walk.interact(),'mount');
});

test('dismount and the first forward step follow the parked heading on either side',()=>{
  for(const yaw of [0,Math.PI/2,-Math.PI/2,Math.PI,.72])for(const side of [-1,1]){
    const c=Math.cos(yaw),n=Math.sin(yaw);
    const walk=makeShoreWalk((x,s)=>side*(x*c+(s-park.s)*n)<-.01);
    assert.ok(walk.dismount({...park,yaw},{...site,door:{x:-14,s:45}},0));
    const x=walk.x,s=walk.s;
    assert.equal(walk.yaw,yaw);
    assert.ok(side*(x*c+(s-park.s)*n)>1);
    for(let i=0;i<60;i++)walk.move(1,0,1/60);
    const dx=walk.x-x,ds=walk.s-s;
    assert.ok(-dx*n+ds*c>1.5);
    assert.ok(Math.abs(dx*c+ds*n)<1e-8);
  }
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

test('an indoor chair is reachable only inside its room and returns the walker to the approach',()=>{
  const walk=makeShoreWalk(()=>false);
  const chair={x:1,s:30,y:.4,yaw:.91,room:{left:0,right:4,front:28,back:34}};
  const stop={entry:park,door:{x:0,s:31},seat:chair};
  assert.ok(walk.dismount(park,stop,0));
  Object.assign(walk,{x:-.2,s:30});
  assert.notEqual(walk.action(),'sit');
  const approach={x:1.7,s:30.4,yaw:1.8};
  Object.assign(walk,approach);
  assert.equal(walk.interact(),'sit');
  walk.move(1,1,.5);
  assert.deepEqual([walk.x,walk.s,walk.yaw],[chair.x,chair.s,chair.yaw]);
  assert.equal(walk.interact(),'stand');
  assert.deepEqual([walk.x,walk.s,walk.yaw],[approach.x,approach.s,approach.yaw]);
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

test('a pedestrian follows the selected bike profile around its front wheel and can remount',()=>{
  for(const yaw of [0,Math.PI/2,.4]){
    const bike={profile:{fullParts:[[-.09,.09,.8,1.3],[-.39,.39,-.75,.45]]}};
    const walk=makeShoreWalk(()=>false,bike);
    const park={x:0,s:30,yaw}, local=(side,along)=>({
      x:park.x+side*Math.cos(yaw)-along*Math.sin(yaw),
      s:park.s+along*Math.cos(yaw)+side*Math.sin(yaw)
    });
    assert.ok(walk.dismount(park,site,0));
    Object.assign(walk,local(.34,2),{yaw:yaw+Math.PI});
    for(let i=0;i<90;i++)walk.move(1,0,1/60);
    const along=(walk.s-park.s)*Math.cos(yaw)-(walk.x-park.x)*Math.sin(yaw);
    assert.ok(along>.60 && along<.70);
    assert.equal(walk.interact(),'mount');
  }
});
