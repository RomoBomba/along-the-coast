import assert from 'node:assert/strict';
import test from 'node:test';
import { CHUNK, ROAD, roadHeight, selectRoute, detourForChunk, roadCenter, marketDistance, farmDistance,
  stationDistance, cinemaStation, lagoonStation, shallowWaterLimit, WATER_LEVEL } from '../src/coastline.js';
import { detourSection,detourMargin } from '../src/detour-layout.js';
import { addDetourScenery, nearDetour } from '../src/detour-scenery.js';
import { ROAD_STRIP, inlandEdgeSpans, surfaceAt, surfaceHeightAt } from '../src/road-surface.js';
import { DuneJump } from '../src/dune-jump.js';
import { isAtWalkStop } from '../src/shore-walk.js';
import { bikeHits,walkerHits } from '../src/collision.js';

function sector(n) {
  return [...new Set(Array.from({length:36},(_,i)=>detourForChunk(n*36+i)))].filter(Boolean);
}

test('each sector has three continuous, repeatable detours with two highway connections',()=>{
  const orders=new Set();
  for(const seed of [1,17,187,134789]){
    selectRoute(seed);
    const original=sector(0);
    orders.add(original.map(r=>r.kind).join(','));
    for(let n=-12;n<=12;n++){
      const routes=sector(n);
      assert.deepEqual(routes.map(r=>r.kind).sort(),['highway','lighthouse','quarry']);
      for(const route of routes){
        assert.ok(route.length>=CHUNK*2);
        for(const end of [route.start,route.start+route.length]){
          const {center,grade}=detourSection(route,end);
          assert.ok(Math.abs(center)<3.8 && grade<.1);
        }
        for(let s=route.start;s<route.start+route.length;s+=CHUNK){
          assert.equal(detourForChunk(s/CHUNK),route);
          for(const distance of [marketDistance,farmDistance,stationDistance,cinemaStation])assert.notEqual(distance(s),0);
          if(route.kind!=='lighthouse') assert.ok(Math.abs(lagoonStation(s+CHUNK/2))>=1.6*CHUNK);
        }
      }
    }
    assert.deepEqual(original,sector(0));
  }
  assert.ok(orders.size>1);
});

test('each quarry has just two breakaway markers on its outside shoulder',()=>{
  for(const seed of [1,17,187]){
    selectRoute(seed);
    for(const n of [-1,0,1]){
      const route=sector(n).find(r=>r.kind==='quarry'),items=[],solids=[];
      for(let s=route.start;s<route.start+route.length;s+=CHUNK){
        addDetourScenery(s/CHUNK,route,()=>{},solids,[],items);
      }
      assert.deepEqual(items.filter(p=>p.signType).map(p=>p.signType),['quarryTurn','quarryReturn']);
      const markers=items.filter(p=>p.kind==='roadside-post');
      assert.equal(markers.length,2);
      assert.ok(markers[0].distance<route.start+route.length*.4);
      assert.ok(markers[1].distance>route.start+route.length*.7);
      for(const post of markers){
        const s=post.distance,offset=post.x-roadCenter(s);
        assert.ok(detourMargin(detourSection(route,s),offset)<-1);
        assert.ok(!bikeHits(post.x,s,0,solids));
      }
    }
  }
});

test('inland edge paint leaves the shop, both fuel entrances and both highway forks open',()=>{
  for(const seed of [1,17,187]){
    selectRoute(seed);
    for(let index=-36;index<36;index++){
      const start=index*CHUNK, spans=inlandEdgeSpans(index);
      const painted=t=>spans.some(([a,b])=>a<=start+t && start+t<=b);
      if(marketDistance(start)===0){
        for(const t of [3,38,74])assert.ok(painted(t));
        for(const t of [14,20,27])assert.ok(!painted(t));
      }
      if(stationDistance(start)===0){
        for(const t of [10,20,69,75])assert.ok(!painted(t));
        assert.ok(painted(40));
      }
      const route=detourForChunk(index);
      if(route?.kind!=='highway')continue;
      if(start===route.start)assert.ok(!painted(2));
      if(start+CHUNK===route.start+route.length)assert.ok(!painted(CHUNK-2));
      const mid=route.start+route.length/2;
      if(mid>=start && mid<start+CHUNK)assert.ok(painted(mid-start));
    }
  }
});

