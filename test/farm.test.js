import {KART_INSET,entry,exitLane,circuit,bayFloor,bayStation} from '../src/kart-layout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK, CINEMA_PERIOD, MARKET_START, districtAt, farmDistance, landmarkAt, roadCenter, selectRoute, marketDistance, radioStationDistance, kartDistance, detourForChunk, cinemaStation, stationDistance, lagoonStation } from '../src/coastline.js';
import { sampleAnimal } from '../src/livestock.js';
import { addFarm, barnApproach } from '../src/farm.js';
import { bikeHits, steeringAfterTravel, walkerHits } from '../src/collision.js';
import { isAtWalkStop, makeShoreWalk } from '../src/shore-walk.js';
import { Matrix4 } from 'three';
import { makeSurfaceProbe, rideableSurface } from '../src/rideable-props.js';
import { surfaceAt, surfaceHeightAt } from '../src/road-surface.js';

test('farms recur inland well away from the shop in either direction',()=>{
  for(let lap=-10;lap<=10;lap++){
    const farms=[];
    for(let s=lap*CINEMA_PERIOD;s<(lap+1)*CINEMA_PERIOD;s+=CHUNK){
      if(farmDistance(s)!==0)continue;
      farms.push(s);
      const shop=lap*CINEMA_PERIOD+MARKET_START;
      assert.ok(Math.min(s-shop,shop+CINEMA_PERIOD-s)>=10*CHUNK);
      assert.ok(!['station','cinema','lagoon'].includes(landmarkAt(s/CHUNK)?.kind));
      assert.equal(districtAt(s+38,12),'Прибрежная ферма');
      assert.equal(surfaceAt(10,s+38),'Гравий');
      assert.equal(surfaceAt(10,s+2),'Песок');
    }
    assert.equal(farms.length,1);
  }
});

test('farm rows, enclosures and walkable yard share the level terrain and leave an open entrance',()=>{
  const index=19, start=index*CHUNK, origin=roadCenter(start+42);
  const props=[],obstacles=[];
  const site=addFarm(index,(...p)=>props.push(p),[],obstacles);
  const blocked=(x,t)=>walkerHits(origin+x,start+t,obstacles);
  for(const key of ['farmCorn','farmPotatoes','farmSunflowers']){
    const plants=props.filter(([id])=>id===key);
    assert.ok(plants.length>=6);
    for(const [,x,y,z] of plants){
      assert.ok(Math.abs(surfaceHeightAt(x,start-z)-.055)<.005);
      assert.ok(y>=.055 && y<.18);
    }
  }
  for(const [key,left,right] of [['farmCow',16.7,25.3],['farmSheep',25.3,33.9]]){
    const animals=site.animals.filter(animal=>animal.key===key);
    assert.ok(animals.length>=2);
    for(const {homeX,homeZ} of animals)assert.ok(homeX>origin+left && homeX<origin+right && -homeZ>51 && -homeZ<64.5);
    for(let x=left;x<=right;x+=.19)assert.ok(blocked(x,51) && blocked(x,64.5));
    for(let t=51;t<=64.5;t+=.19)assert.ok(blocked(left,t) && blocked(right,t));
  }
  for(let x=4;x<24;x+=.25)assert.ok(!bikeHits(origin+x,start+38,-Math.PI/2,obstacles));
  assert.ok(isAtWalkStop(site.entry,site));
  for(let t=37;t<=58;t+=.2)assert.ok(!blocked(11.6,t),'walkway beside paddocks');
  for(let x=12;x<30;x+=.2)assert.ok(!blocked(x,35),'walkway to well and garden');
});

