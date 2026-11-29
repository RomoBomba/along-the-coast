import test from 'node:test';
import assert from 'node:assert/strict';
import { RideClock, RIDE_STEP } from '../src/ride-clock.js';

test('fixed ticks cover the same second of riding at different display rates',()=>{
  for(const fps of [15,30,60,144]){
    const clock=new RideClock();
    let ticks=0;
    for(let i=0;i<fps;i++)clock.advance(1/fps,dt=>{assert.equal(dt,RIDE_STEP);ticks++;});
    assert.equal(ticks,60);
  }
});

test('a clock reset discards a partial tick and an active frame stall has bounded catch-up',()=>{
  const clock=new RideClock();
  let ticks=0;
  const step=()=>{ticks++;};
  clock.advance(RIDE_STEP*.75,step);
  clock.reset();
  clock.advance(RIDE_STEP*.75,step);
  assert.equal(ticks,0);
  clock.advance(RIDE_STEP*.25,step);
  assert.equal(ticks,1);
  clock.advance(60,step);
  assert.equal(ticks,13);
  clock.advance(RIDE_STEP,step);
  assert.equal(ticks,14);
});