test('the sand between highways stays below the main road and its white line',()=>{
  for(const seed of [1,17,187]){
    selectRoute(seed);
    const route=sector(0).find(r=>r.kind==='highway');
    for(let s=route.start;s<route.start+route.length;s+=.5){
      for(const lateral of [2.3,3.1,3.51,ROAD-.03]){
        const surface=surfaceHeightAt(roadCenter(s)+lateral,s);
        assert.ok(surface<=roadHeight(lateral,s)+ROAD_STRIP.lift+.0001);
      }
    }
  }
});

test('quarry has two jumpable crests and a level bypass in either direction',()=>{
  for(const seed of [1,18,187]){
    selectRoute(seed);
    const r=sector(0).find(r=>r.kind==='quarry');
    for(const direction of [1,-1])for(const line of ['center','bypass']){
      const jumps=new DuneJump(),speed=80/3.6,dt=1/60;
      const x=s=>roadCenter(s)+detourSection(r,s)[line];
      let peak=0,count=0;
      for(let s=r.start+r.length*(direction>0?.12:.88);(s-r.start)/r.length>.11 && (s-r.start)/r.length<.89;){
        const slope=x(s+.5)-x(s-.5),yaw=Math.atan2(-slope*direction,direction),previous=jumps.airborne;
        const floor=surfaceHeightAt(x(s),s);
        jumps.update(dt,floor,x(s),s,yaw,speed,surfaceAt(x(s)-roadCenter(s),s)==='Песок');
        if(!previous && jumps.airborne)count++;
        peak=Math.max(peak,jumps.clearance);
        s+=dt*speed*Math.cos(yaw);
      }
      assert.equal(count,line==='center'?2:0);
      assert.ok(line==='center'?peak>.4:peak===0);
      assert.equal(jumps.airborne,false);
    }
  }
});

test('there is one lighthouse per sector, with an unobstructed gravel approach, parking and walking access',()=>{
  selectRoute(187);
  const r=sector(0).find(r=>r.kind==='lighthouse'),stops=[],parts=[],obstacles=[];
  for(let s=r.start;s<r.start+r.length;s+=CHUNK){
    addDetourScenery(s/CHUNK,r,(key)=>parts.push(key),obstacles,stops);
  }
  assert.equal(parts.filter(k=>k==='routeTower').length,1);
  assert.equal(stops.length,1);
  const s=r.start+r.length*.5,{center}=detourSection(r,s),x=roadCenter(s)+center;
  assert.ok(isAtWalkStop({x,s},stops[0]));
  assert.ok(stops[0].door.x>roadCenter(s)+shallowWaterLimit(s));
  for(let t=r.start+3;t<r.start+r.length-3;t+=.5){
    const {center}=detourSection(r,t);
    assert.ok(center>shallowWaterLimit(t)+2.5);
    assert.ok(!bikeHits(roadCenter(t)+center,t,0,obstacles));
    if(Math.abs(center)>4)assert.equal(surfaceAt(center,t),'Гравий');
  }
});

test('both lighthouse doors and the internal passage admit a walker while the walls stop them',()=>{
  selectRoute(187);
  const r=sector(0).find(r=>r.kind==='lighthouse'),parts=[],stops=[],walls=[],markers=[];
  for(let s=r.start;s<r.start+r.length;s+=CHUNK)addDetourScenery(s/CHUNK,r,(...p)=>parts.push(p),walls,stops,markers);
  const s=r.start+r.length*.5, x=parts.find(([k])=>k==='routeTower')[1];
  const blocked=(u,v)=>walkerHits(x+.8*u,s-.8*v,walls);
  for(const u of [-5.99,1.67])for(let v=1.6;v<5;v+=.12)assert.equal(blocked(u,v),false);
  assert.ok(blocked(.97,3.87),'the half-open cottage leaf blocks its own footprint');
  for(let u=-5.0;u<-1;u+=.12){
    for(const v of [-.42,0,.42])assert.equal(blocked(u,v),false);
  }
  for(const u of [-3.64,-3.29,-2.53]){
    for(const v of [-.85,.85])assert.ok(blocked(u,v),'solid jamb along the full passage');
  }
  // A walker can cross the furnished tower, turn into the house and exit on the porch.
  const path=[[-5.99,4.85],[-5.99,1.7],[-5.57,.27],[-3.45,.02],[-1.3,0],[1.67,1.25],[1.67,4.85]];
  for(let i=1;i<path.length;i++){
    const [u,v]=path[i-1],[endU,endV]=path[i];
    const steps=Math.ceil(Math.hypot(endU-u,endV-v)/.1);
    for(let j=0;j<=steps;j++)assert.equal(blocked(u+(endU-u)*j/steps,v+(endV-v)*j/steps),false);
  }
  for(const [u,v] of [[-.5,3.14],[5.21,0],[-3.29,1.7],[-5.99,-3.16]])assert.ok(blocked(u,v));
  for(const reverse of [false,true]){
    const pole=markers.find(p=>p.signType==='lighthouse'+(reverse?'Return':'Turn'));
    assert.equal(pole.yaw,reverse?Math.PI:0);
    const clearance=(pole.distance-pole.board.distance)*(reverse?-1:1)-pole.halfDepth;
    assert.ok(clearance>pole.board.halfDepth);
    assert.ok(!walkerHits(pole.x,pole.distance,walls));
  }
});

