import assert from 'node:assert/strict';
import test from 'node:test';
import { MathUtils } from 'three';
import { turnGain, updateSteering, updateDriftSlip } from '../src/steering.js';

test('turn gain peaks at city speeds and fades to the highway setting', () => {
  for (const [kmh, expected] of [[0, 1], [5, 1], [12.5, 1.4], [20, 1.8], [65, 1.8], [95, 1.4], [125, 1], [144, 1]]) {
    assert.ok(Math.abs(turnGain(kmh / 3.6) - expected) < 1e-12);
  }
});

test('turn-in and centring have distinct rates and taper earlier than turn gain', () => {
  for (const [kmh, turnRate, centreRate] of [[0, 4.6, 6.6], [50, 5.65, 7.45], [85, 5.125, 7.025], [105, 4.6, 6.6]]) {
    for (const input of [-1, 0, 1]) {
      const expected = MathUtils.damp(0.35, input, input === 0 ? centreRate : turnRate, 1 / 60);
      assert.ok(Math.abs(updateSteering(0.35, input, kmh / 3.6, 1 / 60) - expected) < 1e-12);
    }
  }
});

test('rear slip builds symmetrically at speed and settles when grip returns', () => {
  for(const direction of [-1,1]){
    let slip=0;
    for(let i=0;i<30;i++)slip=updateDriftSlip(slip,direction,14,1/60);
    assert.ok(direction*slip>.5 && direction*slip<.66);
    const released=updateDriftSlip(slip,0,14,1/60);
    assert.ok(direction*released>0 && Math.abs(released)<Math.abs(slip));
    for(let i=0;i<120;i++)slip=updateDriftSlip(slip,0,14,1/60);
    assert.equal(slip,0);
    assert.equal(updateDriftSlip(0,direction,0,1/60),0);
  }
});