test('rider can park on the shoulder and around the farm, then walk back to the bike',()=>{
  for(const index of [-16,19]){
    const start=index*CHUNK, origin=roadCenter(start+CHUNK/2), obstacles=[];
    const site=addFarm(index,()=>{},[],obstacles);
    const walk=makeShoreWalk((x,s)=>walkerHits(x,s,obstacles));
    for(const [x,t] of [[6.5,38],[13,38],[24.5,44.8],[29.7,35.8],[13.4,61],[13.4,67.7],[45.3,52]]){
      for(const yaw of [0,Math.PI/2,Math.PI,-.8]){
        const park={x:origin+x,s:start+t,yaw};
        assert.ok(!bikeHits(park.x,park.s,yaw,obstacles), JSON.stringify({x,t,yaw}));
        assert.ok(walk.dismount(park,site,0));
        assert.ok(!walkerHits(walk.x,walk.s,obstacles));
        assert.equal(walk.interact(),'mount');
      }
    }
    assert.ok(!isAtWalkStop({x:origin,s:start+38},site));
    assert.ok(!walk.dismount(site.entry,site,4));
  }
});

test('dismount beside a paddock stays on the same side of its fence',()=>{
  const index=19,start=index*CHUNK,origin=roadCenter(start+CHUNK/2),obstacles=[];
  const site=addFarm(index,()=>{},[],obstacles);
  const walk=makeShoreWalk((x,s)=>walkerHits(x,s,obstacles));
  const park={x:origin+16.02,s:start+56,yaw:0};
  // The right-hand landing itself is clear, but the step to it crosses the gate line.
  assert.ok(!walkerHits(park.x+1.05,park.s,obstacles));
  assert.ok(walk.dismount(park,site,0));
  assert.ok(walk.x<park.x);
  assert.equal(walk.interact(),'mount');
});

test('farm turns follow the bars through a full U-turn and reverse in the opposite direction',()=>{
  const dt=1/60;
  for(const speed of [2,5,9]){
    for(const steer of [-1,1]){
      let yaw=-1.1;
      for(let i=0;i<360;i++){
        const next=steeringAfterTravel(yaw,steer,speed*dt,speed);
        assert.ok((next-yaw)*steer<0);
        yaw=next;
      }
      assert.ok(Math.abs(yaw+1.1)>Math.PI);
      assert.equal(steeringAfterTravel(yaw,0,speed*dt,speed),yaw);
      assert.ok((steeringAfterTravel(yaw,steer,-dt,1)-yaw)*steer>0);
    }
  }
});

test('the barn deck and both sloping shoulders meet the yard and support the rider up to the sill',()=>{
  const index=19,start=index*CHUNK,origin=roadCenter(start+CHUNK/2);
  const {deck,banks}=barnApproach(index),probe=makeSurfaceProbe();
  const surfaces=[deck,banks].map(geometry=>rideableSurface(geometry,new Matrix4()));
  const height=(x,t)=>probe(origin+x,-t,surfaceHeightAt(origin+x,start+t),surfaces);
  const ground=height(25,42);
  for(const t of [39.68,42,44.32]){
    let previous=ground;
    for(let x=25;x<31.9;x+=.05){
      const y=height(x,t);
      assert.ok(y>=previous-1e-5 && y-previous<.012);
      previous=y;
    }
    assert.ok(Math.abs(previous-ground-1.012)<.002);
  }
  for(const side of [-1,1]){
    let previous=height(30,42);
    for(let offset=0;offset<4;offset+=.025){
      const y=height(30,42+side*offset);
      assert.ok(y<=previous+.001 && previous-y<.025);
      previous=y;
    }
    assert.ok(Math.abs(previous-ground)<1e-5);
  }
});

