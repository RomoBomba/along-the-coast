import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK, CINEMA_PERIOD, detourForChunk, districtAt, farmDistance, groundHeight, hasBuildingSite, hasSportsCourt,
  kartDistance, landmarkAt, marketDistance, radioStationDistance, roadCenter, saltSiteAt, selectRoute} from '../src/coastline.js';
import {deckY, gate, saltName, Sluice} from '../src/salt-layout.js';
import {SAND_STRIP, SALT_STRIP, surfaceAt, surfaceHeightAt, walkwaySpan} from '../src/road-surface.js';
import {townFirstChunk} from '../src/town/layout.js';

function findSite(sector){
  for(let offset=0;offset<CINEMA_PERIOD;offset+=CHUNK){
    const site=saltSiteAt(sector*CINEMA_PERIOD+offset);
    if(site)return site;
  }
  return null;
}

test('saltworks occupy a free roadside site and return to it after the route cache is evicted',()=>{
  const firstSites=new Set();
  for(let seed=0;seed<32;seed++){
    selectRoute(seed);
    const first=findSite(0);
    if(first)firstSites.add(first.start);
    for(let sector=-3;sector<=5;sector++){
      const site=findSite(sector);
      if(!site)continue;
      const index=site.start/CHUNK;
      assert.equal(landmarkAt(index),null);
      assert.ok(!townFirstChunk(index) && !detourForChunk(index) && !hasSportsCourt(index) && !hasBuildingSite(index));
      for(const distance of [farmDistance,marketDistance,radioStationDistance,kartDistance])
        assert.notEqual(distance(site.start),0);
      assert.equal(walkwaySpan(index),null);
      const s=site.start+41, x=site.x+42.5;
      assert.equal(districtAt(s,x-roadCenter(s)),saltName);
      assert.equal(surfaceAt(x-roadCenter(s),s),'Гравий');
      assert.equal(surfaceHeightAt(x,s),deckY);
      assert.equal(surfaceAt(site.x+27-roadCenter(s),s),'Мелководье');
    }
    assert.deepEqual(findSite(0),first);
  }
  assert.ok(firstSites.size>=3);
});

test('each handwheel works at its own world position and an open lock catches up after time away',()=>{
  const first=new Sluice({x:4,start:-840}),other=new Sluice({x:-2,start:2520});
  const x=first.site.x+gate.x,s=first.site.start+gate.wheelQ-.5;
  assert.equal(first.near(x,s),true);
  assert.equal(other.near(x,s),false);
  first.advanceTo(120);
  first.value=first.target=1;
  first.advanceTo(123);
  assert.ok(first.fill>0 && first.fill<1);
  first.value=first.target=0;
  const held=first.fill;
  first.advanceTo(300);
  assert.equal(first.fill,held);
  first.value=first.target=1;
  first.advanceTo(350);
  assert.equal(first.fill,1);
  assert.ok(Math.abs(first.receiver-first.supply)<1e-8);
  assert.equal(first.current,0);
  assert.equal(other.fill,0);
});

test('the finer salt terrain joins the same edge as the neighbouring terrain in both directions',()=>{
  selectRoute(0);
  const {start}=findSite(0);
  for(const s of [start,start+CHUNK]){
    for(let i=1;i<SAND_STRIP.columns.length;i++){
      const a=SAND_STRIP.columns[i-1],b=SAND_STRIP.columns[i];
      for(const x of SALT_STRIP.columns.filter(x=>x>a && x<b)){
        const t=(x-a)/(b-a);
        const edge=(1-t)*groundHeight(a,s)+t*groundHeight(b,s);
        assert.ok(Math.abs(SALT_STRIP.height(x,s)-edge)<1e-8);
      }
    }
  }
});
