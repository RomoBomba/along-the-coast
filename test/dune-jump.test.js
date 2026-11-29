import test from 'node:test';
import assert from 'node:assert/strict';
import { BikeSuspension } from '../src/bike-suspension.js';
import { RideClock } from '../src/ride-clock.js';
import { DuneJump } from '../src/dune-jump.js';
import { roadCenter, roadHeading, selectRoute } from '../src/coastline.js';
import { surfaceAt, surfaceHeightAt } from '../src/road-surface.js';

function crossRidge(lateral,start,end,kmh,dt) {
  const jump=new DuneJump(), speed=kmh/3.6;
  let launches=0, peak=0;
  for(let s=start;s<end;s+=speed*dt) {
    const x=roadCenter(s)+lateral;
    const support=surfaceHeightAt(x,s)+.017;
    const wasInAir=jump.airborne;
    const y=jump.update(dt,support,x,s,-roadHeading(s),speed,surfaceAt(lateral,s)==='Песок');
    if (jump.airborne && !wasInAir) launches++;
    assert.ok(y>=support);
    peak=Math.max(peak,jump.clearance);
  }
  return {launches,peak,landed:!jump.airborne};
}

test('a fast bike clears the dune crest once and settles back on the sand',()=>{
  for(const dt of [1/144,1/60,1/30,.045]){
    const ride=crossRidge(21,550,610,94,dt);
    assert.equal(ride.launches,1);
    assert.ok(ride.peak>.20 && ride.peak<1.2);
    assert.ok(ride.landed);
  }
});

test('cruise speed, level sand, the bridge and shallow water keep both wheels down',()=>{
  for(const [x,start,end,speed] of [[21,550,610,50],[6,545,680,100],[0,770,910,108],[10,817,858,108]]){
    assert.equal(crossRidge(x,start,end,speed,1/60).launches,0);
  }
});

test('the approach to each lot carries the bike off the descending lip and onto the gravel',()=>{
  for (const start of [420,1428]) for (const dt of [1/144,1/60,1/30,.045]) {
    const jump=new DuneJump(), speed=45/3.6;
    let peak=0, airborneDistance=0;
    for (let s=start-12;s<start+25;s+=speed*dt) {
      const x=roadCenter(s)+16, floor=surfaceHeightAt(x,s)+.017;
      const y=jump.update(dt,floor,x,s,-roadHeading(s),speed,true);
      if(jump.airborne) airborneDistance+=speed*dt;
      assert.ok(y>=floor);
      peak=Math.max(peak,y-floor);
    }
    assert.ok(peak>1 && airborneDistance>4);
    assert.equal(jump.airborne,false);
  }
});

test('rolling off a roof immediately after landing still starts a fall from roof height',()=>{
  const jump=new DuneJump(),dt=1/60;
  jump.height=2.39;jump.velocity=-4;
  assert.equal(jump.update(dt,2.38,16,434,0,2,true),2.38);
  assert.equal(jump.airborne,false);
  const y=jump.update(dt,.06,16,434.1,0,2,true);
  assert.ok(jump.airborne && y>2.37 && y<2.38);
  for(let i=0;i<60;i++)jump.update(dt,.06,16,434.2+i*dt*2,0,2,true);
  assert.equal(jump.airborne,false);
});

test('a shallow beach crest carries uphill velocity into one short arc', () => {
  selectRoute(187);
  try {
    for (const dt of [1/30,1/60,1/120]) {
      const jump=new DuneJump(),speed=85/3.6,x=roadCenter(325)-16;
      let takeoff, peak=0, seconds=0, launches=0;
      for (let s=325;s<365;s+=speed*dt) {
        const support=surfaceHeightAt(x,s)+.017, inAir=jump.airborne;
        const y=jump.update(dt,support,x,s,0,speed,true);
        if (jump.airborne && !inAir) {takeoff=support; launches++;}
        if (jump.airborne) {seconds+=dt; peak=Math.max(peak,y-takeoff);}
      }
      assert.equal(launches,1);
      assert.ok(peak>.33 && peak<.9);
      assert.ok(seconds>.42 && seconds<.85);
      assert.equal(jump.airborne,false);
    }
  } finally {selectRoute(undefined);}
});

test('airborne height follows gravity independently of the frame interval', () => {
  for (const dt of [1/30,1/60,1/120]) {
    const jump=new DuneJump();
    jump.height=3;
    jump.velocity=2;
    jump.lastSupport=0;
    for (let i=0;i<Math.round(.5/dt);i++) jump.update(dt,0,0,0,0,20,false);
    assert.ok(Math.abs(jump.height-(3+2*.5-9.81*.5*.5/2))<1e-8);
    assert.ok(Math.abs(jump.velocity-(2-9.81*.5))<1e-8);
  }
});

test('touchdown measures closing speed relative to the slope', () => {
  const dt=1/60;
  for (const gradeVelocity of [-2,0,2]) {
    const jump=new DuneJump();
    jump.height=2.001;
    jump.velocity=-4;
    jump.lastSupport=2;
    const support=2+gradeVelocity*dt;
    assert.equal(jump.update(dt,support,0,0,0,20,false),support);
    assert.equal(jump.airborne,false);
    assert.ok(Math.abs(jump.impactSpeed-(4+9.81*dt+gradeVelocity))<1e-8);
  }
});

test('the coasting chopper clears the seeded beach crest on its two wheel supports',()=>{
  selectRoute(187);
  try {
    const bike={front:1, rear:-1, wheelRadius:.335};
    const terrain={rideHeightAt:surfaceHeightAt, lotLandingHeight:(_x,_s,_yaw,_profile,_y,floor)=>floor};
    for(const fps of [15,30,60]){
      const suspension=new BikeSuspension(), clock=new RideClock();
      let s=325, speed=85/3.6, tick=0;
      const x=roadCenter(s)-16;
      const events=[];
      function coast(dt){
        tick++;
        const airborne=suspension.jump.airborne;
        if(!airborne)speed-=1.45*dt;
        s+=speed*dt;
        suspension.step(dt,bike,terrain,x,s,0,0,speed,true);
        if(suspension.jump.airborne!==airborne)events.push({s,speed,tick});
      }
      for(let i=0;i<fps*2;i++)clock.advance(1/fps,coast);
      assert.equal(events.length,2);
      const [takeoff,landing]=events;
      assert.ok(Math.abs(takeoff.s-339.66)<.15);
      assert.ok(Math.abs(takeoff.speed*3.6-81.69)<.1);
      assert.equal(landing.tick-takeoff.tick,45);
      assert.ok(Math.abs(landing.s-356.67)<.2);
    }
  } finally {selectRoute(undefined);}
});
