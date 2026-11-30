import test from 'node:test';
import assert from 'node:assert/strict';
import {townResidents,residentPose} from '../src/town/resident-routes.js';
import {pavedIsland} from '../src/town/layout.js';
import {promenadeResidents} from '../src/residents.js';
import {boxObstacle} from '../src/collision.js';
import {roadCenter} from '../src/coastline.js';

test('city residents stay on pavement, return smoothly, and repeated faces stay in different blocks',()=>{
  const preceding=[];
  for(let t=0;t<=100;t+=.1){
    const crowd=townResidents.map(r=>residentPose(r,t));
    for(const [i,p] of crowd.entries()){
      assert.ok(pavedIsland(p.x,p.z));
      if(preceding[i]){
        const last=preceding[i];
        assert.ok(Math.hypot(last.x-p.x,last.z-p.z)<.13);
        assert.ok(Math.cos(last.yaw-p.yaw)>.92);
      }
      preceding[i]=p;
      for(let j=0;j<i;j++)if(townResidents[j].face===townResidents[i].face)
        assert.ok(Math.hypot(p.x-crowd[j].x,p.z-crowd[j].z)>12);
    }
  }
});

test('promenade omits a blocked stretch and preserves clear sidewalk on the other half',()=>{
  const x=roadCenter(18)+11.65;
  const routes=promenadeResidents(0,[boxObstacle(x,18,4,30)]);
  assert.equal(routes.length,1);
  assert.ok(routes[0].end < -40);
});
