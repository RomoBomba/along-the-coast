import test from 'node:test';
import assert from 'node:assert/strict';
import {ResidentContacts} from '../src/resident-contact.js';
import {browse,townResidents,residentPose} from '../src/town/resident-routes.js';
import {pavedIsland} from '../src/town/layout.js';
import {promenadeResidents} from '../src/residents.js';
import {boxObstacle,walkerHits} from '../src/collision.js';
import {roadCenter,CHUNK,selectRoute,marketDistance,stationDistance,farmDistance} from '../src/coastline.js';
import {addMarket} from '../src/market.js';
import {addFarm} from '../src/farm.js';
import {addStation} from '../src/coastal-stops.js';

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

test('a visitor approaching from the opposite end walks and pauses facing the other way',()=>{
  const forward=browse(1,0,0,5,0),reverse=browse(0,0,0,-5,0);
  let walked=false,paused=false;
  for(let t=0;t<45;t+=.1){
    const a=residentPose(forward,t),b=residentPose(reverse,t);
    assert.ok(Math.hypot(a.x+b.x,a.z+b.z)<1e-8);
    assert.ok(Math.cos(a.yaw-b.yaw)<-.9999);
    assert.equal(a.walking,b.walking);
    if(b.walking)walked=true;
    else {paused=true;assert.ok(Math.sin(b.yaw)<-.9999);}
  }
  assert.ok(walked && paused);
});

test('roadside residents fit the fixtures in each layout and the station cashier stays behind the window',t=>{
  t.after(()=>selectRoute(undefined));
  for(const seed of [0,187,2941]){
    selectRoute(seed);
    for(const [distanceOf,build,count] of [[marketDistance,addMarket,2],[farmDistance,addFarm,2],[stationDistance,addStation,3]]){
      let stops=0;
      for(let index=-36;index<72;index++){
        const start=index*CHUNK;
        if(distanceOf(start)!==0)continue;
        const obstacles=[],parts=[];
        const {population,door}=build(index,(...part)=>parts.push(part),[],obstacles,seed);
        assert.equal(population.routes.length,count);
        assert.equal(new Set(population.routes.map(r=>r.face)).size,count);
        for(const [i,route] of population.routes.entries()){
          const inKiosk=build===addStation && i===0;
          if(inKiosk){
            const kiosk=parts.find(([key])=>key==='gasKiosk');
            assert.equal(route.floorY,kiosk[2]+.15*kiosk[5]);
          }
          if(build===addMarket)assert.equal(route.floorY,parts.find(([key])=>key==='marketFloor')[2]);
          for(let time=0;time<=(route.end===undefined?0:30);time+=.25){
            const {x,z}=residentPose(route,time),s=start-z;
            assert.ok(population.canStep(x,s));
            assert.equal(walkerHits(x,s,obstacles),inKiosk);
            if(door)assert.ok(Math.hypot(x-door.x,s-door.s)>1);
          }
        }
        stops++;
      }
      assert.equal(stops,3);
    }
  }
});

const open=()=>false;
const distantBike={x:-20,s:-20,y:0,yaw:0};

test('a shopper stops facing the shelf, walks with the contact shape, and settles again',()=>{
  const crowd=new ResidentContacts(),route=browse(2,0,0,1.45,.084);
  const p=crowd.add(route,()=>route.floorY,()=>true);
  const home=[p.x,p.s];
  assert.equal(p.walkWeight,0);
  assert.ok(Math.abs(p.yaw-Math.PI/2)<1e-8);
  let maxDistance=0,stoppedAgain=false;
  for(let i=1;i<=16*60;i++){
    crowd.step(1/60,i/60,distantBike,null,open);
    const distance=Math.hypot(p.x-home[0],p.s-home[1]);
    if(i<=4*60)assert.ok(distance<1e-8 && p.walkWeight===0);
    assert.equal(crowd.atFoot(p.x,p.s),p);
    maxDistance=Math.max(distance,maxDistance);
    if(maxDistance>1 && distance<1e-6 && p.walkWeight<.01)stoppedAgain=true;
  }
  assert.ok(stoppedAgain);
});

function stationary(x=0,z=0){
  const crowd=new ResidentContacts();
  const person=crowd.add({x,z,face:2,yaw:0},()=>.15,()=>true,100,3200);
  return {crowd,person};
}

test('a hard bike hit carries a pedestrian forward, lands before a wall and returns to the route',()=>{
  const {crowd,person:p}=stationary(),home=p.s;
  const wall=(x,s)=>s>=home+1.6;
  crowd.knockDown(p,{incoming:{x:0,z:-20},closing:20},wall);
  let lift=0,travel=0;
  for(let i=1;i<=600;i++){
    crowd.step(1/60,i/60,distantBike,null,wall);
    if(p.fall)lift=Math.max(lift,p.fall.lift);
    travel=Math.max(travel,p.s-home);
    assert.ok(p.s<home+1.6);
  }
  assert.ok(lift>.4 && travel>1);
  assert.equal(p.fall,null);assert.equal(p.reaction,null);
  assert.ok(Math.hypot(p.x-100,p.s-home)<.01);
});

test('pedestrian footprint follows the person across sectors, with a near miss and clearance above the head',()=>{
  const {crowd,person}=stationary(1,-2);
  assert.equal(crowd.atBike(101,3200.42,0,null,.15),person);
  assert.equal(crowd.atBike(101.85,3202,0,null,.15),undefined);
  assert.equal(crowd.atBike(101,3202,0,null,2),undefined);
  crowd.place(person,-4,-3000);
  assert.equal(crowd.atFoot(101,3202),undefined);
  assert.equal(crowd.atFoot(-3,-2998),person);
});

test('direct, glancing and reverse contact push in the travel direction and can recover to the same spot',()=>{
  for(const [across,sign] of [[0,1],[.50,1],[0,-1]]){
    const {crowd,person:p}=stationary();
    const bike={x:p.x-across,s:p.s-1.6*sign,y:.15,yaw:0};
    assert.ok(crowd.bump(p,bike,0,.2*sign,12,open));
    assert.equal(crowd.bump(p,bike,0,.2*sign,12,open),false);
    assert.ok((p.reaction.ts-p.s)*sign>0);
    if(across){assert.ok(p.reaction.tx>p.x);assert.equal(p.reaction.directness,0);}
    let peak=0;
    for(let i=1;i<=240;i++){
      const {x,s}=p;
      crowd.step(1/60,i/60,distantBike,null,open);
      assert.ok(Math.hypot(p.x-x,p.s-s)<.09);
      peak=Math.max(peak,p.brace);
    }
    assert.ok(peak>.25);
    assert.equal(p.reaction,null);
    assert.ok(Math.hypot(p.x-100,p.s-3200)<.005);
  }
});

test('a resident takes the free side, stays outside a parked bike, and returns after it leaves',()=>{
  const {crowd,person:p}=stationary();
  const wall=x=>x<99.99;
  crowd.bump(p,{x:100,s:3198.5},0,1,14,wall);
  assert.ok(p.reaction.tx>100);
  const bike={x:100,s:3200,y:.15,yaw:0};
  for(let i=1;i<=300;i++){
    crowd.step(1/60,i/60,i<40?distantBike:bike,null,wall);
    assert.ok(p.x>=99.99);
    if(i>=40)assert.equal(crowd.atBike(bike.x,bike.s,0,null,.15),undefined);
  }
  assert.ok(p.reaction);
  for(let i=301;i<=480;i++)crowd.step(1/60,i/60,distantBike,null,wall);
  assert.equal(p.reaction,null);
});
