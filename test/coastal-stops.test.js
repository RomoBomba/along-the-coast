import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK, WATER_LEVEL, LAGOON_CENTER, LAGOON_PERIOD, CINEMA_PERIOD, CINEMA_START, boatyardStart,
  groundHeight, roadCenter, shoreOffset, shallowWaterLimit, selectRoute, landmarkAt, bridgeLift, districtAt, districtIndex,
  boardwalkDistance,radioStationDistance,kartDistance,saltSiteAt,farmDistance,marketDistance,stationDistance,cinemaStation,detourForChunk,townOrigin} from '../src/coastline.js';
import {surfaceHeightAt,surfaceAt} from '../src/road-surface.js';
import {addHotelParking} from '../src/parking.js';
import {addLandmark} from '../src/landmarks.js';
import {bikeHits,boxObstacle,edgeSpeedLimit,landingHeight,moveBike,walkerHits} from '../src/collision.js';

test('boardwalks keep their own stretch of level beach after streaming out and back',t=>{
  t.after(()=>selectRoute(undefined));
  const sites=new Set();
  for(let seed=1;seed<=12;seed++){
    selectRoute(seed);
    const start=-boardwalkDistance(0);
    if(!Number.isFinite(start))continue;
    sites.add(start);
    assert.equal(landmarkAt(start/CHUNK),null);
    assert.equal(detourForChunk(start/CHUNK),null);
    assert.equal(saltSiteAt(start),null);
    for(const distance of [kartDistance,radioStationDistance,farmDistance,marketDistance])
      assert.notEqual(distance(start),0);
    const s=start+36,x=roadCenter(s)+shoreOffset(s)+8;
    assert.equal(districtAt(s,x-roadCenter(s)),'Приморская набережная');
    for(let i=1;i<=7;i++)boardwalkDistance(-CINEMA_PERIOD*i);
    assert.equal(boardwalkDistance(s),36);
    const heights=[-5,0,5].flatMap(dx=>[-10,0,22].map(d=>surfaceHeightAt(x+dx,s+d)));
    assert.ok(Math.max(...heights)-Math.min(...heights)<.25);
  }
  assert.ok(sites.size>2);
});

function fixtures(index,rideSeed=0) {
  const obstacles=[],parts=[];
  const add=(...part)=>parts.push(part);
  const solid=(key,x,y,z,w,h,d,color,yaw)=>{add(key,x,y,z,w,h,d,color,yaw);
    obstacles.push(boxObstacle(x,index*CHUNK-z,w,d,yaw));};
  addLandmark(index,landmarkAt(index),add,solid,[],obstacles,rideSeed);
  return {obstacles,parts};
}

test('inland ridges join across chunks and return after their route sectors leave the cache',t=>{
  t.after(()=>selectRoute(undefined));
  selectRoute(15);
  const height=(x,s)=>surfaceHeightAt(roadCenter(s)+x,s);
  const samples=[];
  for(let sector=-5;sector<=5;sector++){
    for(let i=0;i<36;i++){
      const s=sector*CINEMA_PERIOD+i*CHUNK;
      assert.ok(height(224,s)>2,'a distant ridge continues in both directions');
      for(const x of [112,145,160,224]){
        assert.ok(Math.abs(height(x,s-.001)-height(x,s+.001))<.005,'continuous across a chunk boundary');
        samples.push([x,s,height(x,s)]);
      }
    }
  }
  for(const [x,s,y] of samples.reverse()) assert.equal(height(x,s),y);
});

test('the inland slope stays below the playable surface of the landward town court',()=>{
  for(const sector of [-4,-2,0,2,4]){
    const town=townOrigin(sector);
    for(let ds=-16;ds<=16;ds+=2) for(let dx=-9.5;dx<=9.5;dx++){
      assert.ok(surfaceHeightAt(town.x+86.8+dx,town.s+81+ds)<.18);
    }
  }
});