test('a seeded ride varies the order of six stops and regenerates the same safe turnoffs when backtracking',()=>{
  const kinds={kart:kartDistance,radio:radioStationDistance,market:marketDistance,cinema:cinemaStation,farm:farmDistance,station:stationDistance};
  function route(lap){
    const plan={};
    for(let i=0;i<36;i++){
      const start=lap*CINEMA_PERIOD+i*CHUNK;
      for(const [kind,offset] of Object.entries(kinds))if(offset(start)===0){
        assert.equal(plan[kind],undefined);
        assert.ok(Math.abs(lagoonStation(start+CHUNK/2))>=1.5*CHUNK);
        if(kind==='cinema' || kind==='station')assert.equal(landmarkAt(start/CHUNK)?.kind,kind);
        if(kind==='market')assert.equal(surfaceAt(18,start+44),'Асфальт');
        if(kind==='kart'){
          assert.equal(detourForChunk(start/CHUNK),null);
          assert.equal(landmarkAt(start/CHUNK),null);
          const origin=start+KART_INSET;
          assert.equal(districtAt(origin+38,94),'Картодром «Шпилька»');
          for(const {x,s} of [entry[1],exitLane.at(-2),circuit[1],circuit[25]]){
            assert.equal(surfaceAt(x,origin+s),'Асфальт');
            assert.ok(Math.abs(surfaceHeightAt(roadCenter(origin+s)+x,origin+s)-.030)<.002);
          }
          const floor=surfaceHeightAt(roadCenter(origin+bayStation)+48.5,origin+bayStation);
          assert.equal(floor,bayFloor(48.5,bayStation));
        }
        if(kind==='radio'){
          assert.equal(detourForChunk(start/CHUNK),null);
          assert.equal(landmarkAt(start/CHUNK),null);
          assert.equal(districtAt(start+40,24),'Радиостанция «Прибой»');
          assert.equal(surfaceAt(18,start+44),'Асфальт');
        }
        if(kind==='farm')assert.equal(districtAt(start+42,20),'Прибрежная ферма');
        plan[kind]=start;
      }
    }
    assert.equal(Object.keys(plan).length,6);
    assert.equal(new Set(Object.values(plan)).size,6);
    return plan;
  }
  const orders=new Set(),firstRadioSites=new Set(),firstKartSites=new Set();
  try{
    for(const seed of [0,1,187,31415,0xffffffff]){
      selectRoute(seed);
      const origin=route(0);
      firstRadioSites.add(origin.radio);
      firstKartSites.add(origin.kart);
      let previous;
      for(let lap=-15;lap<=15;lap++){
        const plan=route(lap);
        orders.add(Object.keys(plan).sort((a,b)=>plan[a]-plan[b]).join(','));
        assert.ok(Math.abs(plan.farm-plan.market)>=10*CHUNK);
        if(previous)assert.ok(Math.min(plan.farm-previous.market,plan.market-previous.farm)>=10*CHUNK);
        previous=plan;
      }
      assert.deepEqual(route(0),origin);
    }
    assert.ok(firstRadioSites.size>1);
    assert.ok(firstKartSites.size>1);
    // Rotations and reversals of six fixed stops permit only twelve orders.
    assert.ok(orders.size>12);
  }finally{selectRoute(undefined);}
});

test('grazing and standing are stationary, steps follow the nose and stay inside each pen',()=>{
  const index=19,origin=roadCenter((index+.5)*CHUNK);
  for(const seed of [3,12,87]){
    const {animals}=addFarm(index,()=>{},[],[],seed);
    for(const animal of animals){
      const cow=animal.key==='farmCow',left=cow?16.7:25.3,right=cow?25.3:33.9;
      const modes=new Set(),p={},prev={};
      for(let time=0;time<80;time+=.1){
        sampleAnimal(animal,time,p);
        for(const key of ['idle','walk','graze'])if(p[key]>.99)modes.add(key);
        assert.ok(Math.abs(p.idle+p.walk+p.graze-1)<1e-8);
        for(const along of [cow?-1.2:-.55,cow?1.50:.72])for(const side of [-.4,.4]){
          const x=p.x-origin+Math.sin(p.yaw)*along+Math.cos(p.yaw)*side;
          const t=-p.z-Math.cos(p.yaw)*along+Math.sin(p.yaw)*side;
          assert.ok(x>left && x<right && t>51 && t<64.5);
        }
        if(time>0){
          const dx=p.x-prev.x,dz=p.z-prev.z,dist=Math.hypot(dx,dz);
          assert.ok(dist<=animal.pace*.101);
          if(p.walk===0 && prev.walk===0)assert.ok(dist<1e-8);
          if(dist>.00001)assert.ok((dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))/dist>.99);
        }
        Object.assign(prev,p);
      }
      assert.equal(modes.size,3);
    }
  }
});
