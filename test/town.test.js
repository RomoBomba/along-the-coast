import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK,ROAD,detourForChunk,roadCenter,selectRoute,townAt,townOrigin} from '../src/coastline.js';
import {inlandEdgeSpans,surfaceAt,surfaceHeightAt} from '../src/road-surface.js';
import {addPoliceStationFootprints,addWheelFootprints,depot,fireBays,motelCarX,motelSpaces,motel,motelWalkwayHeight,pavedIsland,streets,wheelSite} from '../src/town/layout.js';
import {bikeHits,boxObstacle,walkerHits} from '../src/collision.js';
import {busPose,circuitLength,makeBus} from '../src/town/bus.js';
import {makeTraffic} from '../src/traffic.js';
import {addBuildingFootprints} from '../src/town/building-footprints.js';
import {townVehicleObstacle} from '../src/town/vehicle-footprints.js';

test('the shopfront leaves room under its awning and stops both actors at the steps',()=>{
  for(const [angle,scale] of [[Math.PI/2,.70],[-Math.PI/2,.88],[-Math.PI/2,.78]]){
    const pose={x:60,z:-94,angle,scale},solids=[];
    addBuildingFootprints('corner-shop-block',pose,(x,z,w,d,a)=>solids.push(boxObstacle(x,-z,w,d,a)));
    const at=(u,v)=>[pose.x+scale*(u*Math.cos(angle)+v*Math.sin(angle)),
      -pose.z+scale*(u*Math.sin(angle)-v*Math.cos(angle))];
    for(let u=-5;u<=4;u+=.25){
      assert.equal(bikeHits(...at(u,9.12),angle+Math.PI/2,solids),false);
      assert.equal(walkerHits(...at(u,8.33+.27/scale),solids),false);
      assert.ok(walkerHits(...at(u,8.33+.20/scale),solids));
    }
    assert.equal(walkerHits(...at(8.1,8.1),solids),false);
    assert.ok(walkerHits(...at(6.7,6.7),solids));
    assert.ok(bikeHits(...at(6.7,6.7),angle,solids));
    for(const [u,v] of [[-9.60,0],[0,-9.60],[8.32,0]])assert.ok(walkerHits(...at(u,v),solids));
  }
});

test('the arcade under the brick apartments is open between the rows of columns',()=>{
  const solids=[];
  addBuildingFootprints('korean-villa-block',{x:0,z:0,angle:0},(x,z,w,d,a)=>solids.push(boxObstacle(x,-z,w,d,a)));
  for(let u=-7;u<=7;u+=.1){
    assert.equal(bikeHits(u,-2.7,Math.PI/2,solids),false);
    assert.equal(walkerHits(u,-2.7,solids),false);
  }
  for(const [u,v] of [[-5.59,5.25],[.16,0],[5.91,0],[4,-3]]){
    assert.ok(walkerHits(u,-v,solids));
    assert.ok(bikeHits(u,-v,Math.PI/2,solids));
  }
});

test('motel gallery follows the floor around both wings, with solid rooms and separate posts',()=>{
  const solids=[];
  addBuildingFootprints('roadside-motel',motel,(x,z,w,d,a)=>solids.push(boxObstacle(x,-z,w,d,a)));
  for(const [u,v] of [[-8,-1.32],[2,-1.32],[-2.35,-2.8],[11.3,4],[16,8.8]]){
    const x=motel.x-v*motel.scale,z=motel.z+u*motel.scale;
    assert.equal(walkerHits(x,-z,solids),false);
    assert.ok(Math.abs(motelWalkwayHeight(x,z)-.3992)<.001);
  }
  assert.equal(motelWalkwayHeight(motel.x-2,motel.z),-Infinity);
  for(const [u,v] of [[2,-3],[15,3],[.25,-.44],[10.43,3.76]]){
    assert.ok(walkerHits(motel.x-v*motel.scale,-motel.z-u*motel.scale,solids));
  }
});

