import assert from 'node:assert/strict';
import test from 'node:test';
import { MathUtils } from 'three';
import { turnGain, updateSteering } from '../src/steering.js';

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
