import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK,ROAD,detourForChunk,roadCenter,selectRoute,townAt,townOrigin} from '../src/coastline.js';
import {inlandEdgeSpans,surfaceAt,surfaceHeightAt} from '../src/road-surface.js';
import {addWheelFootprints,depot,fireBays,motelCarX,motelSpaces,pavedIsland,streets,wheelSite} from '../src/town/layout.js';
import {bikeHits,boxObstacle,walkerHits} from '../src/collision.js';
import {busPose,circuitLength,makeBus} from '../src/town/bus.js';
import {makeTraffic} from '../src/traffic.js';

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
