import test from 'node:test';
import assert from 'node:assert/strict';
import { addMarket } from '../src/market.js';
import { CHUNK, MARKET_START, CINEMA_PERIOD, roadCenter, districtAt } from '../src/coastline.js';
import { surfaceAt, surfaceHeightAt } from '../src/road-surface.js';
import { bikeHits, landingHeight, walkerHits, walkerSupport } from '../src/collision.js';
import { isAtWalkStop, makeShoreWalk } from '../src/shore-walk.js';

function build(start,seed,modelHeight){
  const objects=[], obstacles=[];
  const site=addMarket(start/CHUNK,(...part)=>objects.push(part),[],obstacles,seed,modelHeight);
  return {objects,obstacles,site};
}

test('the paved turning connects the road to the two-car lot on repeat visits',()=>{
  for(const lap of [-1,0,1,6]){
    const start=MARKET_START+lap*CINEMA_PERIOD;
    for(const seed of [1,42,1651]){
      const {objects,obstacles,site}=build(start,seed);
      assert.equal(objects.filter(([key])=>key==='parkedSedan' || key==='parkedWagon').length,2);
      assert.equal(objects.filter(([key])=>key==='marketCart').length,2);
      assert.equal(districtAt(site.door.s,18),'Магазин «Бриз»');
      for(let lateral=3.5;lateral<=16;lateral+=.25){
        const s=start+18+.65*lateral, x=roadCenter(s)+lateral;
        assert.equal(surfaceAt(lateral,s),'Асфальт');
        assert.ok(Math.abs(surfaceHeightAt(x,s))<.20);
        assert.ok(!bikeHits(x,s,-.99,obstacles));
      }
      assert.ok(isAtWalkStop(site.entry,site));
      assert.ok(!isAtWalkStop({x:roadCenter(site.entry.s),s:site.entry.s},site));
    }
  }
});

test('bikes clear the market trolleys above their handles and land on them from above',()=>{
  for(const modelHeight of [undefined,()=>1.0175]){
    const {objects,obstacles}=build(MARKET_START,42,modelHeight);
    const carts=objects.filter(([key])=>key==='marketCart' || key==='marketNested');
    assert.equal(carts.length,3);
    for(const [key,x,baseY,z,,,,,yaw] of carts){
      const s=MARKET_START-z;
      const obstacle=obstacles.find(o=>o.x===x && o.distance===s && o.kind==='fixture');
      assert.ok(obstacle,key);
      const top=baseY+(modelHeight?.(key)??1.018);
      for(const heading of [yaw,yaw+Math.PI/2]){
        assert.ok(bikeHits(x,s,heading,[obstacle],undefined,baseY));
        assert.ok(bikeHits(x,s,heading,[obstacle],undefined,top-.02));
        assert.equal(bikeHits(x,s,heading,[obstacle],undefined,top),false);
        assert.equal(landingHeight(x,s,heading,undefined,[obstacle],top+.1,baseY),top);
        assert.equal(landingHeight(x,s,heading,undefined,[obstacle],top-.1,baseY),baseY);
      }
      assert.equal(walkerSupport(x,s,[obstacle],top+.1),top);
    }
  }
});

test('a pedestrian can reach the shelves and cafe from the parked bike and walk back',()=>{
  const {site,obstacles}=build(MARKET_START,4);
  const x=site.door.x+5.55, s=site.door.s;
  const walk=makeShoreWalk((px,ps)=>walkerHits(px,ps,obstacles));
  assert.ok(walk.dismount({x:x-13,s,yaw:0},site,0));
  function go(u,v){
    const tx=x+v,ts=s+u;
    walk.yaw=Math.atan2(walk.x-tx,ts-walk.s);
    for(let i=0;i<900 && Math.hypot(walk.x-tx,walk.s-ts)>.05;i++)walk.move(1,0,1/60);
    assert.ok(Math.hypot(walk.x-tx,walk.s-ts)<.06,'passage to '+[u,v]);
  }
  go(0,-3.7);
  go(-5.45,-3.7);
  go(-5.45,.45);
  go(0,.45);
  go(0,-.7);
  go(8.25,-.7);
  go(0,-.7);
  go(0,-11.6);
  assert.equal(walk.interact(),'mount');
  assert.ok(walkerHits(x-5.9,s+4,obstacles));
  assert.ok(walkerHits(x-1.64,s-3.32,obstacles));
  assert.ok(walkerHits(x-4.02,s+7.30,obstacles));
});

test('both cafe booths stop the walker along the seat and leave the aisle clear',()=>{
  const {site,obstacles}=build(MARKET_START,8);
  const x=site.door.x+5.55,s=site.door.s;
  for(const v of [-3.62,-.45]){
    for(const offset of [-.64,0,.64]){
      assert.ok(walkerHits(x+v+offset,s+10.6,obstacles));
    }
    assert.ok(walkerHits(x+v,s+9.64,obstacles)); // bistro table
    assert.ok(walkerHits(x+v,s+8.97,obstacles)); // chair across the table
    assert.ok(!walkerHits(x+v,s+8.30,obstacles));
  }
});

test('cafe partitions terminate on brick on both sides, and the espresso machine rests on the counter',()=>{
  const {objects,site,obstacles}=build(MARKET_START,9);
  const x=site.door.x+5.55,s=site.door.s;
  const walls=objects.filter(([key])=>key==='marketPartition');
  assert.equal(walls.length,6);
  for(const wall of walls){
    const z=wall[3],width=wall[4];
    assert.equal(wall[8],Math.PI/2);
    const u=-z-44;
    // Shared solid span between the neighbouring front and rear window frames.
    assert.ok(u-width/2>6.60 && u+width/2<7.99);
  }
  const counter=objects.find(([key])=>key==='marketCoffeeCounter');
  const brewer=objects.find(([key])=>key==='marketEspresso');
  assert.ok(Math.abs(brewer[2]-counter[2]-.956)<.001);
  assert.ok(Math.abs(brewer[3]-counter[3])+.351<.60);
  assert.ok(Math.abs(brewer[1]-counter[1])+.246<.385);
  assert.ok(walkerHits(x-4.85,s+7.82,obstacles));
  assert.ok(walkerHits(x+2.18,s+10.33,obstacles));
  for(const [u,v] of [[7.30,-1.2],[8.30,-3.62],[8.65,-4.85],[9.65,1.25]]){
    assert.ok(!walkerHits(x+v,s+u,obstacles));
  }
});