test('a dry strip outside the lighthouse rocks leads back to the road on both sides',()=>{
  for(const seed of [1,17,187]){
    selectRoute(seed);
    const route=sector(0).find(r=>r.kind==='lighthouse'),mid=route.start+route.length/2,solids=[];
    for(let s=route.start;s<route.start+route.length;s+=CHUNK)addDetourScenery(s/CHUNK,route,()=>{},solids,[]);
    function check(offset,s,yaw){
      const x=roadCenter(s)+offset,y=surfaceHeightAt(x,s);
      assert.ok(y>WATER_LEVEL && offset>shallowWaterLimit(s)+1);
      assert.ok(!walkerHits(x,s,solids,.24,y) && !bikeHits(x,s,yaw,solids));
    }
    for(const sign of [-1,1]){
      for(let d=0;d<18;d+=.5){
        const s=mid+d*sign;
        check(-42,s,sign===1?0:Math.PI);
        assert.ok(nearDetour(route,roadCenter(s)-42,s,1));
      }
      for(let offset=-42;offset<=0;offset+=.5)check(offset,mid+18*sign,-Math.PI/2);
    }
  }
});

test('the notice board marks the turnoff and the garden keeps both lighthouse approaches clear',()=>{
  selectRoute(187);
  const route=sector(0).find(r=>r.kind==='lighthouse');
  const parts=[],stops=[],obstacles=[];
  for(let start=route.start;start<route.start+route.length;start+=CHUNK){
    addDetourScenery(start/CHUNK,route,(key,x,y,z)=>parts.push({key,x,s:start-z}),obstacles,stops);
  }
  const board=parts.find(p=>p.key==='yardBoard'),tower=parts.find(p=>p.key==='routeTower');
  assert.ok(board.s>route.start && board.s<route.start+20);
  const lane=roadCenter(board.s)+detourSection(route,board.s).center;
  assert.ok(board.x<lane-3 && board.x>lane-7);
  const doors=[stops[0].door,{x:tower.x-.8*5.99,s:tower.s-.8*3.28}];
  for(const p of parts.filter(p=>['yardThorn','shoreStoneA','shoreStoneB','shoreTomato','yardCorn'].includes(p.key))){
    for(const door of doors)assert.ok(Math.hypot(p.x-door.x,p.s-door.s)>9);
  }
});

test('the old highway has one level campsite with room to park clear of its lanes',()=>{
  for(const seed of [1,18,187]){
    selectRoute(seed);
    for(const r of sector(0).filter(r=>r.kind==='highway')){
      const items=[],sites=[],solids=[];
      for(let s=r.start;s<r.start+r.length;s+=CHUNK)addDetourScenery(s/CHUNK,r,(...p)=>items.push(p),solids,sites);
      const {s,offset}=r.camp, x=roadCenter(s)+offset;
      assert.equal(sites.length,1);
      assert.ok(isAtWalkStop({x:x+8,s},sites[0]));
      const height=surfaceHeightAt(x,s);
      for(const key of ['campTent','campRing','campBag','campTrout','campFilter','campHatchet']){
        const props=items.filter(p=>p[0]===key);
        assert.equal(props.length,1);
        assert.ok(Math.abs(props[0][2]-height)<.12);
      }
      for(let t=s-10;t<s+10;t+=.5)assert.ok(!bikeHits(roadCenter(t)+detourSection(r,t).center,t,0,solids));
    }
  }
});
