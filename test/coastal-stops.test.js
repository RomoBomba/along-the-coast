import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK, LAGOON_CENTER, LAGOON_PERIOD, CINEMA_PERIOD, CINEMA_START,
  groundHeight, roadCenter, landmarkAt, bridgeLift, districtAt, districtIndex} from '../src/coastline.js';
import {surfaceHeightAt,surfaceAt} from '../src/road-surface.js';
import {addHotelParking} from '../src/parking.js';
import {addLandmark} from '../src/landmarks.js';
import {bikeHits,boxObstacle} from '../src/collision.js';

function fixtures(index) {
  const obstacles=[],parts=[];
  const add=(...part)=>parts.push(part);
  const solid=(key,x,y,z,w,h,d,color,yaw)=>{add(key,x,y,z,w,h,d,color,yaw);
    obstacles.push(boxObstacle(x,index*CHUNK-z,w,d,yaw));};
  addLandmark(index,landmarkAt(index),add,solid,[],obstacles);
  return {obstacles,parts};
}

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

test('the drive-in has an accessible gravel aisle from the road and recurs less often than the bridge',()=>{
  for(const start of [CINEMA_START-CINEMA_PERIOD,CINEMA_START,CINEMA_START+CINEMA_PERIOD]){
    const {obstacles,parts}=fixtures(start/CHUNK);
    assert.equal(parts.filter(p=>p[0]==='film').length,1);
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