test('the boatyard has its own roadside district, clear approaches and access to the pier',t=>{
  t.after(()=>selectRoute(undefined));
  const sites=new Set();
  for(let seed=0;seed<64;seed++){
    selectRoute(seed);
    sites.add(boatyardStart);
    assert.equal(landmarkAt(boatyardStart/CHUNK)?.kind,'boatyard');
    assert.equal(detourForChunk(boatyardStart/CHUNK),null);
    for(const offset of [-CHUNK,0,CHUNK]){
      for(const stop of [farmDistance,marketDistance,stationDistance,cinemaStation])
        assert.notEqual(stop(boatyardStart+offset),0);
    }
    for(const offset of [11,75]){
      const s=boatyardStart+offset;
      assert.equal(surfaceAt(-3.7,s),'Асфальт');
      assert.equal(surfaceAt(-5,s),'Гравий');
      assert.ok(Math.abs(surfaceHeightAt(roadCenter(s)-3.7,s)-.013)<.0001);
    }
    const pier=boatyardStart+56;
    const beach=boatyardStart+31,oldLimit=shoreOffset(beach)+.85;
    const open=()=>false;
    const along=moveBike(beach,oldLimit-2,14,0,0,open);
    assert.ok(!along.hitEdge && Math.abs(along.distance-(beach+14))<1e-8,'ride along the newly opened shallows');
    assert.ok(edgeSpeedLimit(beach,oldLimit,Math.PI/2,1)>5,'the bike can cross the former stop line');
    const outward=moveBike(beach,oldLimit,0,-8,Math.PI/2,open);
    assert.ok(outward.hitEdge && Math.abs(outward.lateral-(oldLimit-4))<.001);
    const tip=roadCenter(boatyardStart+42)-45.15;
    const heightAtProp=(x,q)=>surfaceHeightAt(roadCenter(boatyardStart+42)+x,boatyardStart+q);
    assert.ok(heightAtProp(-35.6,40)>WATER_LEVEL,'beached rowboat on dry land');
    assert.ok(heightAtProp(-40.9,51.25)<WATER_LEVEL-.12,'moored rowboat in water');
    assert.ok(roadCenter(pier)+shallowWaterLimit(pier)<=tip+.001);
    assert.ok(roadCenter(pier+3)+shallowWaterLimit(pier+3)>tip+1);
    assert.equal(districtAt(pier,-24),'Лодочная мастерская');
    assert.equal(districtAt(pier,0),'Лодочная мастерская');
    assert.equal(districtAt(pier,16),'Лодочная мастерская');
  }
  assert.equal(sites.size,6);
});

test('both beach approaches to the boatyard stay open through the surf',t=>{
  t.after(()=>selectRoute(undefined));
  const sites=new Set();
  for(let seed=0;seed<64;seed++){
    selectRoute(seed);
    if(sites.has(boatyardStart))continue;
    sites.add(boatyardStart);
    for(const [end,direction] of [[0,-1],[CHUNK,1]]){
      for(let d=0;d<=60;d+=2){
        const s=boatyardStart+end+direction*d,shore=shoreOffset(s);
        assert.ok(shallowWaterLimit(s)<=shore-3,'room to ride through the surf on the approach');
        assert.ok(edgeSpeedLimit(s,shore,Math.PI/2,1)>5,'cross the waterline under throttle');
      }
      // Some routes join the wider existing shallows of the lighthouse instead.
      const approachChunk=boatyardStart/CHUNK+direction;
      if(detourForChunk(approachChunk)?.kind==='lighthouse')continue;
      let previous=4;
      for(let d=60;d<=CHUNK;d++){
        const s=boatyardStart+end+direction*d;
        const extra=shoreOffset(s)+.85-shallowWaterLimit(s);
        assert.ok(extra<=previous+1e-8 && previous-extra<.3,'gradual return to the ordinary beach');
        previous=extra;
      }
      assert.equal(previous,0);
    }
  }
});

