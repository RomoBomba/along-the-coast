import assert from 'node:assert/strict';
import test from 'node:test';
import { LAGOON_CENTER, bridgeLift, roadCenter, roadHeading } from '../src/coastline.js';
import { makeTraffic } from '../src/traffic.js';
import { moveBike } from '../src/collision.js';

const riderAt=(s,lateral=0)=>({s,lateral,speed:0,yaw:-roadHeading(s)});
const openRoad = () => Infinity;

test('bridge traffic passes above riders and pedestrians in the lagoon',()=>{
  const traffic=makeTraffic(),s=LAGOON_CENTER;
  traffic.reset(0,17);
  traffic.reset(s-traffic.cars[0].s-16,17);
  const car=traffic.cars[0],x=car.body.x,roadY=bridgeLift(car.s);
  assert.equal(traffic.carAtBike(x,car.s,car.yaw,undefined,roadY),car);
  assert.equal(traffic.carAtBike(x,car.s,car.yaw,undefined,-.4),undefined);
  assert.ok(traffic.blocksFoot(x,car.s,roadY));
  assert.equal(traffic.blocksFoot(x,car.s,-.4),false);
  const rider={...riderAt(s,car.lane),y:-.4};
  const walker={x:roadCenter(s)+car.lane,s,jump:{y:-.4}};
  for(let i=0;i<180;i++)traffic.step(1/60,rider,walker,openRoad);
  assert.ok(car.s>s+6 && car.speed>8);
});

test('both lanes leave the centre line open even as the cars pass one another', () => {
  const traffic=makeTraffic();
  traffic.reset(0,15);
  const rider=riderAt(0);
  for (let i=0;i<1200;i++) {
    traffic.step(1/60,rider,null,openRoad);
    for (const car of traffic.cars) {
      assert.equal(traffic.carAtBike(roadCenter(car.s),car.s,-roadHeading(car.s)),undefined);
      assert.equal(traffic.carAtBike(car.body.x,car.s,car.yaw),car);
      assert.ok(car.speed>9);
    }
  }
});

test('traffic waits for a stopped bike and for a pedestrian and resumes when they leave', () => {
  for (const onFoot of [false,true]) {
    const traffic=makeTraffic();
    traffic.reset(0,29);
    const car=traffic.cars[1], s=car.s-30;
    const rider=riderAt(s,onFoot ? 5 : car.lane);
    const foot=onFoot ? {s,x:roadCenter(s)+car.lane} : null;
    for (let i=0;i<600;i++) {
      traffic.step(.03,rider,foot,openRoad);
      assert.ok(!traffic.carAtBike(roadCenter(s)+rider.lateral,s,rider.yaw));
      if (foot) assert.equal(traffic.blocksFoot(foot.x,s),false);
    }
    assert.ok(car.s>s+3 && car.s<s+5.2 && car.speed<.1);
    rider.lateral=5;
    for(let i=0;i<250;i++) traffic.step(.03,rider,null,openRoad);
    assert.ok(car.s<s-15 && car.speed>9);
  }
});

test('swept bike contact finds the correct moving bumper and leaves room to back out', () => {
  for(const direction of [-1,1]) {
    const traffic=makeTraffic();
    traffic.reset(100,3);
    const car=traffic.cars.find(c=>c.direction===direction);
    const start=car.s-8;
    const query=(x,s,yaw)=>traffic.carAtBike(x,s,yaw);
    const hit=moveBike(start,car.lane,16,0,-roadHeading(start),query);
    assert.ok(hit.hitFront && hit.frontObstacle===car && hit.distance<car.s-2.4);
    const back=moveBike(hit.distance,hit.lateral,-2,0,0,query);
    assert.ok(!back.hitFront && back.distance<hit.distance-1.95);
  }
});

test('cars queue at a red light, keep their gap and move off on green', () => {
  const traffic=makeTraffic();traffic.reset(0,21);
  const leader=traffic.cars[0], follower=traffic.cars[2], rider=riderAt(0,7);
  const line=leader.s+26;
  const red=car=>car.direction>0 ? Math.max(0,line-car.s) : Infinity;
  for(let i=0;i<1500;i++) {
    traffic.step(.03,rider,null,red);
    assert.ok(leader.s-follower.s>=7.49);
  }
  assert.ok(Math.abs(leader.s-line)<.1 && leader.speed<.1 && follower.speed<.1);
  for(let i=0;i<190;i++)traffic.step(.03,rider,null,openRoad);
  assert.ok(leader.s>line+20 && follower.speed>5);
});

test('traffic follows a distant pedestrian while the motorcycle stays parked', () => {
  const traffic=makeTraffic(),rider=riderAt(0,6),walker={x:22,s:0};
  traffic.reset(0,91);
  for(let i=0;i<8000;i++){
    walker.s+=3.25*.04;
    traffic.step(.04,rider,walker,openRoad);
  }
  assert.ok(traffic.cars.every(car=>Math.abs(car.s-walker.s)<400));
  assert.equal(rider.s,0);
});

test('endless forward and reverse travel retain three cars and one brisk pace per lane', () => {
  const traffic=makeTraffic();traffic.reset(100,91);
  const rider=riderAt(100,6);
  const previous=traffic.cars.map(c=>c.s);
  let renewals=0;
  for(const speed of [40,-1.6]) for(let i=0;i<3000;i++) {
    rider.s+=speed*.045;
    traffic.step(.045,rider,null,openRoad);
    traffic.cars.forEach((c,j)=>{
      if(Math.abs(c.s-previous[j])>1) {
        assert.ok(Math.abs(c.s-rider.s)>190);
        renewals++;
      }
      previous[j]=c.s;
    });
  }
  assert.ok(renewals>12);
  for (const direction of [-1,1]) {
    const lane=traffic.cars.filter(car=>car.direction===direction);
    assert.equal(lane.length,3);
    assert.equal(lane.filter(car=>car.pace>=60/3.6 && car.pace<=72/3.6).length,1);
    assert.equal(lane.filter(car=>car.pace>=40/3.6 && car.pace<=56/3.6).length,2);
  }
  assert.equal(traffic.cars.filter(car=>car.model==='parkedWagon').length,3);
});
