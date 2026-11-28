import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { CHUNK, landmarkAt, roadCenter, shoreOffset, WATER_LEVEL } from '../src/coastline.js';
import { bikeHits, boxObstacle } from '../src/collision.js';
import { cityGeometry } from '../src/city-backdrop.js';
import { gardenSite, gardenGeometry, gardenPlants } from '../src/garden-path.js';
import { beachEntrance, boardwalkGeometry, courtyardSite, furnishBeach, watercraftAppears } from '../src/promenade.js';
import { beachBench } from '../src/shore-walk.js';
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

test('garden paths join the sidewalk in free space and leave occupied courtyards clear',()=>{
  const index=1,start=index*CHUNK;
  const fronts=[{s:start+22,depth:18},{s:start+58,depth:20}];
  const site=gardenSite(index,fronts,[]);
  assert.ok(site);
  const alt=gardenSite(index,fronts,[site.bounds]);
  assert.ok(alt && alt.bounds.front>=site.bounds.back);
  assert.equal(gardenSite(index,fronts,[{left:-100,right:100,front:start,back:start+CHUNK}]),null);
  assert.equal(gardenSite(index,fronts.slice(0,1),[]),null);
  const g=gardenGeometry(site,start),probe=makeSurfaceProbe(),surface=rideableSurface(g,new Matrix4());
  const s=site.s, x=site.x+.5;
  const height=surfaceHeightAt(x,s);
  assert.ok(Math.abs(probe(x,start-s,height,[surface])-height-.036)<.015);
  const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),s=start-pos.getZ(i);
    assert.ok(x>=site.bounds.left && x<=site.bounds.right && s>=site.bounds.front && s<=site.bounds.back);
    assert.ok(Math.abs(pos.getY(i)-surfaceHeightAt(x,s)-.036)<.001);
  }
  g.dispose();
});

test('garden planting rotates between two tree species and a soft flower bed',()=>{
  const kinds=new Set();
  for(let index=-24;index<=24;index++){
    const start=index*CHUNK;
    const fronts=[{s:start+22,depth:18},{s:start+58,depth:20}];
    const site=gardenSite(index,fronts,[]);
    const plants=gardenPlants(index,site);
    kinds.add(plants[0].key);
    for(const p of plants){
      assert.ok(p.x>=site.bounds.left && p.x<=site.bounds.right && p.s>site.bounds.front && p.s<site.bounds.back);
      assert.equal(p.radius===0,p.key==='floweringShrub');
    }
  }
  assert.deepEqual(kinds,new Set(['acacia','cypress','floweringShrub']));
});

test('the skyline stays inland across the lagoon, outside the dunes and within its chunk',()=>{
  for(const index of [-37,-2,0,2,3,9,10,11,24,72]){
    const g=cityGeometry(index),start=index*CHUNK;
    const p=g.attributes.position;
    assert.deepEqual(p.array,cityGeometry(index).attributes.position.array);
    assert.ok(g.index.count/3<240);
    for(let i=0;i<p.count;i++){
      const s=start-p.getZ(i);
      assert.ok(s>start && s<start+CHUNK);
      const offset=p.getX(i)-roadCenter(s);
      assert.ok(offset>60);
      if(landmarkAt(index)?.kind==='lagoon')assert.ok(offset>80);
    }
    g.dispose();
  }
  for(const index of [4,5,6,7,8,16,17])assert.equal(cityGeometry(index),null);
});

test('loungers occupy open beach away from benches, including across chunk boundaries',()=>{
  const chairs=[],benches=[],counts=new Set(),locations=new Set();
  for(let index=-120;index<=120;index++){
    const start=index*CHUNK,path=beachEntrance(index,[]),bench=path && beachBench(path,[]);
    const reserve=path?[{left:path.x+path.dx-1,right:path.x+1,front:path.s-1,back:path.s+path.ds+1}]:[];
    const parts=[],obstacles=[];
    furnishBeach(index,path,bench,[],reserve,obstacles,(...p)=>parts.push(p));
    if(bench)benches.push(bench);
    const group=parts.filter(p=>p[0]==='lounger');
    counts.add(group.length);
    if(group.length)locations.add(Boolean(path));
    for(const [,x,,z] of group){
      const s=start-z,fromShore=x-roadCenter(s)-shoreOffset(s);
      assert.ok(fromShore>3 && fromShore<5 && bikeHits(x,s,0,obstacles));
      chairs.push(s);
    }
    if(!path)continue;
    assert.ok(parts.some(p=>p[0]==='picnicTable'));
    for(let t=0;t<=1;t+=.1)
      assert.ok(!bikeHits(path.x+t*path.dx,path.s+t*path.ds,Math.atan2(-path.dx,path.ds),obstacles));
  }
  assert.deepEqual(counts,new Set([0,1,2]));
  assert.deepEqual(locations,new Set([true,false]));
  for(const s of chairs)assert.ok(benches.every(b=>Math.abs(b.s-s)>=28));
});

test('the occasional watercraft has a stable berth to the seated rider’s left',()=>{
  const index=1,start=index*CHUNK,path=beachEntrance(index,[]),bench=beachBench(path,[]);
  const parts=[];
  furnishBeach(index,path,bench,[],[],[],(...p)=>parts.push(p));
  const craft=parts.filter(p=>p[0]==='watercraft');
  assert.equal(craft.length,1);
  const [,x,y,z]=craft[0],s=start-z;
  assert.ok(bench.s-s>=28 && x<roadCenter(s)+shoreOffset(s)-4 && y<WATER_LEVEL);
  const visits=Array.from({length:100},(_,seed)=>watercraftAppears(index,seed));
  assert.ok(visits.includes(true) && visits.includes(false));
  for(let seed=99;seed>=0;seed--)assert.equal(watercraftAppears(index,seed),visits[seed]);
});