test('tidal crossings line up with the road in both directions and have solid rails',()=>{
  for (const center of [LAGOON_CENTER-LAGOON_PERIOD,LAGOON_CENTER,LAGOON_CENTER+LAGOON_PERIOD]) {
    const index=Math.floor(center/CHUNK);
    const obstacles=[...fixtures(index-1).obstacles,...fixtures(index).obstacles];
    assert.equal(districtAt(center),'Приливная лагуна');
    assert.ok(groundHeight(-10,center)<-.3 && groundHeight(17,center)<-.3);
    assert.ok(groundHeight(0,center)<-.3);
    for(let ds=-84;ds<=84;ds+=.5){
      const s=center+ds,x=roadCenter(s);
      assert.ok(Math.abs(surfaceHeightAt(x,s)-bridgeLift(s)-.013)<.01);
      assert.ok(!bikeHits(x,s,0,obstacles));
    }
    assert.ok(bikeHits(roadCenter(center)+3.75,center,0,obstacles));
    assert.equal(bridgeLift(center-84),0);
    assert.equal(bridgeLift(center+84),0);
    assert.ok(bridgeLift(center)>3.5);
  }
});

test('crash slabs match the rendered bridge pitch and leave an open channel below',()=>{
  for(const index of [LAGOON_CENTER/CHUNK-1,LAGOON_CENTER/CHUNK]){
    const {parts,obstacles}=fixtures(index);
    const decks=parts.filter(([key,,,,,height])=>key==='concrete' && height===.52);
    const slabs=obstacles.filter(o=>o.kind==='bridge-span').flatMap(o=>o.crashParts??[]);
    assert.ok(decks.length>0);
    assert.equal(slabs.length,decks.length);
    for(const [i,[,x,y,z,width,,length,,yaw,pitch]] of decks.entries()){
      const slab=slabs[i],s=index*CHUNK-z;
      assert.equal(slab.distance,s);
      assert.equal(slab.x,x);
      assert.equal(slab.pitch,pitch);
      assert.equal(slab.cos,Math.cos(yaw));
      assert.equal(2*slab.halfDepth,length);
      assert.equal(2*slab.halfWidth,width);
      assert.ok(Math.abs(slab.bottom-(y-.26))<1e-6);
      if(Math.abs(s-LAGOON_CENTER)<16)
        assert.ok(slab.bottom-surfaceHeightAt(x,s,-1)>3);
    }
  }
});

test('the submerged sand on either side of each bridge joins both banks',()=>{
  for(const center of [LAGOON_CENTER-LAGOON_PERIOD,LAGOON_CENTER,LAGOON_CENTER+LAGOON_PERIOD]){
    const index=Math.floor(center/CHUNK);
    const obstacles=[...fixtures(index-1).obstacles,...fixtures(index).obstacles];
    for(const lateral of [-12,8,20]){
      let previous;
      for(let ds=-CHUNK;ds<=CHUNK;ds+=.5){
        const s=center+ds, x=roadCenter(s)+lateral;
        const floor=surfaceHeightAt(x,s);
        assert.ok(!bikeHits(x,s,0,obstacles));
        assert.ok(floor>=WATER_LEVEL-.23);
        if(Math.abs(ds)<=15){
          assert.equal(surfaceAt(lateral,s),'Мелководье');
          assert.ok(floor<WATER_LEVEL-.14);
        }
        if(Math.abs(ds)===CHUNK) assert.ok(floor>WATER_LEVEL);
        if(previous!==undefined) assert.ok(Math.abs(floor-previous)<.23);
        previous=floor;
      }
    }
  }
});