test('ride along both patrol bumpers while the low front guard and side mirrors still block contact',()=>{
  const cars=[56.5,62].map(s=>townVehicleObstacle('police-car',52.5,s,-Math.PI/2));
  const tyres=[[-.13,.13,-1.42,1.54]],engine=[[-.30,.30,-.48,.46]],bars=[[-.46,.46,-.10,.16]];
  const profile={fullParts:[...tyres,...engine,...bars],lowParts:[...tyres,...engine],
    bodyParts:[...tyres,...engine],upperParts:bars,mirrorParts:bars};
  for(const yaw of [0,Math.PI])for(let s=51;s<=67;s+=.1){
    assert.equal(bikeHits(49.50,s,yaw,cars,profile),false);
  }
  for(const car of cars){
    assert.ok(bikeHits(49.72,car.distance,0,cars,profile));
    assert.ok(walkerHits(52.5-.66,car.distance+1.30,cars));
    assert.equal(walkerHits(52.5+1,car.distance+1.30,cars),false);
    assert.ok(walkerHits(52.5+1,car.distance+1.1,cars));
  }
});

test('bus and fire engine mirrors leave clearance at rider height without opening the ends of the body',()=>{
  for(const [model,x,end] of [['city-bus',1.72,5.77],['fire-engine',1.78,5.24]]){
    const vehicle=townVehicleObstacle(model,0,0,0);
    assert.equal(bikeHits(x,0,0,[vehicle]),false);
    assert.equal(walkerHits(x-.13,0,[vehicle]),false);
    assert.ok(bikeHits(0,-end-.2,Math.PI/2,[vehicle]));
    assert.ok(walkerHits(0,-end-.15,[vehicle]));
    assert.equal(walkerHits(0,-end-.30,[vehicle]),false);
  }
});

test('police station paving behind the parked cars is open up to the entrance and bollards',()=>{
  const lot=[56.5,62].map(s=>townVehicleObstacle('police-car',52.5,s,-Math.PI/2));
  addPoliceStationFootprints((x,z,w,d,a)=>lot.push(boxObstacle(x,-z,w,d,a)));
  for(let s=55.6;s<=61.8;s+=.1){
    assert.equal(bikeHits(55.55,s,0,lot),false);
    assert.equal(walkerHits(55.55,s,lot),false);
  }
  for(const [x,s] of [[56.6,59],[55.16,57+9.29*.8],[61,55]]){
    assert.ok(bikeHits(x,s,0,lot) && walkerHits(x,s,lot));
  }
});

test('a pedestrian and a bike can pass between the wheel feet and the loading deck',()=>{
  const bounds=[];
  addWheelFootprints((x,z,w,d,a)=>bounds.push(boxObstacle(x,-z,w,d,a)));
  const {x,z,angle,scale}=wheelSite;
  const point=(u,v)=>[x+scale*(u*Math.cos(angle)+v*Math.sin(angle)),
    -z+scale*(u*Math.sin(angle)-v*Math.cos(angle))];
  for(const u of [-6.5,6.5])for(let v=-8;v<=8;v+=.1){
    const [x,s]=point(u,v);
    assert.equal(walkerHits(x,s,bounds),false);
    assert.equal(bikeHits(x,s,angle,bounds),false);
  }
  for(const [u,v] of [[9.5,4.4],[-9.5,-4.4],[9.5,-4.4],[-9.5,4.4],[-9,8],[0,0],[0,5.5]]){
    const [x,s]=point(u,v);
    assert.ok(walkerHits(x,s,bounds) && bikeHits(x,s,angle,bounds));
  }
});

test('city streets meet the highway at ground level through gaps in the edge stripe',()=>{
  for(const seed of [187,0,2941])for(const sector of [-1,0,1]){
    selectRoute(seed);
    const o=townOrigin(sector);
    for(const z of streets){
      const s=o.s-z,chunk=Math.floor(s/CHUNK),road=roadCenter(s);
      assert.equal(townAt(s),o);
      assert.equal(detourForChunk(chunk),null);
      assert.ok(!inlandEdgeSpans(chunk).some(([a,b])=>s>=a && s<=b));
      for(let x=road+ROAD-.1;x<o.x+45;x+=.5){
        assert.equal(surfaceAt(x-road,s),'Асфальт');
        assert.ok(Math.abs(surfaceHeightAt(x,s)-.013)<.002);
      }
    }
  }
});

test('the landward pavement stays level across each former block joint',()=>{
  for(const sector of [-1,0,1]){
    const origin=townOrigin(sector);
    for(const z of streets.slice(1,-1))for(const x of [49.34,50,60,72]){
      for(let offset=-1;offset<=1;offset+=.1){
        assert.ok(pavedIsland(x,z+offset));
        assert.equal(surfaceHeightAt(origin.x+x,origin.s-z-offset),.15);
      }
    }
  }
});

