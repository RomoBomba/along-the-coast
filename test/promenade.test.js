import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { CHUNK, landmarkAt } from '../src/coastline.js';
import { bikeHits, boxObstacle } from '../src/collision.js';
import { beachEntrance, boardwalkGeometry, courtyardSite } from '../src/promenade.js';
import { makeSurfaceProbe, rideableSurface } from '../src/rideable-props.js';
import { surfaceHeightAt } from '../src/road-surface.js';

test('hotel courtyards occupy real gaps and respect reservations',()=>{
  const kinds=new Set();
  for(let index=-24;index<=24;index++){
    const start=index*CHUNK;
    const fronts=[{s:start+19,depth:22},{s:start+60,depth:20}];
    const site=courtyardSite(index,fronts,[]);
    if(!site)continue;
    kinds.add(site.kind);
    assert.deepEqual(courtyardSite(index,fronts,[]),site);
    for(const hotel of fronts)assert.ok(Math.abs(hotel.s-site.s)>hotel.depth/2+site.half);
    assert.equal(courtyardSite(index,fronts,[{left:-100,right:100,front:start,back:start+CHUNK}]),null);
  }
  assert.deepEqual(kinds,new Set(['cafe','court']));
});

test('a bike can cross the fitted boardwalk and pass the ring in both directions',()=>{
  const height=makeSurfaceProbe();
  let entrances=0;
  for(let index=-24;index<24;index++){
    const path=beachEntrance(index,[]);
    if(!path)continue;
    entrances++;
    assert.equal(landmarkAt(index),null);
    const start=index*CHUNK,mesh=boardwalkGeometry(path,start);
    const deck=rideableSurface(mesh,new Matrix4());
    const ring={...boxObstacle(path.ringX,path.ringS,.86,.32,.74),kind:'fixture'};
    assert.ok(bikeHits(path.ringX,path.ringS,0,[ring]));
    for(let i=1;i<20;i++){
      const t=i/20,x=path.x+t*path.dx,s=path.s+t*path.ds,base=surfaceHeightAt(x,s);
      const lift=height(x,start-s,base,[deck])-base;
      assert.ok(lift>.015 && lift<.051);
      const along=Math.atan2(-path.dx,path.ds);
      for(const yaw of [0,along,along+Math.PI])assert.ok(!bikeHits(x,s,yaw,[ring]));
    }
    const palm=[path.x+.5*path.dx,path.s+.5*path.ds];
    assert.notDeepEqual(beachEntrance(index,[palm]),path);
    mesh.dispose();
  }
  assert.equal(entrances,4);
});
