import test from 'node:test';
import assert from 'node:assert/strict';
import {boxObstacle,walkerHitsBike} from '../src/collision.js';
import {crashImpact} from '../src/crash.js';
import {ejection} from '../src/crash-dynamics.js';
import {makeShoreWalk} from '../src/shore-walk.js';
import {boatyardStart,LAGOON_CENTER,roadCenter,groundHeight} from '../src/coastline.js';
import {crashGroundHeightAt,surfaceHeightAt} from '../src/road-surface.js';

test('a direct hit above 55 km/h ejects the rider; a slow or grazing pedestrian contact does not',()=>{
  const person={kind:'resident',x:0,s:0};
  assert.equal(crashImpact(person,0,-1,0,55/3.6,55/3.6),null);
  assert.equal(crashImpact(person,1,0,-1,20,20),null);
  assert.ok(crashImpact(person,0,-1,0,56/3.6,56/3.6));
});

test('a fall by the boatyard has solid ground across the whole crash mesh',()=>{
  const originX=roadCenter(boatyardStart+42)-39.8,originS=boatyardStart+56;
  let offshore=0;
  for(let dz=-42;dz<=42;dz+=2)for(let dx=-42;dx<=42;dx+=2){
    const x=originX+dx,s=originS+dz;
    const surface=surfaceHeightAt(x,s,-Number.MAX_VALUE);
    const floor=crashGroundHeightAt(x,s);
    assert.ok(Number.isFinite(floor));
    if(Number.isFinite(surface))assert.equal(floor,surface);
    else {
      offshore++;
      assert.equal(floor,groundHeight(x-roadCenter(s),s));
    }
  }
  assert.ok(offshore>0,'the crash mesh reaches beyond the rendered beach');
  const bridgeX=roadCenter(LAGOON_CENTER);
  assert.ok(crashGroundHeightAt(bridgeX,LAGOON_CENTER)<surfaceHeightAt(bridgeX,LAGOON_CENTER)-2);
});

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

test('a rider caught on a railing stands on a wide patch on the landing side',()=>{
  const rail={...boxObstacle(0,0,.14,9),top:1};
  const ground=()=>0;
  const support=(x,s,y)=>Math.abs(x)<.075 && Math.abs(s)<4.5 && y>=1 ? 1 : -Infinity;
  const walk=makeShoreWalk((x,s,y)=>Math.abs(x)<.30 && Math.abs(s)<4.5 && y<rail.top,null,ground,support);
  const park={x:5,s:0,y:0,yaw:0,fallen:true};
  assert.ok(walk.recover(park,-.04,0,1.14));
  assert.equal(walk.jump.y,0);
  assert.ok(walk.x<-.62);
});

test('a fall below a low overhang recovers outside it and stays below the deck',()=>{
  const ground=(x,s,y)=>Math.abs(x)<1.5 && y>1 ? 1.48 : -.2;
  const headroom=(x,s,y)=>Math.abs(x)>1.5 || y>=1.48;
  const walk=makeShoreWalk(()=>false,null,ground,()=>-Infinity,()=>[],headroom);
  assert.ok(walk.recover({x:4,s:0,y:-.2,yaw:0,fallen:true},1.3,0,1.18));
  assert.equal(walk.jump.y,-.2);
  assert.ok(walk.x>1.82);
});

test('a blocked landing searches around the motorcycle and still checks overhead clearance',()=>{
  const park={x:12,s:0,y:0,yaw:0,fallen:true};
  const walk=makeShoreWalk(()=>false,null,()=>0,()=>-Infinity,()=>[],x=>x>8);
  assert.ok(walk.recover(park,0,0,.3));
  assert.ok(walk.x>8.3 && !walkerHitsBike(walk.x,walk.s,park));
  const trapped=makeShoreWalk(()=>false,null,()=>0,()=>-Infinity,()=>[],()=>false);
  assert.equal(trapped.recover(park,0,0,.3),false);
});