test('the lagoon bed crosses underneath the highway between its solid piers',()=>{
  for(const center of [LAGOON_CENTER-LAGOON_PERIOD,LAGOON_CENTER,LAGOON_CENTER+LAGOON_PERIOD]){
    const index=Math.floor(center/CHUNK);
    const obstacles=[...fixtures(index-1).obstacles,...fixtures(index).obstacles];
    for(const offset of [0,30]){
      const s=center+offset;
      for(let lateral=-10;lateral<=11;lateral+=.2){
        const x=roadCenter(s)+lateral,y=surfaceHeightAt(x,s,-.15);
        assert.ok(y<.09);
        assert.equal(bikeHits(x,s,Math.PI/2,obstacles,undefined,y+.017),false);
        assert.equal(walkerHits(x,s,obstacles,.24,y),false);
      }
    }
    assert.equal(surfaceAt(0,center,-.4),'Мелководье');
    assert.equal(surfaceAt(0,center,3.7),'Асфальт');
    const pier=obstacles.find(o=>o.radius===.335 && o.distance>center);
    assert.ok(bikeHits(pier.x,pier.distance,0,obstacles,undefined,-.4));
    assert.ok(walkerHits(pier.x,pier.distance,obstacles,.24,-.4));
    assert.equal(walkerHits(pier.x,pier.distance,obstacles,.24,bridgeLift(pier.distance)+.02),false);
    const low=center+45;
    assert.ok(bikeHits(roadCenter(low),low,Math.PI/2,obstacles,undefined,surfaceHeightAt(roadCenter(low),low,0)));
  }
});

test('the drive-in has an accessible gravel aisle from the road and recurs less often than the bridge',()=>{
  for(const start of [CINEMA_START-CINEMA_PERIOD,CINEMA_START,CINEMA_START+CINEMA_PERIOD]){
    const {obstacles,parts}=fixtures(start/CHUNK);
    assert.equal(parts.filter(p=>p[0]==='film').length,1);
    const cart=parts.find(p=>p[0]==='foodCart');
    assert.ok(cart && bikeHits(cart[1],start-cart[3],0,obstacles));
    const cars=parts.filter(p=>p[0]==='parkedSedan' || p[0]==='parkedWagon');
    assert.equal(cars.length,5);
    assert.equal(new Set(cars.map(p=>p[0])).size,2);
    for (const [,x,,z,width,,length,,angle] of cars) {
      const bounds=obstacles.find(o=>o.x===x && o.distance===start-z);
      assert.equal(bounds.halfWidth,width/2);
      assert.equal(bounds.halfDepth,length/2);
      assert.equal(bounds.cos,Math.cos(angle));
      assert.ok(bikeHits(x,start-z,0,obstacles));
    }
    const film=parts.find(p=>p[0]==='film');
    for(let ds=0;ds<82;ds++){
      const x=ds<=48 ? .8+ds*.235 : 12.08-(ds-48)*.24;
      const s=start+ds;
      assert.ok(!bikeHits(roadCenter(s)+x,s,0,obstacles));
      // Levelling the cinema lot must not push the sand mesh through the asphalt.
      for (const lane of [-3.7,0,2.4,3.7])
        assert.ok(Math.abs(surfaceHeightAt(roadCenter(s)+lane,s)-.013)<.0001);
      if(ds>=35 && ds<57)assert.equal(surfaceAt(x,s),'Гравий');
    }
    assert.ok(film[3]<-65);
    assert.notEqual(landmarkAt(start/CHUNK+12)?.kind,'cinema');
  }
});