test('depot axles are on the apron and motel cars fit between the bay stripes',()=>{
  for(const z of fireBays){
    for(const axle of [4.32,-3.03])for(const side of [-1.05,1.05])
      assert.equal(pavedIsland(depot.truckX-axle,z+side),false);
    assert.ok(depot.truckX+10.52/2<depot.x-6.81*depot.scale);
  }
  for(const z of motelSpaces)for(const x of [motelCarX-1.48,motelCarX+1.48])for(const side of [-.81,.81])
    assert.equal(pavedIsland(x,z+side),false);
});

test('bus wheels stay on asphalt and the nose follows its lane in both bends',()=>{
  for(const sector of [-46,-27,-1,0,1,6,34]){
    const o=townOrigin(sector);
    for(let d=0;d<circuitLength;d+=.25){
      const p=busPose(d,o),next=busPose(d+.03,o);
      const c=Math.cos(p.yaw),n=Math.sin(p.yaw),dx=next.x-p.x,ds=next.s-p.s;
      assert.ok((dx*n-ds*c)/Math.hypot(dx,ds)>.985);
      for(const axle of [-2.90,3.10])for(const side of [-1.19,1.19]){
        const x=p.x+axle*n+side*c,s=p.s-axle*c+side*n;
        assert.equal(pavedIsland(x-o.x,o.s-s),false,'wheel crossed a kerb in sector '+sector);
      }
    }
    const start=busPose(0,o),end=busPose(circuitLength,o);
    assert.deepEqual(start,end);
  }
});

function boxesTouch(a,b){
  const axes=[a,b].flatMap(v=>[[v.cos,v.sin],[-v.sin,v.cos]]);
  return axes.every(([x,s])=>{
    const extent=v=>Math.abs(x*v.cos+s*v.sin)*v.halfWidth+Math.abs(-x*v.sin+s*v.cos)*v.halfDepth;
    return Math.abs((b.x-a.x)*x+(b.distance-a.distance)*s)<extent(a)+extent(b);
  });
}
test('the bus rejoins live traffic and returns to the station without touching a car',()=>{
  const origin=townOrigin(0),rider={s:origin.s,lateral:50,yaw:0,speed:0};
  for(const seed of [0,187,870,1123]){
    const bus=makeBus(),traffic=makeTraffic();
    bus.reset(origin);traffic.reset(rider.s,seed);
    let onHighway=false,returned=false;
    for(let i=0;i<60*150;i++){
      bus.step(1/60,origin,rider,null,traffic.cars,()=>Infinity);
      traffic.step(1/60,rider,null,bus.clearance,bus.nearSpawn);
      const {s,x,body}=bus.pose;
      if(s>origin.s && Math.abs(x-roadCenter(s)-1.92)<.05)onHighway=true;
      if(onHighway && x>origin.x+40 && Math.abs(s-origin.s+88)<1)returned=true;
      for(const car of traffic.cars)if(Math.abs(car.s-s)<12)assert.ok(!boxesTouch(body,car.body));
    }
    assert.ok(returned);
  }
});

test('the bus slows through all four turns and regains cruising speed on the straights',()=>{
  const origin=townOrigin(0),bus=makeBus(),dt=1/60;
  const rider={s:origin.s,lateral:120,yaw:0,speed:0};
  const bends=new Set();
  let straightSpeed=0;
  bus.reset(origin);
  for(let i=0;i<60*135;i++){
    const a=bus.pose;
    bus.step(dt,origin,rider,null,[],()=>Infinity);
    const b=bus.pose, speed=Math.hypot(b.x-a.x,b.s-a.s)/dt;
    const delta=b.yaw-a.yaw;
    const turnRate=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))/dt;
    if(Math.abs(Math.sin(2*b.yaw))>.8){
      assert.ok(speed<3.1 && turnRate<.46);
      bends.add(Math.floor((b.yaw+2*Math.PI)%(2*Math.PI)/(Math.PI/2)));
    }else if(turnRate<.02)straightSpeed=Math.max(straightSpeed,speed);
  }
  assert.equal(bends.size,4);
  assert.ok(straightSpeed>6.4);
});