test('hotel parking leaves the carriageway, walkway and porch approaches clear on repeated visits',()=>{
  const models=new Set();
  let spaces=0,empty=0;
  for (let index=-36;index<=36;index++) {
    const phase=districtIndex(index);
    if (![0,1,2,3,10,11].includes(phase) || landmarkAt(index)?.kind==='lagoon') continue;
    const start=index*CHUNK, fronts=[{s:start+22,depth:18}];
    if (phase!==3 && phase!==10) fronts.push({s:start+58,depth:21});
    const place=(reserved=[])=>{
      const parts=[],obstacles=[];
      addHotelParking(index,fronts,(...p)=>parts.push(p),reserved,obstacles);
      return {cars:parts.filter(([key])=>key!=='carShadow'),obstacles};
    };
    const {cars,obstacles}=place();
    assert.deepEqual(place(),{cars,obstacles});
    for (const [model,x,y,z,,,,,angle] of cars) {
      models.add(model);
      const s=start-z, o=obstacles.find(o=>o.x===x && o.distance===s);
      assert.ok(bikeHits(x,s,angle,obstacles));
      const side=Math.abs(o.cos)*o.halfWidth+Math.abs(o.sin)*o.halfDepth;
      assert.ok(x-side-roadCenter(s)>4.9 && x+side-roadCenter(s)<8.6);
      assert.ok(fronts.every(f=>Math.abs(f.s+f.depth*.24-s)>o.halfDepth+2));
      assert.ok(Math.abs(y-surfaceHeightAt(x,s))<.07);
      for(let ds=-4;ds<=4;ds+=.5) assert.ok(!bikeHits(roadCenter(s+ds)+3.8,s+ds,0,obstacles));
    }
    spaces+=cars.length;
    if (!cars.length) empty++;
    assert.equal(place([{left:-20,right:30,front:start,back:start+CHUNK}]).cars.length,0);
  }
  assert.equal(models.size,2);
  assert.ok(spaces>0 && empty>0);
});

test('the station has three solid parked cars, an open parallel bay and two through lanes',()=>{
  for(const index of [-19,17,53]){
    const start=index*CHUNK,cx=roadCenter(start+40);
    assert.equal(districtAt(start+40),'Заправка «Волна»');
    const {obstacles,parts}=fixtures(index);
    const cars=parts.filter(([key])=>key==='parkedSedan'||key==='parkedWagon');
    assert.equal(cars.length,3);
    assert.equal(new Set(cars.map(([key])=>key)).size,2);
    for(const [key,x,,z,,,,,angle] of cars){
      assert.ok(bikeHits(x,start-z,angle,obstacles),key);
    }
    // Travel along the front and back of the island in either direction.
    for(const dx of [11.6,18.2])for(const yaw of [0,Math.PI]){
      for(let t=23;t<58;t+=.5)assert.ok(!bikeHits(cx+dx,start+t,yaw,obstacles));
    }
    const bay=[18,28,38,48].find(t=>cars.every(part=>Math.abs(-part[3]-t)>1));
    assert.notEqual(bay,undefined);
    for(let t=bay-6;t<bay+5;t+=.25){
      const x=cx+18.2+(t-bay+6)*.32;
      assert.ok(!bikeHits(x,start+t,-.31,obstacles));
      assert.equal(surfaceAt(x-roadCenter(start+t),start+t),'Гравий');
    }
    for(let t=0;t<CHUNK;t++)assert.ok(!bikeHits(roadCenter(start+t)+1,start+t,0,obstacles));
  }
});

test('the rescue tower, boards and offshore float line leave the approach open',()=>{
  for(const index of [-68,4,40]){
    const start=index*CHUNK;
    assert.equal(districtAt(start+44),'Пляж спасателей');
    const {parts,obstacles}=fixtures(index);
    assert.equal(parts.filter(([key])=>key==='lifeguard').length,1);
    const boards=parts.filter(([key])=>key==='boards');
    assert.equal(boards.length,1);
    assert.ok(bikeHits(boards[0][1],start-boards[0][3],0,obstacles));
    for(let t=5;t<78;t+=.5){
      for(const dx of [-7,-3,1])assert.ok(!bikeHits(roadCenter(start+t)+dx,start+t,0,obstacles));
    }
    for(const [,x,,z] of parts.filter(([key])=>key==='round')){
      const at=start-z;
      assert.ok(x-roadCenter(at)<shoreOffset(at)-5);
    }
  }
  assert.equal(landmarkAt(12*12+4).kind,'marina');
});

test('station parking is repeatable on return and varies by stop and ride',()=>{
  const vacant=new Set(), faces=new Set(),colours=new Set(),patterns=new Set();
  const lineup=(index,seed)=>fixtures(index,seed).parts.filter(([key])=>key==='parkedSedan'||key==='parkedWagon');
  for(let seed=0;seed<100;seed++) {
    const cars=lineup(17,seed);
    assert.deepEqual(cars,lineup(17,seed));
    assert.equal(new Set(cars.map(car=>car[7])).size,3);
    assert.equal(new Set(cars.map(car=>car[0])).size,2);
    const space=[18,28,38,48].find(t=>cars.every(part=>Math.abs(-part[3]-t)>1));
    vacant.add(space);
    for(const car of cars){faces.add(Math.cos(car[8])>0);colours.add(car[7]);}
    patterns.add(cars.map(car=>car[0]+' '+car[7]).join('/'));
  }
  assert.deepEqual(vacant,new Set([18,28,38,48]));
  assert.equal(faces.size,2);
  assert.ok(colours.size>=5 && patterns.size>20);
  const signature=cars=>cars.map(car=>[car[0],car[3],car[7],car[8]]);
  assert.notDeepEqual(signature(lineup(17,815)),signature(lineup(53,815)));
});

test('the drive-in redraws five occupied bays per ride and keeps its aisle clear',()=>{
  const occupied=new Set(),paint=new Set(),patterns=new Set();
  for(const index of [-31,5,41]){
    const start=index*CHUNK;
    for(let seed=0;seed<24;seed++){
      const {obstacles,parts}=fixtures(index,seed);
      const cars=parts.filter(([key])=>key==='parkedSedan'||key==='parkedWagon');
      assert.equal(cars.length,5);
      assert.equal(new Set(cars.map(car=>car[0])).size,2);
      assert.deepEqual(fixtures(index,seed).parts,parts);
      const slots=[];
      for(const [,x,,z,,,,color,yaw] of cars) {
        paint.add(color);
        const slot=[Math.round((x-roadCenter(start+42))*2)/2,z].join(',');
        occupied.add(slot);slots.push(slot);
        for(const other of cars)if(other[1]!==x || other[3]!==z)
          assert.ok(Math.hypot(x-other[1],z-other[3])>6);
        // The nose points toward the screen at z=-73.
        const angle=Math.atan2(x-roadCenter(start+42)-22,73+z);
        assert.ok(Math.abs(yaw-angle)<.38);
      }
      patterns.add(slots.sort().join('/'));
      for(let ds=0;ds<82;ds++){
        const lat=ds<=48?.8+ds*.235:12.08-(ds-48)*.24;
        assert.ok(!bikeHits(roadCenter(start+ds)+lat,start+ds,0,obstacles));
      }
    }
  }
  assert.equal(occupied.size,8);
  assert.equal(paint.size,6);
  assert.ok(patterns.size>10);
});


test('cinema cart and station canopy have finite height and support a landing from above',()=>{
  for(const [index,key] of [[5,'foodCart'],[17,'pumpRoof']]){
    const {obstacles,parts}=fixtures(index);
    const [,x,,z]=parts.find(p=>p[0]===key), s=index*CHUNK-z;
    const roofs=obstacles.filter(o=>o.overhead && Math.abs(o.x-x)<.01 && Math.abs(o.distance-s)<.01);
    assert.equal(roofs.length,1);
    const {top,bottom}=roofs[0];
    assert.equal(bikeHits(x,s,0,obstacles,undefined,top+.02),false);
    assert.equal(bikeHits(x,s,0,obstacles,undefined,top-.1),true);
    assert.equal(landingHeight(x,s,0,undefined,obstacles,top+.02,0),top);
    assert.ok(landingHeight(x,s,0,undefined,obstacles,bottom-.2,0)<bottom);
    assert.equal(bikeHits(x,s,0,obstacles,undefined,.06),key==='foodCart');
    assert.equal(landingHeight(x+25,s,0,undefined,roofs,top+5,.05),.05);
  }
});
